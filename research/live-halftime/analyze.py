"""Tests from PREREG.md. Usage: analyze.py OUT_DIR ARCHIVE explore|locked"""
import collections, datetime, glob, gzip, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from extract import norm
CUT = '2026-12-17'
day = lambda t: (datetime.datetime.fromisoformat(t.replace('Z', '+00:00')) - datetime.timedelta(hours=5)).strftime('%Y-%m-%d')
pay = lambda a: a / 100 if a > 0 else 100 / -a
def load(out, archive, part):
    A = json.load(open(archive)); hist = collections.defaultdict(list)
    for i, rows in A['pg'].items():
        for r in rows:
            if r[5] > 0: hist[norm(A['players'][i][0])].append((r[1], r[5]))
    G = []
    for f in sorted(glob.glob(out + '/*.json.gz')):
        d = json.load(gzip.open(f))
        if not d['rows'] or (day(d['rows'][0]['tip']) < CUT) != (part == 'explore'): continue
        G.append(d)
    return G, hist
def usual(hist, n, before):
    m = [x for dt, x in sorted(hist.get(n, [])) if dt < before][-15:]
    return sum(m) / len(m) if len(m) >= 5 else None
def kalshi_mid(table, key):
    m, n, stat, side, line = key; o = table.get((m, n, stat, 'Over', line), {}).get('kalshi'); u = table.get((m, n, stat, 'Under', line), {}).get('kalshi')
    if not o or not u: return None
    if not -.01 <= o[0] + u[0] - 1 <= .06: return None
    mid = (o[0] + 1 - u[0]) / 2
    return mid if side == 'Over' else 1 - mid
def score(bets):
    """bets: (game, won, needed, american)"""
    if not bets: return 'no bets'
    g = collections.defaultdict(list)
    for b in bets: g[b[0]].append(b[1] - b[2])
    n = len(bets); mean = sum(b[1] - b[2] for b in bets) / n; v = sum((sum(x) - len(x) * mean) ** 2 for x in g.values()); k = len(g)
    se = math.sqrt(v * k / max(1, k - 1)) / n; profit = sum(pay(b[3]) if b[1] else -1 for b in bets) / n
    return f'{n:5d} bets {k:3d} games  won {100*sum(b[1] for b in bets)/n:5.1f}  needed {100*sum(b[2] for b in bets)/n:5.1f}  diff {100*mean:+5.1f}  t {mean/se if se else 0:+5.2f}  profit per $1 {profit:+.3f}'
def props(G, hist):
    for d in G:
        T = {(r['m'], r['n'], r['stat'], r['side'], r['line']): r['q'] for r in d['rows']}
        pre = {}
        for r in d['rows']:
            if r['m'] == 'pre' and r['side'] == 'Over':
                for b, q in r['q'].items():
                    if b != 'kalshi' and q[4] == 'main' and (b == 'fanatics' or (r['n'], r['stat']) not in pre): pre[r['n'], r['stat']] = r['line']
        for r in d['rows']:
            r['day'] = day(r['tip']); r['pre'] = pre.get((r['n'], r['stat'])); r['usual'] = usual(hist, r['n'], r['day'])
            r['won'] = int((r['final'] > r['line']) == (r['side'] == 'Over')); r['mid'] = kalshi_mid(T, (r['m'], r['n'], r['stat'], r['side'], r['line']))
            r['need'] = r['line'] - r['have']
            yield r
SEC = {'half': 1440, 'q3mid': 1800, 'q3end': 2160}
def one_per(rows, book, better):
    """One bet per player, stat and side: the best by `better`."""
    best = {}
    for r in rows:
        q = r['q'].get(book)
        if not q: continue
        k = (r['g'], r['n'], r['stat'], r['side']); s = better(r, q)
        if k not in best or s > best[k][0]: best[k] = (s, (r['g'], r['won'], q[0], q[1]))
    return [x[1] for x in best.values()]
