"""Capture JSON payloads from the Fetch and XHR traffic of permitted sites with Playwright, and normalize the records
into one compiled_records.json.

A site is visited only if its config entry carries a permission record (granted_by, granted_on, scope). The script
only listens to responses the page itself requests, like a browser; it never calls a site's API directly.

Usage:
  python3 network_capture.py CONFIG.json OUT_DIR [--only DOMAIN ...]
Output:
  OUT_DIR/raw/<domain>/<time>_<sha12>.json   every captured payload, unchanged, with its URL and capture time
  OUT_DIR/compiled_records.json              normalized records from every site
  OUT_DIR/run_summary.json                   per-site status, counts and errors
"""
from __future__ import annotations
import argparse, asyncio, hashlib, json, os, re, sys, time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from urllib.parse import urlparse

# ---------------------------------------------------------------- configuration

@dataclass
class WaitRule:
    until: str = 'networkidle'          # 'networkidle', 'load', 'domcontentloaded' or 'selector'
    selector: str | None = None         # with until='selector': wait for this CSS selector
    response_keyword: str | None = None # also wait for a response whose URL contains this
    extra_ms: int = 1500                # settle time after the condition, for late requests
    timeout_ms: int = 30000

@dataclass
class SiteConfig:
    domain: str
    urls: list[str]
    permission: dict                    # granted_by, granted_on, scope ('public pages' or 'members pages')
    api_keywords: list[str] = field(default_factory=list)   # URL substrings that mark an API response
    record_paths: list[str] = field(default_factory=list)   # dotted paths to record lists, e.g. 'data.picks'
    field_aliases: dict = field(default_factory=dict)       # per-site label -> target key overrides
    wait: WaitRule = field(default_factory=WaitRule)
    storage_state: str | None = None    # saved login (Playwright storage state), only for 'members pages' scope
    endpoint_defaults: dict = field(default_factory=dict)   # URL substring -> fields implied by that feed
    delay_ms: int = 3000                # pause between this site's pages

    def permitted(self) -> tuple[bool, str]:
        p = self.permission or {}
        missing = [k for k in ('granted_by', 'granted_on', 'scope') if not str(p.get(k, '')).strip()]
        if missing: return False, 'no permission record (missing ' + ', '.join(missing) + ')'
        if self.storage_state and not p.get('members_access_enabled'):
            return False, "a saved login is configured but members' access is not enabled (needs the original emails on file)"
        return True, ''

def load_config(path: str) -> tuple[list[SiteConfig], dict]:
    cfg = json.load(open(path))
    sites = []
    for d in cfg['sites']:
        if d.get('mode') == 'page': continue          # read by its own page reader, not by network capture
        d = {k: v for k, v in d.items() if k not in ('mode', 'reader')}
        w = WaitRule(**d.pop('wait', {}))
        sites.append(SiteConfig(wait=w, **d))
    return sites, cfg.get('global_aliases', {})

# ---------------------------------------------------------------- normalization

TARGET = ['source_domain', 'captured_at', 'request_url', 'record_type', 'sport', 'event', 'start_time', 'team', 'player', 'market',
          'side', 'line', 'price', 'probability', 'projection', 'units', 'result', 'posted_at']
DEFAULT_ALIASES = {   # source label (lowercase, separators removed) -> target key
    'player': 'player', 'playername': 'player', 'athlete': 'player', 'name': 'player',
    'team': 'team', 'teamname': 'team', 'pick': 'side', 'side': 'side', 'selection': 'side', 'direction': 'side', 'overunder': 'side',
    'market': 'market', 'stat': 'market', 'stattype': 'market', 'prop': 'market', 'proptype': 'market', 'bettype': 'market',
    'line': 'line', 'linescore': 'line', 'threshold': 'line', 'spread': 'line', 'points': 'line', 'number': 'line',
    'price': 'price', 'odds': 'price', 'americanodds': 'price', 'cost': 'price',
    'probability': 'probability', 'prob': 'probability', 'chance': 'probability', 'ourchance': 'probability', 'winprob': 'probability', 'hitprob': 'probability',
    'projection': 'projection', 'proj': 'projection', 'projected': 'projection', 'modelprojection': 'projection',
    'units': 'units', 'stake': 'units', 'unit': 'units', 'result': 'result', 'outcome': 'result', 'grade': 'result', 'status': 'result',
    'game': 'event', 'matchup': 'event', 'event': 'event', 'eventname': 'event', 'sport': 'sport', 'league': 'sport', 'sportname': 'sport',
    'starttime': 'start_time', 'gametime': 'start_time', 'commencetime': 'start_time', 'tipoff': 'start_time', 'kickoff': 'start_time',
    'postedat': 'posted_at', 'lockedat': 'posted_at', 'createdat': 'posted_at', 'publishedat': 'posted_at', 'timestamp': 'posted_at',
}
NUMERIC = {'line', 'probability', 'projection', 'units'}
key_form = lambda k: re.sub(r'[^a-z0-9]', '', str(k).lower())

