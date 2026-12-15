"""Real-time paper-trading log (PREREG.md). Every 5 minutes on the lab server:
  S1: for games tipping in 55 to 65 minutes, fit each Kalshi ladder now and log the orders S1 would place.
  S2: for official injury report changes published since the last run (key players newly Out or Doubtful), log a
      taker buy of each teammate's strike nearest 50%.
Orders are appended to STORE/paper/orders.jsonl with the decision time and the live quote; nothing is sent to Kalshi.
Grading (paper_grade.py) uses the stored candles for the close and Kalshi's settlement.
Usage: python3 paper_trader.py STORE"""
import sys, os, json, glob, math, time, re, unicodedata, urllib.request
from datetime import datetime, timezone
import numpy as np
from scipy.optimize import minimize
from scipy.stats import nbinom
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from capture_kalshi import get, tips_from_reports, MONTHS
from store import taker_fee
STORE = sys.argv[1]; LOG = os.path.join(STORE, 'paper', 'orders.jsonl'); STATE = os.path.join(STORE, 'paper', 'state.json')
SERIES = {'KXNBAPTS': 'Points', 'KXNBAREB': 'Rebounds', 'KXNBAAST': 'Assists', 'KXNBA3PT': 'Threes'}
THETA = .04
now = time.time(); os.makedirs(os.path.dirname(LOG), exist_ok=True)
state = json.load(open(STATE)) if os.path.exists(STATE) else {'s1_games': [], 'last_report': 0}
def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return ' '.join(w for w in re.sub(r'[^a-z ]', ' ', s).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv', 'v'))
def log(order):
    order.update({'decided_at': datetime.fromtimestamp(now, timezone.utc).isoformat(timespec='seconds')})
    with open(LOG, 'a') as f: f.write(json.dumps(order) + '\n')
def ladder(event):
    """Live quotes for every 'greater' strike of an event: [(market, bid, ask)] from the market list."""
    ms = get('/markets', event_ticker=event, limit=200).get('markets', [])
    out = []
    for m in ms:
        if m.get('strike_type') != 'greater' or m.get('status') not in ('active', 'open'): continue
        b, a = float(m.get('yes_bid_dollars') or 0), float(m.get('yes_ask_dollars') or 1)
        out.append((m, b, a))
    return out
usable = lambda b, a: b > 0 and a < 1 and a - b <= .06 + 1e-9
from datetime import timedelta
_today = datetime.now().date()
tips = tips_from_reports(STORE, {(_today + timedelta(n)).isoformat() for n in (-1, 0, 1)})
today = [(k, datetime.fromisoformat(v).timestamp()) for k, v in tips.items()]

# S1 at tip - 60 minutes
for key, tip in today:
    if not (55 * 60 <= tip - now <= 65 * 60) or key in state['s1_games']: continue
    day, a, h = key.split('|'); y, mo, d = day.split('-')
    code = f"{y[2:]}{list(MONTHS)[int(mo) - 1]}{d}{a}{h}"
    for series, stat in SERIES.items():
        quotes = ladder(f'{series}-{code}'); by = {}
        for m, b, ask in quotes:
            if usable(b, ask): by.setdefault(m['title'].split(':')[0].strip(), []).append((m, b, ask))
        for player, xs in by.items():
            if len(xs) < 3: continue
            k = np.floor([m['floor_strike'] for m, _, _ in xs]); mids = np.array([(b + ask) / 2 for _, b, ask in xs])
            loss = lambda x: float(np.sum((nbinom.sf(k, math.exp(x[1]), math.exp(x[1]) / (math.exp(x[1]) + math.exp(x[0]))) - mids) ** 2))
            r = min((minimize(loss, [math.log(max(m0, .5)), math.log(s0)], method='Nelder-Mead') for m0 in (np.median(k), np.mean(k) + 1) for s0 in (2., 8., 30.)), key=lambda r: r.fun)
            mu, size = math.exp(r.x[0]), math.exp(r.x[1]); fitted = nbinom.sf(k, size, size / (size + mu))
            for (m, b, ask), mid, f in zip(xs, mids, fitted):
                dev = mid - f
                if abs(dev) < THETA: continue
                yes = dev < 0
                for kind, price in (('taker', ask if yes else 1 - b), ('maker', b if yes else 1 - ask)):
                    log({'signal': 'S1', 'game': key, 'tip': tip, 'ticker': m['ticker'], 'stat': stat, 'player': player, 'side': 'yes' if yes else 'no',
                         'type': kind, 'price': round(price, 4), 'bid': b, 'ask': ask, 'deviation': round(float(dev), 4), 'fit_mean': round(mu, 3), 'fit_size': round(size, 3)})
    state['s1_games'].append(key)

# S2: report changes published since the last run
reports = []
for f in [g for day in sorted({(_today + timedelta(n)).isoformat() for n in (-1, 0)}) for g in glob.glob(os.path.join(STORE, 'injury', 'meta', day, '*.json'))]:
    m = json.load(open(f))
    if m.get('rows') is not None and m.get('last_modified'): reports.append((datetime.fromisoformat(m['last_modified']).timestamp(), m['rows']))
reports.sort(key=lambda x: x[0])
try:
    opp = json.load(urllib.request.urlopen('https://daboli69.github.io/GOING/data/models/nba-opportunity.json', timeout=30))['players']
    minutes = {norm(p['name']): p.get('minutes', 0) for p in opp.values()}
except Exception: minutes = {}
OKS, BAD = {'Questionable', 'Probable', 'Available'}, {'Out', 'Doubtful'}
def statuses(rows):
    out = {}
    for r in rows:
        if r.get('not_yet_submitted') or not r.get('matchup'): continue
        last, _, first = (r.get('player_name_raw') or '').partition(',')
        out.setdefault((r['game_date'], r['matchup'], r['team']), {})[norm(first + ' ' + last)] = r['status']
    return out
for i in range(1, len(reports)):
    t0, rows = reports[i]
    if t0 <= state['last_report'] or now - t0 > 30 * 60: continue
    prev, cur = statuses(reports[i - 1][1]), statuses(rows)
    for key, players in cur.items():
        if key not in prev: continue
        for p, st in players.items():
            if st not in BAD or not (prev[key].get(p) is None or prev[key].get(p) in OKS) or minutes.get(p, 0) < 20: continue
            gdate, matchup, team = key; a, h = matchup.split('@'); a, h = ({'GS': 'GSW', 'NY': 'NYK', 'SA': 'SAS', 'NO': 'NOP', 'UTAH': 'UTA', 'WSH': 'WAS'}.get(x, x) for x in (a, h))
            mm, dd, yy = gdate.split('/'); code = f"{yy[2:]}{list(MONTHS)[int(mm) - 1]}{dd}{a}{h}"
            tip = tips.get(f"{yy}-{mm}-{dd}|{a}|{h}")
            if not tip or datetime.fromisoformat(tip).timestamp() - now < 20 * 60: continue
            out_now = {q for q, s in players.items() if s in BAD}
            for series in ('KXNBAPTS', 'KXNBAREB', 'KXNBAAST'):
                quotes = ladder(f'{series}-{code}')
                mine = [m for m, _, _ in quotes if norm(m['title'].split(':')[0]) == p]
                if not mine: continue
                team_code = re.match(r'[A-Z]+?(?=[A-Z][A-Z]+\d)', mine[0]['ticker'].split('-')[2])
                by = {}
                for m, b, ask in quotes:
                    name = norm(m['title'].split(':')[0])
                    if name in out_now or minutes.get(name, 0) < 15 or not usable(b, ask) or not team_code or not m['ticker'].split('-')[2].startswith(team_code.group(0)): continue
                    if .25 <= (b + ask) / 2 <= .75: by.setdefault(name, []).append((abs((b + ask) / 2 - .5), m, b, ask))
                for name, xs in by.items():
                    _, m, b, ask = min(xs, key=lambda z: z[0])
                    log({'signal': 'S2', 'game': f"{yy}-{mm}-{dd}|{a}|{h}", 'tip': datetime.fromisoformat(tip).timestamp(), 'report_published': t0,
                         'player_out': p, 'status': st, 'ticker': m['ticker'], 'stat': SERIES[series], 'player': name, 'side': 'yes', 'type': 'taker',
                         'price': ask, 'bid': b, 'ask': ask})
state['last_report'] = max([t for t, _ in reports] + [state['last_report']])
state['s1_games'] = state['s1_games'][-500:]
json.dump(state, open(STATE, 'w'))
