"""Audit the client-side API traffic of web pages and catalog the endpoints they call during page load.

For each target page, a headless Chromium context records the page's own Fetch and XHR responses that are JSON or
whose URL contains /api/, /v1/, /v2/ or graphql, and catalogs each endpoint: source page, endpoint URL, method, status,
query parameters and a truncated preview of the JSON keys (key names only, never values). The inventory is written to
api_inventory.json, organized by domain.

Rules: a domain listed under "requires_permission" in the targets file runs only with a permission record (granted_by,
granted_on, scope). Any other domain runs only if its robots.txt allows the page. Pages are fetched one at a time with
a polite delay between domains; a timeout or failure is recorded and the audit moves on.

Usage: python3 api_audit.py TARGETS.json OUT_DIR
TARGETS.json: {"targets": [{"url": "...", "permission": {...}}], "requires_permission": ["example.com"],
               "delay_between_domains_ms": 5000, "page_timeout_ms": 30000, "settle_ms": 2500, "max_key_preview": 25}
"""
from __future__ import annotations
import argparse, asyncio, json, os, re, sys, time, urllib.robotparser, urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from urllib.parse import urlparse, parse_qs

PATTERNS = re.compile(r'/api/|/v1/|/v2/|graphql', re.I)
UA = 'Mozilla/5.0 (GOING API audit)'
now = lambda: datetime.now(timezone.utc).isoformat(timespec='seconds')

def domain_of(url: str) -> str:
    host = urlparse(url).hostname or ''
    return host[4:] if host.startswith('www.') else host

# ------------------------------------------------------------------ permissions and robots

def permitted(target: dict, needs_permission: set[str], robots_always: bool = False) -> tuple[bool, str]:
    d = domain_of(target['url'])
    if any(d == x or d.endswith('.' + x) for x in needs_permission):
        p = target.get('permission') or {}
        missing = [k for k in ('granted_by', 'granted_on', 'scope') if not str(p.get(k, '')).strip()]
        if missing: return False, 'permission record missing: ' + ', '.join(missing)
        if not robots_always: return True, 'permission on file'
    try:
        rp = urllib.robotparser.RobotFileParser(); parts = urlparse(target['url'])
        with urllib.request.urlopen(urllib.request.Request(f'{parts.scheme}://{parts.netloc}/robots.txt', headers={'User-Agent': UA}), timeout=15) as r:
            rp.parse(r.read().decode('utf-8', 'ignore').splitlines())
        return (True, 'robots.txt allows') if rp.can_fetch(UA, target['url']) else (False, 'robots.txt disallows this page')
    except Exception:
        return True, 'no readable robots.txt'

# ------------------------------------------------------------------ JSON key preview

def key_preview(payload, limit: int) -> dict:
    """Shape only: top-level keys, and the keys of the first object inside each list, truncated to `limit` names."""
    def keys_of(o):
        if isinstance(o, dict): return list(o.keys())
        if isinstance(o, list) and o and isinstance(o[0], dict): return ['[]'] + list(o[0].keys())
        return []
    out = {'type': type(payload).__name__}
    top = keys_of(payload); out['keys'] = top[:limit]; out['truncated'] = len(top) > limit
    nested = {}
    if isinstance(payload, dict):
        for k, v in list(payload.items())[:limit]:
            ks = keys_of(v)
            if ks: nested[k] = ks[:limit]
    elif isinstance(payload, list) and payload and isinstance(payload[0], dict):
        for k, v in list(payload[0].items())[:limit]:
            ks = keys_of(v)
            if ks: nested[f'[].{k}'] = ks[:limit]
    if nested: out['nested_keys'] = nested
    return out

# ------------------------------------------------------------------ audit of one page

async def audit_page(browser, target: dict, cfg: dict) -> dict:
    result = {'page': target['url'], 'audited_at': now(), 'status': 'ok', 'error': None, 'endpoints': []}
    context = await browser.new_context(user_agent=UA)
    page = await context.new_page(); tasks = []

    async def on_response(resp):
        try:
            req = resp.request
            if req.resource_type not in ('xhr', 'fetch'): return
            ctype = (resp.headers.get('content-type') or '').lower()
            if 'application/json' not in ctype and not PATTERNS.search(resp.url): return
            parts = urlparse(resp.url)
            entry = {'endpoint': f'{parts.scheme}://{parts.netloc}{parts.path}', 'host': parts.netloc, 'method': req.method,
                     'status': resp.status, 'content_type': ctype.split(';')[0] or None, 'resource_type': req.resource_type,
                     'query_parameters': {k: (v if len(v) > 1 else v[0]) for k, v in parse_qs(parts.query).items()},
                     'graphql_operation': None, 'json_keys': None}
            if 'graphql' in resp.url.lower() and req.post_data:
                try: entry['graphql_operation'] = json.loads(req.post_data).get('operationName')
                except Exception: pass
            if resp.status < 400:
                try: entry['json_keys'] = key_preview(json.loads(await resp.body()), cfg.get('max_key_preview', 25))
                except Exception: entry['json_keys'] = {'type': 'not json'}
            result['endpoints'].append(entry)
        except Exception as e:
            result.setdefault('listener_errors', []).append(repr(e)[:200])

    page.on('response', lambda r: tasks.append(asyncio.ensure_future(on_response(r))))
    try:
        await page.goto(target['url'], wait_until=target.get('wait_until', 'networkidle'), timeout=cfg.get('page_timeout_ms', 30000))
    except Exception as e:                      # a slow page keeps whatever it captured, and the audit continues
        result['status'] = 'timeout' if 'Timeout' in type(e).__name__ else 'error'
        result['error'] = f'{type(e).__name__}: {str(e).splitlines()[0][:200]}'
    try: await page.wait_for_timeout(cfg.get('settle_ms', 2500))
    except Exception: pass
    if tasks: await asyncio.gather(*tasks, return_exceptions=True)
    await context.close()
    return result

