"""Tables for RESULTS.md from extract.mjs output. python3 -I analyze.py OUT_DIR"""
import json, glob, math, sys, collections
D = sys.argv[1]
load = lambda n: [r for f in sorted(glob.glob(f'{D}/{n}-*.json')) for r in json.load(open(f))]
props, plays, lines = load('props'), load('plays'), load('lines')
SH = ('pinnacle', 'novig', 'kalshi')
clip = lambda p: min(.995, max(.005, p))
ll = lambda p, y: -math.log(clip(p) if y else 1 - clip(p))
def st(v):  # [(value, game)] -> mean, clustered se, t, n, games
    n = len(v)
    if not n: return None
    m = sum(x for x, _ in v) / n; g = collections.defaultdict(float)
    for x, k in v: g[k] += x - m
    G = len(g); se = math.sqrt(sum(x*x for x in g.values()) * (G/(G-1) if G > 1 else 1)) / n
    return m, se, m/se if se else 0, n, G
f = lambda s, k=100, d=1: 'none' if not s else f'{k*s[0]:+.{d}f} (se {k*s[1]:.{d}f}, t {s[2]:+.1f}, n {s[3]}, games {s[4]})'
print('games', collections.Counter((r['sport'], r['game'])[0] for r in {(p['sport'], p['game']): p for p in props}.values()))
def pairs(rows, res, when, label):
    for a, b in (('pinnacle', 'kalshi'), ('novig', 'kalshi'), ('pinnacle', 'novig'), ('draftkings', 'kalshi'), ('draftkings', 'pinnacle'), ('draftkings', 'novig'), ('fanduel', 'pinnacle')):
        x = [r for r in rows if r[when].get(a) is not None and r[when].get(b) is not None]
        if len(x) < 30: continue
        la, lb = (sum(ll(r[when][s], r[res]) for r in x)/len(x) for s in (a, b))
        print(f'  {label} {when} {a} {la:.4f} vs {b} {lb:.4f}  diff x1000', f(st([(ll(r[when][a], r[res]) - ll(r[when][b], r[res]), r['game']) for r in x]), 1000))
for sp in ('nba', 'nfl', 'both'):
    P = [r for r in props if sp in ('both', r['sport'])]
    print('== A props', sp, 'rows', len(P)); pairs(P, 'over', 'm60', 'props'); pairs(P, 'over', 'close', 'props')
    al = [r for r in P if all(r['m60'].get(s) is not None for s in SH)]
    if al: print('  all three', len(al), {s: round(sum(ll(r['m60'][s], r['over']) for r in al)/len(al), 4) for s in (*SH, )}, 'average', round(sum(ll(sum(r['m60'][s] for s in SH)/3, r['over']) for r in al)/len(al), 4))
    for a, b in (('pinnacle', 'kalshi'), ('novig', 'kalshi'), ('pinnacle', 'novig')):
        x = [r for r in P if all(r[w].get(s) is not None for w in ('m180', 'close') for s in (a, b)) and abs(r['m180'][a]-r['m180'][b]) >= .02]
        if len(x) < 20: continue
        sg = lambda r: 1 if r['m180'][b] > r['m180'][a] else -1
        gap = sum(abs(r['m180'][a]-r['m180'][b]) for r in x)/len(x)
        print(f'  moves when 2+ pts apart at 180 min: {a} vs {b} gap {100*gap:.1f}:', a, 'moved toward the other', f(st([(sg(r)*(r['close'][a]-r['m180'][a]), r['game']) for r in x])), b, f(st([(-sg(r)*(r['close'][b]-r['m180'][b]), r['game']) for r in x])))
        y = [r for r in P if r['m60'].get(a) is not None and r['m60'].get(b) is not None and abs(r['m60'][a]-r['m60'][b]) >= .02]
        hi = lambda r, s, t: (r['over'] - r['m60'][s]) * (1 if r['m60'][t] > r['m60'][s] else -1)
        print(f'    2+ apart at 60 min: result beyond {a} toward {b}', f(st([(hi(r, a, b), r['game']) for r in y])), f'| beyond {b} toward {a}', f(st([(hi(r, b, a), r['game']) for r in y])))
    L = [r for r in lines if sp in ('both', r['sport'])]
    for m in ('h2h', 'spreads', 'totals'):
        x = [r for r in L if r['market'] == m]; print('  lines', m, len(x)); pairs(x, 'won', 'm60', m)
dec = lambda a: 1 + (a/100 if a > 0 else 100/-a)
def show(tag, x):
    if not x: return
    res = [(r['won'] - r['price'], r['game']) for r in x]
    roi = [(r['won']*dec(r['american']) - 1, r['game']) for r in x]
    own = [(sum(1 for _ in ()) , 0)]
    def clv(r):
        used = {'kalshi': ('kalshi',), 'pinnacle': ('pinnacle',), 'novig': ('novig',)}.get(r['rule'], ())
        c = [r['close'][s] for s in SH if s not in used and r['close'][s] is not None]
        return sum(c)/len(c) - r['price'] if c else None
    c = [(clv(r), r['game']) for r in x if clv(r) is not None]
    print(f'  {tag}: result-price', f(st(res)), '| ROI', f(st(roi)), '| close', f(st(c)))
for sp in ('nba', 'nfl', 'both'):
    for book in ('fanatics', 'draftkings'):
        B = [r for r in plays if r['book'] == book and sp in ('both', r['sport'])]
        print('== B', sp, book)
        for rule in ('kalshi', 'pinnacle', 'novig', 'average', 'agree'):
            x = [r for r in B if r['rule'] == rule]; show(rule, x)
            show('   ' + rule + ', price 10%+', [r for r in x if r['price'] >= .10])
        K = [r for r in B if r['rule'] == 'kalshi']
        for s in ('pinnacle', 'novig'):
            g = lambda r: None if r['fair'][s] is None else r['fair'][s] - r['price']
            show(f'kalshi play, {s} agrees (1+)', [r for r in K if g(r) is not None and g(r) >= .01])
            show(f'kalshi play, {s} in between', [r for r in K if g(r) is not None and 0 <= g(r) < .01])
            show(f'kalshi play, {s} disagrees', [r for r in K if g(r) is not None and g(r) < 0])
            show(f'kalshi play, no {s} line', [r for r in K if g(r) is None])