def to_number(v):
    if isinstance(v, bool) or v is None: return None
    if isinstance(v, (int, float)): return float(v)
    m = re.search(r'[-+]?\d+(?:\.\d+)?', str(v))
    return float(m.group(0)) if m else None

def normalize(obj: dict, aliases: dict) -> dict:
    """Map one source record onto the target keys; unmapped fields are kept under 'extra'. Absent fields are null."""
    out = {k: None for k in TARGET}; extra = {}
    for k, v in obj.items():
        tgt = aliases.get(key_form(k))
        if tgt and out.get(tgt) is None and not isinstance(v, (dict, list)):
            out[tgt] = v
        elif isinstance(v, dict) and tgt in ('player', 'team') and out.get(tgt) is None:
            out[tgt] = v.get('name') or v.get('displayName') or v.get('fullName')
        else:
            extra[k] = v
    for k in NUMERIC:
        if out[k] is not None: out[k] = to_number(out[k])
    if out['probability'] is not None and out['probability'] > 1: out['probability'] /= 100   # "48" or "48%" -> 0.48
    if out['price'] is not None and not re.fullmatch(r'[+-]?\d+(\.\d+)?', str(out['price']).strip()): out['price'] = str(out['price'])
    out['extra'] = extra
    return out

def find_record_lists(payload, paths: list[str]) -> list[list[dict]]:
    """Configured dotted paths first; otherwise every list of dicts in the payload that looks like records."""
    found = []
    for p in paths:
        node = payload
        for part in p.split('.'):
            node = node.get(part) if isinstance(node, dict) else None
        if isinstance(node, list): found.append([x for x in node if isinstance(x, dict)])
    if paths: return found           # configured paths only: never fall back to every list in the payload
    def walk(n, depth=0):
        if depth > 6: return
        if isinstance(n, list) and n and all(isinstance(x, dict) for x in n[:20]): found.append(n)
        children = n.values() if isinstance(n, dict) else n if isinstance(n, list) else []
        for c in children:
            if isinstance(c, (dict, list)): walk(c, depth + 1)
    walk(payload)
    return found

def looks_like_record(r: dict) -> bool:
    filled = [k for k in ('player', 'team', 'market', 'side', 'line', 'price', 'probability', 'projection', 'event') if r.get(k) is not None]
    return len(filled) >= 2

# ---------------------------------------------------------------- capture

def is_api_response(resp, site: SiteConfig) -> bool:
    if resp.request.resource_type not in ('xhr', 'fetch'): return False
    ctype = (resp.headers.get('content-type') or '').lower()
    return 'application/json' in ctype or any(k in resp.url for k in site.api_keywords)

