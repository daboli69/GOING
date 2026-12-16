"""Read sushibet's public free plays from its "Tonight's plays" page (server-rendered HTML, no login) and add them to
compiled_records.json for network_to_posts.py. Members-only plays are not on the public page and are never read.
Runs only if sites.config.json has a permission record for sushibet.co and robots.txt allows the page.
Usage: python3 sushibet_reader.py CONFIG.json OUT_DIR"""
import sys, os, re, json, html, hashlib, urllib.request, urllib.robotparser
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
ET = ZoneInfo('America/New_York'); UA = 'Mozilla/5.0 (GOING research; permitted capture)'
PAGE = 'https://sushibet.co/plays'
cfg_path, out_dir = sys.argv[1], sys.argv[2]
site = next((s for s in json.load(open(cfg_path))['sites'] if s['domain'] == 'sushibet.co'), None)
perm = (site or {}).get('permission') or {}
if not all(str(perm.get(k, '')).strip() for k in ('granted_by', 'granted_on', 'scope')):
    print('sushibet.co: skipped (no permission record)'); sys.exit(0)
rp = urllib.robotparser.RobotFileParser()
rp.parse(urllib.request.urlopen(urllib.request.Request('https://sushibet.co/robots.txt', headers={'User-Agent': UA}), timeout=20).read().decode().splitlines())
if not rp.can_fetch(UA, PAGE):
    print('sushibet.co: skipped (robots.txt disallows the page)'); sys.exit(0)

body = urllib.request.urlopen(urllib.request.Request(PAGE, headers={'User-Agent': UA}), timeout=30).read()
now = datetime.now(timezone.utc); s = body.decode('utf-8', 'ignore')
raw_dir = os.path.join(out_dir, 'raw', 'sushibet.co'); os.makedirs(raw_dir, exist_ok=True)
sha = hashlib.sha256(body).hexdigest()
open(os.path.join(raw_dir, f'{int(now.timestamp() * 1000)}_{sha[:12]}.html'), 'wb').write(body)   # the page, unchanged

txt = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x or ''))).strip()
upd = re.search(r'updated\s+\w{3}\s+(\d{1,2})/(\d{1,2}),\s*(\d{1,2}:\d{2}\s*[AP]M)', txt(s))
year = datetime.now(ET).year
page_day = datetime(year, int(upd[1]), int(upd[2]), tzinfo=ET).date() if upd else datetime.now(ET).date()
records = []
for row in re.findall(r'<li class="pl-row[^"]*">(.*?)</li>', s, re.S):
    g = lambda cls: re.search(rf'<span class="{cls}[^"]*">(.*?)</span>', row, re.S)
    t, sp, p, n = g('pl-t'), g('pl-sp'), g('pl-p'), g('pl-n')
    if not (p and n): continue
    pick = txt(re.search(r'<b>(.*?)</b>', p[1], re.S)[1]) if re.search(r'<b>', p[1]) else txt(p[1])
    note = txt((re.search(r'<small>(.*?)</small>', p[1], re.S) or [None, ''])[1])
    units = txt((re.search(r'<b>(.*?)</b>', n[1], re.S) or [None, ''])[1]); price = txt((re.search(r'<i>(.*?)</i>', n[1], re.S) or [None, ''])[1])
    good = re.search(r'good to\s*([+-]?\d+(?:\.\d+)?)', txt(n[1]))
    start = None
    tm = re.search(r'(\d{1,2}):(\d{2})\s*([AP]M)', txt(t[1]) if t else '')
    if tm:
        h = int(tm[1]) % 12 + (12 if tm[3] == 'PM' else 0)
        start = datetime(page_day.year, page_day.month, page_day.day, h, int(tm[2]), tzinfo=ET).isoformat()
    href = re.search(r'<a href="([^"]+)"', row)
    sport = txt(sp[1]) if sp else None
    records.append({'source_domain': 'sushibet.co', 'captured_at': now.isoformat(timespec='seconds'), 'request_url': PAGE,
                    'record_type': 'free play' if 'free play' in note else 'play', 'sport': {'CBB': 'CBB', 'NHL': 'NHL', 'CFB': 'CFB'}.get(sport, sport),
                    'event': note.split('·')[0].strip() or None, 'start_time': start, 'team': None, 'player': None, 'market': pick,
                    'side': None, 'line': None, 'price': price or None, 'probability': None, 'projection': None,
                    'units': float(re.sub(r'[^0-9.]', '', units)) if re.search(r'\d', units) else None, 'result': None, 'posted_at': None,
                    'pick_text': pick + (f' {price}' if price else '') + (f' good to {good[1]}' if good else ''),
                    'good_to': good[1] if good else None, 'extra': {'note': note, 'link': href[1] if href else None, 'page_sha256': sha}})
path = os.path.join(out_dir, 'compiled_records.json')
prev = json.load(open(path)) if os.path.exists(path) else []
key = lambda r: (r['source_domain'], r.get('market'), r.get('event'), r.get('start_time'))
seen = {key(r) for r in prev}; new = [r for r in records if key(r) not in seen]
json.dump(prev + new, open(path, 'w'), indent=1, default=str)
print(f'sushibet.co: {len(records)} public plays on the page, {len(new)} new')
