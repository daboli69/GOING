"""Tables for part C from game-lines.mjs output. python3 -I game-lines.py OUT_DIR"""
import json, glob, math, sys, collections
F = [json.load(open(f)) for f in glob.glob(sys.argv[1] + '/gl-*.json')]
P = [p for f in F for p in f['plays']]; M = [m for f in F for m in f['moves']]
cov = collections.defaultdict(collections.Counter)
for f in F:
    for k, v in f['cover'].items(): cov[k].update(v)
for k in sorted(cov): print('cover', k, dict(cov[k]))
def st(v):
    n = len(v)
    if n < 2: return f'n {n}'
    m = sum(x for x, _ in v)/n; g = collections.defaultdict(float)
    for x, k in v: g[k] += x - m
    se = math.sqrt(sum(x*x for x in g.values())*len(g)/max(1, len(g)-1))/n
    return f'{100*m:+.1f} (se {100*se:.1f}, t {m/se if se else 0:+.1f}, n {n}, games {len(g)})'
dec = lambda a: 1 + (a/100 if a > 0 else 100/-a)
SH = ('pinnacle', 'kalshi', 'novig')
def show(tag, x):
    def c(names): return [(sum(v)/len(v) - r['price'], r['game']) for r in x for v in [[r['close'][s] for s in names(r) if r['close'][s] is not None]] if v]
    print(f'  {tag}: result-price', st([(r['won']-r['price'], r['game']) for r in x]), '| ROI', st([(r['won']*dec(r['american'])-1, r['game']) for r in x]),
          '| close, other sources', st(c(lambda r: [s for s in SH if s != r['rule']])), '| Pinnacle close', st(c(lambda r: ['pinnacle'])))
tips = sorted({r['tip'] for r in P}); mid = tips[len(tips)//2]
for b in ('fanatics', 'draftkings'):
    print('==', b)
    for rule in ('pinnacle', 'kalshi', 'novig', 'average'):
        for m in (.01, .02, .0001): show(f'{rule} gap {m}', [r for r in P if r['book'] == b and r['rule'] == rule and r['min'] == m])
    X = [r for r in P if r['book'] == b and r['rule'] == 'pinnacle' and r['min'] == .01]
    for k, vs in (('market', ('h2h', 'spreads', 'totals')), ('sport', ('nba', 'nfl'))):
        for v in vs: show(f'pinnacle 0.01 {v}', [r for r in X if r[k] == v])
    show('pinnacle 0.01 first half', [r for r in X if r['tip'] < mid]); show('pinnacle 0.01 second half', [r for r in X if r['tip'] >= mid])
    show('pinnacle 0.01 near even (45-60%)', [r for r in X if .45 <= r['price'] <= .60])
x = [m for m in M if abs(m['a'][0]-m['a'][1]) >= .02]
for name, y in [('all', x)] + [(k, [m for m in x if m['market'] == k]) for k in ('h2h', 'spreads', 'totals')]:
    s = lambda m: 1 if m['a'][0] > m['a'][1] else -1
    if y: print('moves', name, 'of', len(M), 'gap %.1f' % (100*sum(abs(m['a'][0]-m['a'][1]) for m in y)/len(y)), '| Fanatics toward Pinnacle', st([(s(m)*(m['c'][1]-m['a'][1]), m['game']) for m in y]), '| Pinnacle toward Fanatics', st([(-s(m)*(m['c'][0]-m['a'][0]), m['game']) for m in y]))
X = [m for f in F for m in f['main']]
clip = lambda p: min(.995, max(.005, p)); ll = lambda p, y: -math.log(clip(p) if y else 1 - clip(p))
for k in ('h2h', 'spreads', 'totals', 'all'):
    for a, b in (('pinnacle', 'kalshi'), ('pinnacle', 'novig'), ('pinnacle', 'fanatics'), ('pinnacle', 'draftkings')):
        y = [r for r in X if k in ('all', r['market']) and r[a] is not None and r[b] is not None]
        print('main line', k, a, 'vs', b, 'log loss x1000 / 10', st([((ll(r[a], r['won'])-ll(r[b], r['won'])), r['game']) for r in y]))
