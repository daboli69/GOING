"""Edge v3 step 3 (PREREG.md): predict closing value of a book-lag flag (T1, T2) from information at the flag.
Fit on Dec 10-15, look once at Dec 16-18. Usage: python3 -I model.py FLAGS.pkl OUT.json"""
import sys, json, math, collections
import numpy as np, pandas as pd
from sklearn.linear_model import LinearRegression
F = pd.read_pickle(sys.argv[1]); out = sys.argv[2]
F = F[F.takeable].copy()
F['fanatics'] = (F.provider == 'Fanatics').astype(int); F['move30'] = F.move30.fillna(0)
for s in ('Points', 'Rebounds', 'Assists'): F['s_' + s] = (F.stat == s).astype(int)
X = ['gap', 'hours', 'move30', 'fanatics', 's_Points', 's_Rebounds', 's_Assists']
fit, hold = F[F.date <= '2026-12-15'], F[F.date >= '2026-12-16']
m = LinearRegression().fit(fit[X], fit.clv)
hold = hold.assign(pred=m.predict(hold[X]))
def ct(df, col='clv'):
    g = df.groupby('game')[col].agg(['sum', 'count']); G, N = len(g), int(g['count'].sum())
    if G < 2: return dict(n=N, games=G, mean=None, t=None)
    r = df[col].mean(); v = G / (G - 1) * ((g['sum'] - r * g['count']) ** 2).sum() / N ** 2
    return dict(n=N, games=G, mean=float(r), t=float(r / math.sqrt(v)) if v > 0 else None)
chosen = hold[hold.pred > 0]
res = dict(weights=dict(zip(['intercept'] + X, [float(m.intercept_), *map(float, m.coef_)])), fit=ct(fit), holdout_all_flags=ct(hold),
           holdout_model_chosen=ct(chosen), holdout_outcome_minus_price=ct(hold.dropna(subset=['res']), 'res'))
res['pass'] = bool((res['holdout_model_chosen']['t'] or 0) >= 3 and (res['holdout_model_chosen']['mean'] or 0) > 0)
json.dump(res, open(out, 'w'), indent=1); print(json.dumps(res, indent=1))
