"""Kalshi NBA and NFL player prop ladders: every strike's 1-minute bid/ask candles from start - 6 hours to start + 4
hours (through the game), raw API responses kept unchanged (gzip) with the fetch time. Append-only: an event already stored is skipped.
Usage: python3 capture_kalshi.py STORE TIPS.json START_DATE END_DATE
       python3 capture_kalshi.py STORE --nfl START_DATE END_DATE   (kickoffs from GOING's published NFL schedule)
NBA files go to STORE/kalshi, NFL files to STORE/kalshi-nfl, because the NBA studies read everything in STORE/kalshi.
TIPS.json: {"YYYY-MM-DD|TEAM|TEAM": "tip ISO UTC"} with Kalshi team codes (built by tips.py), or --from-reports to read
tip times from the stored official injury reports (forward capture). Only games whose window ended 10 minutes ago are
stored, so a stored window is always complete."""
import sys, os, gzip, json, time, urllib.request, urllib.error, re
from datetime import datetime, timedelta, timezone, date
API = 'https://api.elections.kalshi.com/trade-api/v2'
SERIES = ('KXNBAPTS', 'KXNBAREB', 'KXNBAAST', 'KXNBA3PT')
NFL_SERIES = ('KXNFLRECYDS', 'KXNFLRSHYDS', 'KXNFLPASSYDS', 'KXNFLREC', 'KXNFLRSHATT', 'KXNFLPASSATT', 'KXNFLPASSCOMP', 'KXNFLTD', 'KXNFLFIRSTTD')
BEFORE, AFTER = timedelta(hours=6), timedelta(hours=4)
BATCH = 10000 // (int((BEFORE + AFTER).total_seconds() // 60) + 1)   # the API caps a call at 10,000 requested candles
MONTHS = {m: i for i, m in enumerate(('JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'), 1)}

def get(path, **q):
    url = API + path + ('?' + '&'.join(f'{k}={v}' for k, v in q.items() if v is not None) if q else '')
    for attempt in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'GOING research'}), timeout=60) as r:
                rem, reset, cost = (float(r.headers.get(h) or 0) for h in ('x-ratelimit-remaining', 'x-ratelimit-reset', 'x-ratelimit-cost'))
                body = json.load(r)
            if cost and rem < 2 * cost: time.sleep(reset + .2)
            return body
        except urllib.error.HTTPError as e:
            if e.code == 429: time.sleep(3 + 2 * attempt); continue
            if e.code >= 500: time.sleep(2 + attempt); continue
            raise
        except (urllib.error.URLError, TimeoutError): time.sleep(2 + attempt)
    raise RuntimeError('Kalshi request failed: ' + url)

def event_date(ticker):
    m = re.match(r'[A-Z0-9]+-(\d{2})([A-Z]{3})(\d{2})([A-Z]+)$', ticker)
    return (date(2000 + int(m[1]), MONTHS[m[2]], int(m[3])), m[4]) if m else (None, None)

def events(series, start, end):
    out, cursor = [], None
    while True:
        d = get('/events', series_ticker=series, limit=200, cursor=cursor)
        for e in d.get('events', []):
            day, teams = event_date(e['event_ticker'])
            if day and start <= day <= end: out.append((day, teams, e['event_ticker']))
        cursor = d.get('cursor')
        days = [event_date(e['event_ticker'])[0] for e in d.get('events', [])]
        if not cursor or (days and min(x for x in days if x) < start): return out

def tip_for(tips, day, teams):
    for k, v in tips.items():
        d, a, h = k.split('|')
        if d == day.isoformat() and teams in (a + h, h + a): return datetime.fromisoformat(v)
    return None

NBA_TO_KALSHI = {'GS': 'GSW', 'NY': 'NYK', 'SA': 'SAS', 'NO': 'NOP', 'UTAH': 'UTA', 'WSH': 'WAS', 'PHO': 'PHX'}

