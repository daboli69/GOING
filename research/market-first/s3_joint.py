"""S3 joint pricing, model side (PREREG.md). For pairs of Kalshi strikes in the same game (nearest 0.5 at tip - 60 min),
score the chance both settle Yes: independence (product of the two mids) against GOING's same-game Gaussian copula
(site/fair-ladder.mjs nbaCorrelations). Out of sample only for games from 2026-12-09 (the table was fitted earlier).
Usage: python3 -I s3_joint.py STORE OUT.json"""
import sys, os, json, itertools
import numpy as np
from scipy.stats import norm, multivariate_normal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from store import events, load_event
STORE, OUT = sys.argv[1], sys.argv[2]
OOS = '2026-12-09'
CORR = {'same player': {'Points+Threes': .705, 'Points+Rebounds': .239, 'Assists+Rebounds': .191, 'Assists+Points': .089,
                        'Rebounds+Threes': .088, 'Assists+Threes': .058},
        'teammates': {'Points+Points': -.079, 'Points+Threes': -.056, 'Assists+Assists': -.054, 'Assists+Threes': .044,
                      'Assists+Points': .042, 'Threes+Threes': -.029, 'Assists+Rebounds': -.022, 'Points+Rebounds': -.021,
                      'Rebounds+Rebounds': -.021, 'Rebounds+Threes': -.017}}
legs = {}                              # (date, game) -> list of legs
for p in events(STORE):
    e = load_event(p); game = e['event'].split('-', 1)[1]; td = e['tip'] - 3600
    by = {}
    for m in e['markets']:
        q = m.usable(td)
        if q and m.result in ('yes', 'no'): by.setdefault(m.player, []).append((abs((q[0] + q[1]) / 2 - .5), (q[0] + q[1]) / 2, m))
    for player, xs in by.items():
        _, mid, m = min(xs, key=lambda z: z[0])
        if .2 <= mid <= .8: legs.setdefault((e['date'], game), []).append({'player': player, 'team': m.team, 'stat': e['stat'], 'p': mid, 'y': m.result == 'yes'})
def both(p1, p2, r):
    t1, t2 = norm.ppf(1 - p1), norm.ppf(1 - p2)
    return float(1 - norm.cdf(t1) - norm.cdf(t2) + multivariate_normal.cdf([t1, t2], cov=[[1, r], [r, 1]]))
rows = []
for (date, game), ls in legs.items():
    for a, b in itertools.combinations(ls, 2):
        rel = 'same player' if a['player'] == b['player'] else 'teammates' if a['team'] == b['team'] else None
        if not rel: continue
        pair = '+'.join(sorted((a['stat'], b['stat']))); r = CORR[rel].get(pair)
        if r is None: continue
        ind = a['p'] * b['p']; cop = both(a['p'], b['p'], r); y = int(a['y'] and b['y'])
        rows.append({'date': date, 'relation': rel, 'pair': pair, 'rho': r, 'ind': ind, 'cop': cop, 'y': y, 'oos': date >= OOS})
ll = lambda y, p: -(y * np.log(np.clip(p, 1e-6, 1)) + (1 - y) * np.log(np.clip(1 - p, 1e-6, 1)))
rng = np.random.default_rng(20261215)
def summary(sel):
    if not sel: return None
    y = np.array([r['y'] for r in sel]); d = ll(y, np.array([r['cop'] for r in sel])) - ll(y, np.array([r['ind'] for r in sel]))
    dates = sorted({r['date'] for r in sel}); di = np.array([dates.index(r['date']) for r in sel])
    sm, cn = np.bincount(di, d, len(dates)), np.bincount(di, minlength=len(dates))
    bs = [sm[ix].sum() / max(cn[ix].sum(), 1) for ix in (rng.integers(0, len(dates), len(dates)) for _ in range(2000))]
    return {'pairs': len(sel), 'dates': len(dates), 'both_hit_rate': round(float(y.mean()), 4),
            'mean_independent': round(float(np.mean([r['ind'] for r in sel])), 4), 'mean_copula': round(float(np.mean([r['cop'] for r in sel])), 4),
            'copula_minus_independent_logloss': round(float(d.mean()), 5), 'interval': [round(float(x), 5) for x in np.percentile(bs, [2.5, 97.5])]}
out = {'out_of_sample_from': OOS}
for rel in ('same player', 'teammates'):
    out[rel] = {'out_of_sample': summary([r for r in rows if r['relation'] == rel and r['oos']]),
                'fitting_period_descriptive': summary([r for r in rows if r['relation'] == rel and not r['oos']])}
out['market_comparison'] = 'not decidable: no permitted source of same-game combo prices (PREREG.md S3)'
json.dump(out, open(OUT, 'w'), indent=1); print(json.dumps(out, indent=1))
