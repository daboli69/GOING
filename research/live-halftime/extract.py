"""Provider price history + play-by-play -> one row per player, stat, moment and offered line. Usage: extract.py RAW_DIR OUT_DIR [ids...]"""
import gzip, json, os, re, sys, unicodedata
from datetime import datetime
from multiprocessing import Pool
STATS = {'player_points': 'pts', 'player_rebounds': 'reb', 'player_assists': 'ast', 'player_threes': 'thr'}
def norm(s):
    s = re.sub(r"[.'’]", '', unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower())
    return re.sub(r'[^a-z]+', ' ', re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s)).strip()
def ts(s): return datetime.fromisoformat(re.sub(r'\.\d+', '', s).replace('Z', '+00:00')).timestamp()
def prob(a): return None if not a else (100 / (a + 100) if a > 0 else -a / (-a + 100))

def box(plays, upto):
    """Stats, seconds on court and fouls for every player over the plays before `upto` (elapsed seconds of game time)."""
    out, last, score = {}, 0, (0, 0)
    get = lambda p: out.setdefault(p, dict(pts=0, reb=0, ast=0, thr=0, sec=0, pf=0))
    prev = None
    for x in plays:
        e = min(x['elapsed_seconds'], upto)
        if prev and e > last:
            for p in prev['home'] + prev['away']: get(p)['sec'] += e - last
        last = max(last, e)
        if x['elapsed_seconds'] > upto or (x['elapsed_seconds'] == upto and x['type'] == 'period' and x['sub_type'] == 'start' and upto > 0): break
        prev = x.get('on_court') or prev
        p = x.get('player_id')
        if x.get('shot_result') == 'made' and p:
            get(p)['pts'] += x.get('points') or 0
            if (x.get('points') or 0) == 3: get(p)['thr'] += 1
            if x.get('assist_player_id'): get(x['assist_player_id'])['ast'] += 1
        if x['type'] == 'rebound' and p and 'team' not in (x.get('qualifiers') or []): get(p)['reb'] += 1
        if x['type'] == 'foul' and p and x['sub_type'] in ('personal', 'offensive', 'loose ball'): get(p)['pf'] += 1
        score = (x['score_home'], x['score_away'])
    return out, score

def moments(plays):
    end = {x['period']: ts(x['wall_time']) for x in plays if x['type'] == 'period' and x['sub_type'] == 'end' and x.get('wall_time')}
    start = [ts(x['wall_time']) for x in plays if x['type'] == 'period' and x['sub_type'] == 'start' and x['period'] == 1]
    m = {}
    if start: m['pre'] = (start[0] - 30, 0)
    if 2 in end: m['half'] = (end[2] + 360, 1440)
    q3 = [x for x in plays if x['period'] == 3 and x['elapsed_seconds'] >= 1800]
    if q3: m['q3mid'] = (ts(q3[0]['wall_time']), q3[0]['elapsed_seconds'])
    if 3 in end: m['q3end'] = (end[3] + 30, 2160)
    return m

def line_of(o, snap):
    n = o['name']
    if re.match(r'^\d+\+', n): return 'Over', int(re.match(r'^\d+', n).group()) - .5
    if n in ('Over', 'Under'): return n, snap['point']
    return None, None

def one(a):
    raw, out, gid = a
    try: P = json.load(gzip.open(f'{raw}/{gid}.plays.json.gz')); D = json.load(gzip.open(f'{raw}/{gid}.odds.json.gz'))
    except Exception as e: return f'{gid} unreadable {e}'
    plays = [x for x in P['plays'] if x.get('wall_time')]
    if not P['final'] or not plays: return f'{gid} no plays'
    M, last = moments(plays), max(x['elapsed_seconds'] for x in plays)
    final, fs = box(plays, 1e9)
    names = {norm(x['name']): x for x in P['players']}
    quotes = {}  # (moment, name, stat, side, line) -> {book: [prob, american, age, american a minute later]}
    games = {}
    for b in D['bookmakers']:
        for m in b['markets']:
            if m.get('period'): continue
            off = [(ts(s['suspended_at']), ts(s['reopened_at']) if s['reopened_at'] else 9e12) for s in m['suspensions']]
            shut = lambda t: any(x <= t < y for x, y in off)
            stat = STATS.get(m['key'])
            if stat is None and (m.get('team') or 'eam Total' in m['description'] or m['key'] == 'totals' and re.search(r'[A-Z][a-z]+ .*Total Points', m['description'] or '')): continue
            for o in m['outcomes']:
                snaps = [(ts(s['recorded_at']), s) for s in o['snapshots']]
                for k, (t, _) in M.items():
                    if shut(t): continue
                    before = [x for x in snaps if x[0] <= t]
                    if not before: continue
                    at, s = max(before, key=lambda x: x[0]); age = t - at
                    if age > (900 if k != 'pre' else 5400) or not s['price']: continue
                    after = None
                    if not shut(t + 60):
                        near = [x for x in snaps if x[0] <= t + 60]
                        after = max(near, key=lambda x: x[0])[1]
                    later = after['price'] if after and after['point'] == s['point'] else None
                    if stat:
                        side, line = line_of(o, s)
                        if side is None or line is None: continue
                        key = (k, norm(o['description']), stat, side, line); store = quotes
                    else: key = (k, m['key'], o['name'].split()[-1], s['point']); store = games
                    cur = store.setdefault(key, {}).get(b['key'])
                    if cur is None or age < cur[2]: store[key][b['key']] = [round(prob(s['price']), 4), s['price'], round(age), later, m['line_type']]
    boxes = {k: box(plays, e) for k, (_, e) in M.items()}
    rows = []
    for (k, n, stat, side, line), q in quotes.items():
        x = names.get(n)
        if not x: continue
        pid = x['player_id']; b, sc = boxes[k]; me = b.get(pid, dict(pts=0, reb=0, ast=0, thr=0, sec=0, pf=0)); f = final.get(pid)
        if not f: continue
        home = x['team'] == 'home'
        rows.append(dict(g=gid, tip=D['commence_time'], m=k, n=n, team=x['team_tricode'], start=bool(x.get('starter')), stat=stat, side=side, line=line, have=me[stat], sec=me['sec'], pf=me['pf'],
                         lead=(sc[0] - sc[1]) * (1 if home else -1), total=sum(sc), final=f[stat], fsec=f['sec'], q=q))
    gl = [dict(g=gid, tip=D['commence_time'], home=D['home_team'].split()[-1], away=D['away_team'].split()[-1], m=k, mk=mk, name=nm, pt=pt, sh=boxes[k][1][0], sa=boxes[k][1][1], fh=fs[0], fa=fs[1], ot=last > 2880, q=q) for (k, mk, nm, pt), q in games.items()]
    json.dump(dict(id=gid, ok=P.get('on_court_verified'), rows=rows, games=gl, box={k: [boxes[k][0], boxes[k][1]] for k in boxes}, final=final), gzip.open(f'{out}/{gid}.json.gz', 'wt'))
    return None
if __name__ == '__main__':
    raw, out = sys.argv[1:3]; os.makedirs(out, exist_ok=True)
    ids = sys.argv[3:] or [f.split('.')[0] for f in os.listdir(raw) if f.endswith('.odds.json.gz') and not os.path.exists(f'{out}/{f.split(".")[0]}.json.gz')]
    with Pool(3) as p: bad = [x for x in p.imap_unordered(one, [(raw, out, i) for i in ids]) if x]
    print(len(ids), 'games', bad)
