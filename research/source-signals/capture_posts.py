"""Capture outside sources' posts (PREREG.md). Runs on the lab server every 5 minutes.
Intake: rows with a post_url in the Source Tracker sheet (published CSV: env SOURCE_SHEET_CSV, else the GOING
repository variable of that name), and, if env X_BEARER_TOKEN is set, the official X API timelines of the handles in
handles.txt. Each post: publish time from its ID, original text from X's official embed endpoint, stored unchanged
with SHA-256 and the capture time; a ledger line per post. Posts under 7 days old are re-checked twice a day and
marked deleted if they disappear. Usage: python3 capture_posts.py STORE"""
import sys, os, json, re, hashlib, time, html, subprocess, urllib.request, urllib.error, urllib.parse, csv, io
from datetime import datetime, timezone
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
STORE = sys.argv[1]; RAW = os.path.join(STORE, 'posts', 'raw'); LEDGER = os.path.join(STORE, 'posts', 'ledger.jsonl')
os.makedirs(RAW, exist_ok=True)
now = time.time(); iso = lambda t: datetime.fromtimestamp(t, timezone.utc).isoformat(timespec='seconds')
UA = {'User-Agent': 'GOING research (source tracking)'}

def post_time(pid):
    """X post IDs encode the creation time: milliseconds since 2010-11-04 01:42:54.657 UTC in the bits above 22."""
    return ((int(pid) >> 22) + 1288834974657) / 1000

def oembed(url):
    q = 'https://publish.x.com/oembed?' + urllib.parse.urlencode({'url': url, 'omit_script': 'true', 'dnt': 'true'})
    try:
        with urllib.request.urlopen(urllib.request.Request(q, headers=UA), timeout=30) as r: return r.status, json.load(r)
    except urllib.error.HTTPError as e: return e.code, None

def text_of(embed_html):
    m = re.search(r'<p[^>]*>(.*?)</p>', embed_html or '', re.S)
    t = re.sub(r'<br\s*/?>', '\n', m.group(1) if m else ''); t = re.sub(r'<[^>]+>', '', t)
    return html.unescape(t).strip()

def sheet_url():
    u = os.environ.get('SOURCE_SHEET_CSV', '')
    if u: return u
    try:
        out = subprocess.run(['gh', 'api', 'repos/daboli69/GOING/actions/variables/SOURCE_SHEET_CSV', '--jq', '.value'],
                             capture_output=True, text=True, timeout=30)
        return out.stdout.strip()
    except Exception: return ''

def store_post(pid, url, handle, payload, via, typed=None):
    path = os.path.join(RAW, f'{pid}.json')
    if os.path.exists(path): return False
    body = json.dumps(payload, sort_keys=True)
    rec = {'id': str(pid), 'url': url, 'handle': handle, 'published_at': iso(post_time(pid)), 'published_ts': post_time(pid),
           'captured_at': iso(now), 'via': via, 'sha256': hashlib.sha256(body.encode()).hexdigest(), 'payload': payload,
           'text': text_of(payload.get('html')) if via == 'oembed' else payload.get('text', ''), 'typed': typed or {},
           'checks': [{'at': iso(now), 'status': 'present'}]}
    json.dump(rec, open(path, 'w'))
    if now - rec['published_ts'] <= 600: follow(rec)
    with open(LEDGER, 'a') as f:
        f.write(json.dumps({k: rec[k] for k in ('id', 'handle', 'published_at', 'captured_at', 'via', 'sha256')}) + '\n')
    return True