# ------------------------------------------------------------------ inventory

def merge(inventory: dict, page_result: dict):
    d = domain_of(page_result['page'])
    site = inventory.setdefault(d, {'pages': [], 'endpoints': {}})
    site['pages'].append({k: page_result[k] for k in ('page', 'audited_at', 'status', 'error')} |
                         ({'skipped': page_result['skipped']} if page_result.get('skipped') else {}))
    for e in page_result.get('endpoints', []):
        key = f"{e['method']} {e['endpoint']}"
        rec = site['endpoints'].setdefault(key, {**{k: e[k] for k in ('endpoint', 'host', 'method', 'content_type', 'resource_type')},
                                                 'statuses': [], 'source_pages': [], 'query_parameters_seen': {},
                                                 'graphql_operations': [], 'json_keys': None, 'calls': 0})
        rec['calls'] += 1
        if e['status'] not in rec['statuses']: rec['statuses'].append(e['status'])
        if page_result['page'] not in rec['source_pages']: rec['source_pages'].append(page_result['page'])
        for k, v in e['query_parameters'].items():
            vals = rec['query_parameters_seen'].setdefault(k, [])
            for x in (v if isinstance(v, list) else [v]):
                if x not in vals and len(vals) < 5: vals.append(x)
        if e.get('graphql_operation') and e['graphql_operation'] not in rec['graphql_operations']: rec['graphql_operations'].append(e['graphql_operation'])
        if rec['json_keys'] is None and e.get('json_keys'): rec['json_keys'] = e['json_keys']

async def run(targets_path: str, out_dir: str) -> dict:
    from playwright.async_api import async_playwright
    cfg = json.load(open(targets_path)); needs = set(cfg.get('requires_permission', []))
    by_domain = defaultdict(list)
    for t in cfg['targets']: by_domain[domain_of(t['url'])].append(t)
    inventory = {}
    async with async_playwright() as p:
        exe = os.environ.get('CHROMIUM_PATH')
        browser = await p.chromium.launch(headless=True, **({'executable_path': exe} if exe else {}))
        for i, (domain, targets) in enumerate(by_domain.items()):
            if i: await asyncio.sleep(cfg.get('delay_between_domains_ms', 5000) / 1000)    # polite gap between domains
            for j, t in enumerate(targets):
                ok, why = permitted(t, needs, cfg.get('respect_robots_with_permission', True))
                if not ok:
                    merge(inventory, {'page': t['url'], 'audited_at': now(), 'status': 'skipped', 'error': None, 'skipped': why}); continue
                if j: await asyncio.sleep(cfg.get('delay_between_pages_ms', 2000) / 1000)
                try: res = await audit_page(browser, t, cfg)
                except Exception as e: res = {'page': t['url'], 'audited_at': now(), 'status': 'error', 'error': repr(e)[:200], 'endpoints': []}
                merge(inventory, res)
                print(f"{domain}: {t['url']} -> {res['status']}, {len(res['endpoints'])} API responses", flush=True)
        await browser.close()
    for site in inventory.values():
        site['endpoints'] = sorted(site['endpoints'].values(), key=lambda e: (e['host'], e['endpoint'], e['method']))
        site['endpoint_count'] = len(site['endpoints'])
    out = {'generated': now(), 'filter': 'XHR/Fetch with application/json, or URL containing /api/, /v1/, /v2/ or graphql',
           'domains': inventory}
    os.makedirs(out_dir, exist_ok=True)
    json.dump(out, open(os.path.join(out_dir, 'api_inventory.json'), 'w'), indent=1)
    return out

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('targets'); ap.add_argument('out_dir'); a = ap.parse_args()
    inv = asyncio.run(run(a.targets, a.out_dir))
    for d, s in inv['domains'].items(): print(f"{d}: {s['endpoint_count']} endpoints over {len(s['pages'])} pages")
