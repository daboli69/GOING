"""The strict version of the rules: every price used was seen in the last 3 minutes and was still there a minute later.
Usage: final.py OUT_DIR ARCHIVE explore|locked"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from analyze import *
AGE = 180
def seen(q, b): return b in q and q[b][2] <= AGE
def there(q, b): return seen(q, b) and q[b][3] == q[b][1]
def line_bets(G, m, books, x, stay=True):
    """One bet per game and market: the biggest gap to the Kalshi midpoint at any of `books`."""
    bets = {}
    for d in G:
        T = {(g['mk'], g['name'], g['pt']): g for g in d['games'] if g['m'] == m}
        for (mk, name, pt), g in T.items():
            other = {'Over': 'Under', 'Under': 'Over', g['home']: g['away'], g['away']: g['home']}.get(name)
            o = T.get((mk, other, pt if mk == 'totals' else None if pt is None else -pt))
            if not o or not seen(g['q'], 'kalshi') or not seen(o['q'], 'kalshi'): continue
            a, c = g['q']['kalshi'][0], o['q']['kalshi'][0]
            if not -.01 <= a + c - 1 <= .06: continue
            mid = (a + 1 - c) / 2
            for b in books:
                if not (there if stay else seen)(g['q'], b): continue
                q = g['q'][b]
                if mid - q[0] < x or not .05 <= mid <= .95: continue
                diff = (g['fh'] - g['fa']) * (1 if name == g['home'] else -1); tot = g['fh'] + g['fa']; edge = tot - pt if name == 'Over' else pt - tot if name == 'Under' else diff + (pt or 0)
                if edge == 0: continue
                k = (g['g'], mk)
                if k not in bets or mid - q[0] > bets[k][0]: bets[k] = (mid - q[0], (g['g'], int(edge > 0), q[0], q[1]))
    return [v[1] for v in bets.values()]
def prop_bets(R, G, m, book, x, stay=True):
    fresh = lambda r: seen(r['q'], 'kalshi') and (there if stay else seen)(r['q'], book)
    return one_per([r for r in R if r['m'] == m and r['mid'] is not None and r['need'] > 0 and .05 <= r['mid'] <= .95 and fresh(r) and r['mid'] - r['q'][book][0] >= x], book, lambda r, q: r['mid'] - q[0])
def owner(R, book):
    ok = lambda r: r['m'] == 'half' and r['side'] == 'Over' and r['pre'] and abs(r['line'] - r['pre']) <= 1 and r['usual'] and r['have'] <= .5 * r['pre'] and r['sec'] >= .85 * r['usual'] * 30 and r['pf'] <= 3 and abs(r['lead']) <= 10 and seen(r['q'], book)
    return one_per([r for r in R if ok(r)], book, lambda r, q: -abs(r['line'] - r['pre']))
def first(parts):
    """One bet per game and name over several moments: the earliest."""
    out = {}
    for bets in parts:
        for k, b in bets.items(): out.setdefault(k, b)
    return list(out.values())
def rules(G, R):
    """The three final rules in PREREG.md."""
    def props_at(m):
        out = {}
        for r in R:
            k = (r['g'], r['n'], r['stat'], r['side'])
            out.setdefault(k, []).append(r)
        return {k: b[0] for k, v in out.items() if (b := prop_bets(v, G, m, 'fanatics', .04))}
    def lines_at(m):
        return {(d['games'][0]['g'], mk): b[0] for d in G if d['games'] for mk in ('h2h', 'spreads', 'totals')
                if (b := line_bets([dict(d, games=[g for g in d['games'] if g['mk'] == mk])], m, ['draftkings'], .03))}
    return [('R1 owner rule, Fanatics, halftime', owner(R, 'fanatics')),
            ('R2 Fanatics props 4+ better than Kalshi, first of the three moments', first([props_at(m) for m in SEC])),
            ('R3 DraftKings game lines 3+ better than Kalshi, third quarter', first([lines_at(m) for m in ('q3mid', 'q3end')]))]
if __name__ == '__main__':
    G, hist = load(*sys.argv[1:4]); R = [r for r in props(G, hist) if r['m'] != 'pre']; print(len(G), 'games')
    if sys.argv[3] == 'explore':
        for m in SEC:
            for books in (['fanatics'], ['draftkings'], ['fanatics', 'draftkings']):
                for x in (.02, .03, .05): print(f'lines {m:6} {"+".join(books):20} {x}', score(line_bets(G, m, books, x)), '| seen only', score(line_bets(G, m, books, x, False)))
            for b in ('fanatics', 'draftkings'):
                for x in (.02, .04): print(f'props {m:6} {b:20} {x}', score(prop_bets(R, G, m, b, x)), '| seen only', score(prop_bets(R, G, m, b, x, False)))
    for name, bets in rules(G, R): print(name, '\n   ', score(bets))