def follow(rec):
    """Paper follower order (PREREG.md): a post captured within 10 minutes of publication -> buy its side at the live
    Kalshi ask, logged with the decision time. Nothing is sent to Kalshi."""
    try:
        sys.path.insert(0, os.path.join(HERE, '..', 'market-first'))
        from parse_post import parse
        from s4_sources import Resolver
        from capture_kalshi import get
        picks, _ = parse(rec.get('text', ''), rec.get('typed'))
        R = Resolver(STORE)
        for pk in picks:
            r, _ = R.resolve(pk, rec['published_ts'])
            if not r: continue
            m = get('/markets/' + r['ticker']).get('market', {})
            b, a = float(m.get('yes_bid_dollars') or 0), float(m.get('yes_ask_dollars') or 1)
            if not (b > 0 and a < 1): continue
            yes = pk['side'] == 'Over'
            order = {'signal': 'S4', 'source': (rec.get('typed') or {}).get('source') or rec['handle'], 'post': rec['id'],
                     'published_at': rec['published_at'], 'ticker': r['ticker'], 'tip': r['start'], 'side': 'yes' if yes else 'no',
                     'type': 'taker', 'price': a if yes else round(1 - b, 4), 'bid': b, 'ask': a, 'decided_at': iso(time.time())}
            os.makedirs(os.path.join(STORE, 'paper'), exist_ok=True)
            with open(os.path.join(STORE, 'paper', 'orders.jsonl'), 'a') as f: f.write(json.dumps(order) + '\n')
    except Exception as e: print('paper follow failed', rec['id'], repr(e)[:160])

new = 0
# 1) Sheet intake
url = sheet_url()
if re.match(r'^https://docs\.google\.com/spreadsheets/.+output=csv', url):
    try:
        rows = list(csv.DictReader(io.StringIO(urllib.request.urlopen(url, timeout=60).read().decode('utf-8'))))
    except Exception as e: rows = []; print('sheet unavailable:', repr(e)[:120])
    for r in rows:
        r = {(k or '').strip().lower().replace(' ', '_'): (v or '').strip() for k, v in r.items()}
        m = re.search(r'(?:x|twitter)\.com/([A-Za-z0-9_]+)/status/(\d+)', r.get('post_url', ''))
        if not m or os.path.exists(os.path.join(RAW, f'{m[2]}.json')): continue
        status, emb = oembed(f'https://x.com/{m[1]}/status/{m[2]}')
        typed = {k: r[k] for k in ('sport', 'market', 'player', 'side', 'line', 'price', 'probability', 'projection', 'source') if r.get(k)}
        if emb: new += store_post(m[2], emb.get('url'), m[1], emb, 'oembed', typed)
        elif typed: new += store_post(m[2], f'https://x.com/{m[1]}/status/{m[2]}', m[1], {'unavailable': status}, 'sheet', typed)
        time.sleep(.5)
# 2) Official X API (optional; needs a key with read access)
tok = os.environ.get('X_BEARER_TOKEN')
hfile = os.path.join(STORE, 'posts', 'handles.txt')
if tok and os.path.exists(hfile):
    state_p = os.path.join(STORE, 'posts', 'x_api_state.json'); st = json.load(open(state_p)) if os.path.exists(state_p) else {}
    def api(path):
        with urllib.request.urlopen(urllib.request.Request('https://api.x.com/2' + path, headers={'Authorization': 'Bearer ' + tok, **UA}), timeout=30) as r:
            return json.load(r)
    for h in [x.strip().lstrip('@') for x in open(hfile) if x.strip()]:
        try:
            uid = st.get(h, {}).get('id') or api(f'/users/by/username/{h}')['data']['id']
            q = f'/users/{uid}/tweets?max_results=100&tweet.fields=created_at' + (f"&since_id={st[h]['since']}" if st.get(h, {}).get('since') else '')
            data = api(q).get('data', [])
            for t in data: new += store_post(t['id'], f'https://x.com/{h}/status/{t["id"]}', h, t, 'x_api')
            st[h] = {'id': uid, 'since': max([t['id'] for t in data], key=int) if data else st.get(h, {}).get('since')}
        except Exception as e: print('X API', h, repr(e)[:120])
    json.dump(st, open(state_p, 'w'))
# 3) Deletion checks: posts under 7 days old, twice a day
for f in os.listdir(RAW):
    rec = json.load(open(os.path.join(RAW, f)))
    if rec['via'] == 'sheet' or now - rec['published_ts'] > 7 * 86400 or rec.get('deleted_at'): continue
    last = datetime.fromisoformat(rec['checks'][-1]['at']).timestamp()
    if now - last < 12 * 3600: continue
    status, emb = oembed(rec['url'])
    rec['checks'].append({'at': iso(now), 'status': 'present' if emb else f'missing {status}'})
    if status == 404: rec['deleted_at'] = iso(now)
    json.dump(rec, open(os.path.join(RAW, f), 'w'))
print(iso(now), 'new posts', new, flush=True)
