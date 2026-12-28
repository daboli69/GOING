"""Check added after the first read of part C: is a Pinnacle gap real, or its margin on alternate lines?
python3 -I game-lines-check.py EXTRACT_OUT GAME_LINES_OUT"""
import json, glob, math, sys, collections
L = [r for f in glob.glob(sys.argv[1]+'/lines-*.json') for r in json.load(open(f)) if r['market'] != 'h2h']
F = [json.load(open(f)) for f in glob.glob(sys.argv[2]+'/gl-*.json')]
M = [m for f in F for m in f['moves']]; P = [p for f in F for p in f['plays']]
def st(v):
    n = len(v)
    if n < 2: return f'n {n}'
    m = sum(x for x, _ in v)/n; g = collections.defaultdict(float)
    for x, k in v: g[k] += x - m
    se = math.sqrt(sum(x*x for x in g.values())*len(g)/max(1, len(g)-1))/n
    return f'{100*m:+.1f} (se {100*se:.1f}, n {n}, g {len(g)})'
B = ((0, .2), (.2, .3), (.3, .4), (.4, .47), (.47, .53), (.53, .6), (.6, .7), (.7, .8), (.8, 1))
for s in ('pinnacle', 'novig', 'fanatics'):
    print(s, 'against Kalshi, by Kalshi chance, 60 minutes before')
    for lo, hi in B:
        x = [r for r in L if r['m60'].get(s) is not None and r['m60'].get('kalshi') is not None and lo <= r['m60']['kalshi'] < hi]
        if len(x) > 20: print(f'  {lo}-{hi}: source minus Kalshi', st([(r['m60'][s]-r['m60']['kalshi'], r['game']) for r in x]), '| over 5 apart', sum(abs(r['m60'][s]-r['m60']['kalshi']) > .05 for r in x), '| result minus source', st([(r['won']-r['m60'][s], r['game']) for r in x]), '| result minus Kalshi', st([(r['won']-r['m60']['kalshi'], r['game']) for r in x]))
for tag, y in (('main-ish, Pinnacle 45-55%', [m for m in M if .45 <= m['a'][0] <= .55]), ('other lines', [m for m in M if not .45 <= m['a'][0] <= .55])):
    print(tag, 'lines', len(y), 'mean gap', round(100*sum(abs(m['a'][0]-m['a'][1]) for m in y)/len(y), 2))
    for t in (.01, .02):
        x = [m for m in y if abs(m['a'][0]-m['a'][1]) >= t]; s = lambda m: 1 if m['a'][0] > m['a'][1] else -1
        print('  gap', t, 'Fanatics toward Pinnacle', st([(s(m)*(m['c'][1]-m['a'][1]), m['game']) for m in x]), '| Pinnacle toward Fanatics', st([(-s(m)*(m['c'][0]-m['a'][0]), m['game']) for m in x]))
big = collections.Counter((m['game'], m['market']) for m in M if abs(m['a'][0]-m['a'][1]) >= .05)
print('5+ point gaps', sum(big.values()), 'in', len(big), 'game-markets', big.most_common(5))
for b in ('fanatics', 'draftkings'):
    for m in (.0001, .01):
        x = [p for p in P if p['book'] == b and p['rule'] == 'pinnacle' and p['min'] == m]
        print(b, 'Pinnacle play', m, 'near even', st([(p['won']-p['price'], p['game']) for p in x if .45 <= p['price'] <= .6]), '| other', st([(p['won']-p['price'], p['game']) for p in x if not .45 <= p['price'] <= .6]))
