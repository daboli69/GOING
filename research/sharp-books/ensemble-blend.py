"""Does GOING's NBA or NFL ensemble add anything once Pinnacle's main line (60 minutes before) is known?
Fixed weights are scored, so nothing is tuned on these games. The fitted weight is shown for direction only.
python3 -I ensemble-blend.py RAW_DIR GAME_LINES_OUT FEED_DIR   (FEED_DIR: nba.json, nfl.json, close.json)"""
import json, glob, math, sys, datetime as dt
raw, gl, feed = sys.argv[1:]
NICK = dict(nba=dict(Hawks='ATL',Celtics='BOS',Nets='BKN',Hornets='CHA',Bulls='CHI',Cavaliers='CLE',Mavericks='DAL',Nuggets='DEN',Pistons='DET',Warriors='GS',Rockets='HOU',Pacers='IND',Clippers='LAC',Lakers='LAL',Grizzlies='MEM',Heat='MIA',Bucks='MIL',Timberwolves='MIN',Pelicans='NO',Knicks='NY',Thunder='OKC',Magic='ORL',Suns='PHX',Blazers='POR',Kings='SAC',Spurs='SA',Raptors='TOR',Jazz='UTAH',Wizards='WSH', **{'76ers':'PHI'}),
 nfl=dict(Cardinals='ARI',Falcons='ATL',Ravens='BAL',Bills='BUF',Panthers='CAR',Bears='CHI',Bengals='CIN',Browns='CLE',Cowboys='DAL',Broncos='DEN',Lions='DET',Packers='GB',Texans='HOU',Colts='IND',Jaguars='JAX',Chiefs='KC',Raiders='LV',Chargers='LAC',Rams='LA',Dolphins='MIA',Vikings='MIN',Patriots='NE',Saints='NO',Giants='NYG',Jets='NYJ',Eagles='PHI',Steelers='PIT',Seahawks='SEA',Buccaneers='TB',Titans='TEN',Commanders='WAS', **{'49ers':'SF'}))
ALT = dict(GSW='GS', NOP='NO', NYK='NY', SAS='SA', UTA='UTAH', WAS='WSH')
T = lambda s: dt.datetime.fromisoformat(s.replace('Z', '+00:00'))
PIN = {}
for f in glob.glob(gl+'/gl-*.json'):
    for m in json.load(open(f))['main']: PIN.setdefault((m['sport'], m['game']), {})[m['market']] = m
odds = []
for sp in ('nba', 'nfl'):
    for e in json.load(open(f'{raw}/{sp}-scores.json')):
        n = lambda s: NICK[sp].get(s.split()[-1])
        odds.append((sp, n(e['away_team']), n(e['home_team']), T(e['commence_time']), PIN.get((sp, str(e['id'])), {}), e))
def find(sp, a, h, t):
    x = [o for o in odds if o[0] == sp and o[1] == a and o[2] == h and abs((o[3]-t).total_seconds()) < 6*3600]
    return x[0] if len(x) == 1 else None
G = {'nba': [], 'nfl': []}
nba = json.load(open(feed+'/nba.json')); full = nba['games']; seen = set()
rows = [dict(gid=g['gid'], iso=g['iso'], a=g['a'], h=g['h'], p=g['p']) for g in json.load(open(feed+'/close.json'))['games'] if g.get('p') is not None]
rows += [dict(gid=g['gid'], iso=g['tipoff_utc'], a=g['away'], h=g['home'], p=g['p_home']) for d in nba['days'].values() for g in d if g.get('completed') and g.get('p_home') is not None]
for r in rows:
    if str(r['gid']) in seen: continue
    c = lambda x: ALT.get(x, x); o = find('nba', c(r['a']), c(r['h']), T(r['iso']))
    if not o: continue
    seen.add(str(r['gid'])); x = full.get(str(r['gid'])) or {}; ex = x.get('expected') or {}
    early = x.get('headline') and T(x['headline']['saved_at']) < T(r['iso'])
    G['nba'].append((o, r['p'], ex.get('margin') if early else None, ex.get('total') if early else None))
for g in json.load(open(feed+'/nfl.json'))['games']:
    c = (g.get('forecast') or {}).get('champion')
    if g['status'] != 'final' or not c: continue
    o = find('nfl', g['away_team'], g['home_team'], T(g['kickoff_utc']))
    if o: G['nfl'].append((o, c['p_home'], c.get('margin_home'), None))
clip = lambda p: min(.99, max(.01, p)); lg = lambda p: math.log(clip(p)/(1-clip(p))); sg = lambda z: 1/(1+math.exp(-z)); ll = lambda p, y: -math.log(clip(p) if y else 1-clip(p))
def st(v):
    n = len(v); m = sum(v)/n; s = math.sqrt(sum((x-m)**2 for x in v)/(n-1)/n); return f'{m:+.3f} (t {m/s:+.1f})'
for sp, R in G.items():
    W = [(p, o[4]['h2h']['pinnacle'], o[4]['h2h']['won']) for o, p, _, _ in R if o[4].get('h2h') and o[4]['h2h']['pinnacle'] is not None]
    if not W: print(sp, 'none'); continue
    print('==', sp, 'winners', len(W), 'model right', round(sum((p >= .5) == (y == 1) for p, _, y in W)/len(W), 3), 'Pinnacle right', round(sum((q >= .5) == (y == 1) for _, q, y in W)/len(W), 3))
    base = [ll(q, y) for _, q, y in W]
    for w in (0, .1, .25, .5, 1):
        v = [ll(sg((1-w)*lg(q)+w*lg(p)), y) for p, q, y in W]; print(f'  model weight {w}: log loss {sum(v)/len(v):.4f}', '' if w == 0 else 'worse than Pinnacle by '+st([a-b for a, b in zip(v, base)]))
    w = 0
    for _ in range(50):
        g = h = 0
        for p, q, y in W: d = lg(p)-lg(q); z = sg(lg(q)+w*d); g += (z-y)*d; h += z*(1-z)*d*d
        w -= g/h
    print(f'  fitted model weight {w:+.2f} (se {1/math.sqrt(h):.2f})')
    big = [(p, q, y) for p, q, y in W if abs(p-q) >= .10]
    if big: print('  10+ points apart', len(big), 'result beyond Pinnacle toward the model', st([(y-q)*(1 if p > q else -1) for p, q, y in big]))
    for name, i, mk in (('margin', 2, 'spreads'), ('total', 3, 'totals')):
        x = []
        for r in R:
            o, m = r[0], r[0][4].get(mk)
            if r[i] is None or not m: continue
            H, A = float(o[5]['home_score']), float(o[5]['away_score']); line = -m['point'] if mk == 'spreads' else m['point']
            x.append((r[i], line, H-A if mk == 'spreads' else H+A))
        if len(x) < 15: print('  ', name, 'too few', len(x)); continue
        b = [abs(l-y) for _, l, y in x]; print(f'  {name}: {len(x)} games, average miss Pinnacle {sum(b)/len(b):.2f}', end='')
        for w in (.1, .25, .5, 1): v = [abs((1-w)*l+w*p-y) for p, l, y in x]; print(f' | model weight {w}: {sum(v)/len(v):.2f}, worse by', st([a-c for a, c in zip(v, b)]), end='')
        sxx = sum((p-l)**2 for p, l, _ in x); s = sum((p-l)*(y-l) for p, l, y in x)/sxx; se = math.sqrt(sum((y-l-s*(p-l))**2 for p, l, y in x)/(len(x)-1)/sxx); print(f' | fitted weight {s:+.2f} (se {se:.2f})')
