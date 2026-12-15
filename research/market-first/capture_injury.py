"""Official NBA injury reports: fetch each 15-minute slot's PDF, keep the raw file (gzip) and its Last-Modified time,
parse rows with the NBA lab's parser. Append-only: a slot already stored is never re-fetched.
Usage: python3 capture_injury.py STORE START_DATE END_DATE      (ET dates, inclusive)
       python3 capture_injury.py STORE --now                   (forward capture: today's slots up to now)"""
import sys, os, gzip, json, hashlib, io, time, urllib.request, urllib.error
from datetime import datetime, timedelta, date
from email.utils import parsedate_to_datetime
from zoneinfo import ZoneInfo
ET = ZoneInfo('America/New_York')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.environ.get('NBA_LAB', os.path.join(HERE, '..', '..', '..', 'going-labs', 'labs', 'nba-ensemble')))
from nba_lab.injury_reports import parse_pdf   # the lab's tested parser (pdfplumber)
BASE = 'https://ak-static.cms.nba.com/referee/injury/'
UA = {'User-Agent': 'GOING research (public injury report archive)'}

def slot_url(slot):
    return BASE + f"Injury-Report_{slot:%Y-%m-%d}_{slot:%I}_{slot:%M}{slot:%p}.pdf"

def fetch(store, slot):
    key = f'{slot:%Y-%m-%d_%H%M}'
    meta_path = os.path.join(store, 'injury', 'meta', key[:10], key + '.json')
    if os.path.exists(meta_path): return 'stored'
    url = slot_url(slot)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
            body, lm = r.read(), r.headers.get('Last-Modified')
    except urllib.error.HTTPError as e:
        if e.code in (403, 404): return 'missing'
        raise
    fetched = datetime.now(ET).isoformat(timespec='seconds')
    sha = hashlib.sha256(body).hexdigest()
    os.makedirs(os.path.dirname(meta_path), exist_ok=True)
    raw = os.path.join(store, 'injury', 'raw', key[:10]); os.makedirs(raw, exist_ok=True)
    with gzip.open(os.path.join(raw, key + '.pdf.gz'), 'wb') as f: f.write(body)
    meta = {'slot': slot.isoformat(), 'url': url, 'fetched_at': fetched, 'sha256': sha, 'bytes': len(body),
            'last_modified': parsedate_to_datetime(lm).astimezone(ET).isoformat() if lm else None}
    try:
        stamp, rows, issues = parse_pdf(io.BytesIO(body))
        meta.update({'report_time': str(stamp), 'rows': rows, 'issues': issues[:20]})
    except Exception as e:
        meta.update({'parse_error': repr(e)[:300]})
    json.dump(meta, open(meta_path, 'w'), default=str)
    return 'new'

def slots(day, until=None):
    t = datetime(day.year, day.month, day.day, 6, 0, tzinfo=ET)
    while t.date() == day:
        if until and t > until: break
        yield t; t += timedelta(minutes=15)

if __name__ == '__main__':
    store = sys.argv[1]
    if sys.argv[2] == '--now':
        now = datetime.now(ET); days = [(now.date() - timedelta(days=1), None), (now.date(), now)]   # yesterday's late slots too
    else:
        a, b = date.fromisoformat(sys.argv[2]), date.fromisoformat(sys.argv[3])
        days = [(a + timedelta(n), None) for n in range((b - a).days + 1)]
    from concurrent.futures import ThreadPoolExecutor
    def one(s):
        for attempt in range(3):
            try: return fetch(store, s)
            except Exception: time.sleep(2 * (attempt + 1))
        return 'error'
    counts = {}
    with ThreadPoolExecutor(int(os.environ.get('WORKERS', '4'))) as pool:
        for day, until in days:
            for r in pool.map(one, list(slots(day, until))): counts[r] = counts.get(r, 0) + 1
            print(day, counts, flush=True)