async def capture_site(browser, site: SiteConfig, out_dir: str, aliases: dict) -> dict:
    status = {'domain': site.domain, 'pages': 0, 'payloads': 0, 'records': 0, 'errors': [], 'skipped': None}
    ok, why = site.permitted()
    if not ok:
        status['skipped'] = why; return status
    raw_dir = os.path.join(out_dir, 'raw', site.domain); os.makedirs(raw_dir, exist_ok=True)
    context = await browser.new_context(storage_state=site.storage_state if site.storage_state else None,
                                        user_agent='Mozilla/5.0 (GOING research; permitted capture)')
    records, pending = [], []
    async def on_response(resp):
        try:
            if not is_api_response(resp, site) or resp.status >= 400: return
            body = await resp.body()
            try: payload = json.loads(body)
            except ValueError: return
            now = datetime.now(timezone.utc).isoformat(timespec='seconds')
            sha = hashlib.sha256(body).hexdigest()
            json.dump({'url': resp.url, 'status': resp.status, 'captured_at': now, 'sha256': sha, 'payload': payload},
                      open(os.path.join(raw_dir, f'{int(time.time() * 1000)}_{sha[:12]}.json'), 'w'))
            status['payloads'] += 1
            merged = {**aliases, **{key_form(k): v for k, v in site.field_aliases.items()}}
            for lst in find_record_lists(payload, site.record_paths):
                for item in lst:
                    rec = normalize(item, merged)
                    for frag, defaults in site.endpoint_defaults.items():
                        if frag in resp.url:
                            for k, v in defaults.items():
                                if rec.get(k) is None: rec[k] = v
                    if looks_like_record(rec):
                        rec.update({'source_domain': site.domain, 'captured_at': now, 'request_url': resp.url,
                                    'record_type': rec.get('record_type') or 'pick'})
                        records.append(rec)
        except Exception as e:
            status['errors'].append(f'response {resp.url[:120]}: {e!r}'[:300])
    def listener(resp): pending.append(asyncio.ensure_future(on_response(resp)))
    try:
        page = await context.new_page(); page.on('response', listener)
        for url in site.urls:
            try:
                if site.wait.response_keyword:
                    async with page.expect_response(lambda r: site.wait.response_keyword in r.url, timeout=site.wait.timeout_ms):
                        await page.goto(url, wait_until='domcontentloaded', timeout=site.wait.timeout_ms)
                else:
                    until = site.wait.until if site.wait.until in ('networkidle', 'load', 'domcontentloaded') else 'domcontentloaded'
                    await page.goto(url, wait_until=until, timeout=site.wait.timeout_ms)
                if site.wait.until == 'selector' and site.wait.selector:
                    await page.wait_for_selector(site.wait.selector, timeout=site.wait.timeout_ms)
                await page.wait_for_timeout(site.wait.extra_ms)
                status['pages'] += 1
            except Exception as e:                     # a timeout or failure on one page never stops the run
                status['errors'].append(f'{url}: {type(e).__name__}: {str(e)[:200]}')
            await page.wait_for_timeout(site.delay_ms)
        if pending: await asyncio.gather(*pending, return_exceptions=True)
    except Exception as e:
        status['errors'].append(f'site: {type(e).__name__}: {str(e)[:200]}')
    finally:
        await context.close()
    status['records'] = len(records); status['_records'] = records
    return status

async def run(config_path: str, out_dir: str, only: list[str] | None) -> dict:
    from playwright.async_api import async_playwright
    sites, global_aliases = load_config(config_path)
    aliases = {**DEFAULT_ALIASES, **{key_form(k): v for k, v in global_aliases.items()}}
    if only: sites = [s for s in sites if s.domain in only]
    os.makedirs(out_dir, exist_ok=True)
    async with async_playwright() as p:
        exe = os.environ.get('CHROMIUM_PATH')           # e.g. a preinstalled browser; default: Playwright's own
        browser = await p.chromium.launch(**({'executable_path': exe} if exe else {}))
        results = []
        for site in sites:                              # one site at a time; each is isolated by its own try blocks
            try: results.append(await capture_site(browser, site, out_dir, aliases))
            except Exception as e: results.append({'domain': site.domain, 'errors': [repr(e)[:300]], 'records': 0})
        await browser.close()
    compiled_path = os.path.join(out_dir, 'compiled_records.json')
    previous = json.load(open(compiled_path)) if os.path.exists(compiled_path) else []
    seen = {json.dumps({k: r.get(k) for k in TARGET if k not in ('captured_at', 'request_url')}, sort_keys=True, default=str) for r in previous}
    new = []
    for res in results:
        for r in res.pop('_records', []):
            key = json.dumps({k: r.get(k) for k in TARGET if k not in ('captured_at', 'request_url')}, sort_keys=True, default=str)
            if key not in seen: seen.add(key); new.append(r)
    json.dump(previous + new, open(compiled_path, 'w'), indent=1, default=str)
    summary = {'run_at': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'new_records': len(new),
               'total_records': len(previous) + len(new), 'sites': results}
    json.dump(summary, open(os.path.join(out_dir, 'run_summary.json'), 'w'), indent=1)
    return summary

if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('config'); ap.add_argument('out_dir'); ap.add_argument('--only', nargs='*')
    a = ap.parse_args()
    s = asyncio.run(run(a.config, a.out_dir, a.only))
    for site in s['sites']:
        print(f"{site['domain']}: " + (f"skipped ({site['skipped']})" if site.get('skipped') else
              f"{site.get('pages', 0)} pages, {site.get('payloads', 0)} payloads, {site.get('records', 0)} records, {len(site.get('errors', []))} errors"))
    print('new records:', s['new_records'], '| total:', s['total_records'])