def main():
    G, hist = load(*sys.argv[1:4]); R = [r for r in props(G, hist) if r['m'] != 'pre']; print(len(G), 'games', len(R), 'rows')
    live = lambda r, lo=.05, hi=.95: any(lo <= q[0] <= hi for q in r['q'].values()) and r['need'] > 0
    print('\nHow each source did overall (all live prices from 10 to 90 per 100, both sides)')
    for m in SEC:
        for b in ('fanatics', 'draftkings', 'kalshi'):
            for side in ('Over', 'Under'): print(f'{m:6} {b:10} {side:5}', score([(r['g'], r['won'], r['q'][b][0], r['q'][b][1]) for r in R if r['m'] == m and r['side'] == side and b in r['q'] and .1 <= r['q'][b][0] <= .9 and r['need'] > 0]))
    print('\nH1 behind the pregame line at halftime, normal minutes, 3 fouls or fewer, within 10 points: bet the Over at the pregame line')
    def h1(r, m='half'): return r['m'] == m and r['side'] == 'Over' and r['pre'] and abs(r['line'] - r['pre']) <= 1 and r['usual'] and r['have'] <= .5 * r['pre'] and r['sec'] >= .85 * r['usual'] * 60 * SEC[m] / 2880 and r['pf'] <= 3 and abs(r['lead']) <= 10
    for b in ('fanatics', 'draftkings', 'kalshi'):
        pick = lambda f: one_per([r for r in R if f(r)], b, lambda r, q: -abs(r['line'] - r['pre']))
        print(f'{b:10} all  ', score(pick(h1)))
        for s in ('pts', 'reb', 'ast', 'thr'): print(f'{b:10} {s}  ', score(pick(lambda r: h1(r) and r['stat'] == s)))
        print(f'{b:10} ahead instead', score(pick(lambda r: r['m'] == 'half' and r['side'] == 'Over' and r['pre'] and abs(r['line'] - r['pre']) <= 1 and r['have'] > .5 * r['pre'] and r['need'] > 0 and r['usual'] and r['sec'] >= .85 * r['usual'] * 30 and r['pf'] <= 3 and abs(r['lead']) <= 10)))
    print('\nH2 live Book Lag: book better than the Kalshi midpoint by at least X')
    for m in SEC:
        for b in ('fanatics', 'draftkings'):
            for x in (0.02, .04, .06):
                f = [r for r in R if r['m'] == m and r['mid'] is not None and b in r['q'] and r['need'] > 0 and r['mid'] - r['q'][b][0] >= x and .05 <= r['mid'] <= .95]
                print(f'{m:6} {b:10} {x:.2f}', score(one_per(f, b, lambda r, q: r['mid'] - q[0])), '| still there', score(one_per([r for r in f if r['q'][b][3] == r['q'][b][1]], b, lambda r, q: r['mid'] - q[0])))
    print('\nH4 game lines better than the Kalshi midpoint by at least X')
    for m in SEC:
        for b in ('fanatics', 'draftkings'):
            for x in (.02, .03, .05):
                bets = {}
                for d in G:
                    T = {(g['mk'], g['name'], g['pt']): g for g in d['games'] if g['m'] == m}
                    for (mk, name, pt), g in T.items():
                        if b not in g['q'] or 'kalshi' not in g['q']: continue
                        other = {'Over': 'Under', 'Under': 'Over', g['home']: g['away'], g['away']: g['home']}.get(name); o = T.get((mk, other, pt if mk == 'totals' else None if pt is None else -pt))
                        if not o or 'kalshi' not in o['q']: continue
                        a, c = g['q']['kalshi'][0], o['q']['kalshi'][0]
                        if not -.01 <= a + c - 1 <= .06: continue
                        mid = (a + 1 - c) / 2; q = g['q'][b]
                        if mid - q[0] < x or not .05 <= mid <= .95: continue
                        diff = (g['fh'] - g['fa']) * (1 if name == g['home'] else -1); tot = g['fh'] + g['fa']
                        res = (tot > pt if name == 'Over' else tot < pt) if mk == 'totals' else diff + (pt or 0) > 0
                        k = (g['g'], mk); 
                        if k not in bets or mid - q[0] > bets[k][0]: bets[k] = (mid - q[0], (g['g'], int(res), q[0], q[1]))
                print(f'{m:6} {b:10} {x:.2f}', score([v[1] for v in bets.values()]))
if __name__ == '__main__': main()
