"""Secondary check (PREREG.md): does the change from the added features say anything the no-vig price does not?
Usage: python3 -I price.py OUT.json.pkl LEGS_DIR. Main two-sided pregame lines, one book per line (tightest), weeks resampled."""
import sys, glob, json, numpy as np, pandas as pd
from scipy.optimize import minimize
E, MU, C = pd.read_pickle(sys.argv[1]); from scipy.stats import nbinom
L = pd.concat([pd.DataFrame(json.load(open(f))) for f in sorted(glob.glob(sys.argv[2] + '/*.json'))], ignore_index=True)
L = L[L.stat.isin(['Receptions', 'Receiving']) & L.result.isin(['won', 'lost']) & (L.alternate.fillna(False) != True) & (L.capturedAt < L.tip)]
print('graded main legs', len(L), L.provider.value_counts().to_dict())
k = ['game', 'player', 'stat', 'line', 'provider']; o = L[L.side == 'Over'].drop_duplicates(k).set_index(k); u = L[L.side == 'Under'].drop_duplicates(k).set_index(k)
j = o[['date', 'price', 'result']].join(u[['price']], rsuffix='_u', how='inner').reset_index()
imp = lambda a: np.where(a < 0, -a / (100 - a), 100 / (a + 100)); a, b = imp(j.price.astype(float)), imp(j.price_u.astype(float))
j['hold'] = a + b - 1; j['p'] = a / (a + b); j['y'] = (j.result == 'won') * 1.; j = j.sort_values('hold').drop_duplicates(['game', 'player', 'stat'])
row = pd.Series(np.arange(len(E)), index=pd.MultiIndex.from_frame(E[['game_id', 'player_id']])); j['r'] = [row.get((g, p), -1) for g, p in zip(j.game, j.player)]; j = j[j.r >= 0]
def over(s, m, r, line): mu = MU[s, m][r]; c = C[s, m]; n = np.exp(c[0] + c[1] * np.log(mu)); return np.clip(nbinom.sf(np.floor(line), n, n / (n + mu)), .01, .99)
lo = lambda p: np.log(p / (1 - p))
for m in ('M0', 'M1', 'M2'): j[m] = np.where(j.stat == 'Receptions', over('rec', m, j.r, j.line.astype(float)), over('yd', m, j.r, j.line.astype(float)))
ll = lambda p: -(j.y * np.log(p) + (1 - j.y) * np.log(1 - p)).mean()
print('lines', len(j), 'slates', j.date.nunique(), 'loss', {m: round(ll(j[m]), 4) for m in ('p', 'M0', 'M1', 'M2')})
def coef(x, q): 
    X = np.column_stack([np.ones(len(x)), x]); off = lo(q.p.values); f = lambda b: np.logaddexp(0, X @ b + off).sum() - (q.y.values * (X @ b + off)).sum(); return minimize(f, [0, 0]).x[1]
rng = np.random.default_rng(1)
for name, x in (('M2 over M1', lo(j.M2) - lo(j.M1)), ('M1 over M0', lo(j.M1) - lo(j.M0)), ('M1 over the price', lo(j.M1) - lo(j.p))):
    j['x'] = x.values; days = [g for _, g in j.groupby('date')]; bs = [coef(q.x.values, q) for q in (pd.concat([days[i] for i in rng.integers(0, len(days), len(days))]) for _ in range(300))]
    print(name, 'weight beside the price', round(coef(j.x.values, j), 3), '95%', np.percentile(bs, [2.5, 97.5]).round(3), 'spread of the change', round(float(j.x.std()), 3))