def tips_from_reports(store, days=None):
    """Tip times from the official injury reports' Game Date, Game Time and Matchup columns (knowable before tip)."""
    import glob
    from zoneinfo import ZoneInfo
    out = {}
    for f in sorted(glob.glob(os.path.join(store, 'injury', 'meta', '*', '*.json'))):
        if days and os.path.basename(os.path.dirname(f)) not in days: continue
        for r in json.load(open(f)).get('rows') or []:
            try:
                m, d = r['matchup'].split('@'), datetime.strptime(r['game_date'] + ' ' + r['game_time'].split(' ')[0], '%m/%d/%Y %I:%M')
            except Exception: continue
            t = d.replace(hour=d.hour % 12 + 12, tzinfo=ZoneInfo('America/New_York'))   # NBA tips are afternoon or evening ET
            a, h = (NBA_TO_KALSHI.get(x, x) for x in m)
            out[f"{t.date().isoformat()}|{a}|{h}"] = t.isoformat()
    return out

NFL_TO_KALSHI = {'LA': 'LAR', 'JAX': 'JAC'}

def kickoffs(games):
    """GOING's nfl-schedule.json (Eastern date and time) -> tips keyed the way tip_for reads them."""
    from zoneinfo import ZoneInfo
    out = {}
    for g in games:
        try: t = datetime.strptime(g['date'] + ' ' + g['time'], '%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('America/New_York'))
        except (KeyError, TypeError, ValueError): continue
        a, h = (NFL_TO_KALSHI.get(x, x) for x in (g['a'], g['h']))
        out[f"{g['date']}|{a}|{h}"] = t.isoformat()
    return out

if __name__ == '__main__':
    store = sys.argv[1]
    nfl = sys.argv[2] == '--nfl'
    start, end = date.fromisoformat(sys.argv[3]), date.fromisoformat(sys.argv[4])
    window = {(start + timedelta(n)).isoformat() for n in range((end - start).days + 1)}
    if nfl:
        with urllib.request.urlopen(urllib.request.Request('https://goingplaybook.com/data/nfl-schedule.json', headers={'User-Agent': 'GOING research'}), timeout=60) as r: tips = kickoffs(json.load(r))
    else: tips = tips_from_reports(store, window) if sys.argv[2] == '--from-reports' else json.load(open(sys.argv[2]))
    n = {'new': 0, 'stored': 0, 'no_tip': 0}
    for series in NFL_SERIES if nfl else SERIES:
        for day, teams, ev in events(series, start, end):
            path = os.path.join(store, 'kalshi-nfl' if nfl else 'kalshi', day.isoformat(), ev + '.json.gz')
            if os.path.exists(path): n['stored'] += 1; continue
            tip = tip_for(tips, day, teams)
            if not tip: n['no_tip'] += 1; print('no tip for', ev, flush=True); continue
            if tip + AFTER + timedelta(minutes=10) > datetime.now(timezone.utc): n.setdefault('not_finished', 0); n['not_finished'] += 1; continue
            markets, cursor = [], None
            while True:
                d = get('/markets', event_ticker=ev, limit=200, cursor=cursor); markets += d.get('markets', []); cursor = d.get('cursor')
                if not cursor: break
            a, b = int((tip - BEFORE).timestamp()), int((tip + AFTER).timestamp())
            candles = []
            tickers = [m['ticker'] for m in markets]
            for i in range(0, len(tickers), BATCH):
                candles += get('/markets/candlesticks', market_tickers=','.join(tickers[i:i + BATCH]), start_ts=a, end_ts=b, period_interval=1).get('markets', [])
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with gzip.open(path, 'wt') as f:
                json.dump({'event': ev, 'series': series, 'tip': tip.isoformat(), 'fetched_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                           'window': [a, b], 'markets': markets, 'candles': candles}, f)
            n['new'] += 1
            if n['new'] % 20 == 0: print(series, day, n, flush=True)
    print('done', n, flush=True)
