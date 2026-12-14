"""Exploratory (not pre-registered): does recent shooting luck predict the next game beyond C1?
luck_k = mean over a player's last k games of (actual points - points expected from that game's actual attempts at
the pregame shrunk make rates). If C1's shrinkage is right, next-game residual (actual - C1 mean) should not depend
on luck_k. Reported for the validation season 2025 and test season 2026."""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project
d = prep(pd.read_pickle(sys.argv[1])); d = d[d.season <= 2026].reset_index(drop=True)
h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frozen.json')))
P = project(d, priors(d[d.season <= 2024]), h); d = d.join(P)
d['luck'] = d.pts - d.xpts_opps; d['opp_dev'] = d['min'] - d.m_proj
d = d.sort_values(['pid', 'date'])
pl = d[d.played & d.c1_pts.notna()].copy()
g = pl.groupby(['pid', 'season'])
for k in (3, 5, 10):
    pl[f'luck{k}'] = g.luck.transform(lambda x: x.shift(1).rolling(k, min_periods=k).mean())
    pl[f'mdev{k}'] = g.opp_dev.transform(lambda x: x.shift(1).rolling(k, min_periods=k).mean())
pl['resid'] = pl.pts - pl.c1_pts
res = {}
for sea in (2025, 2026):
    t = pl[(pl.season == sea) & (pl.n_season >= 10)]
    for k in (3, 5, 10):
        x = t[[f'luck{k}', f'mdev{k}']].dropna(); y = t.loc[x.index, 'resid']
        X = np.c_[np.ones(len(x)), x.values]; b, *_ = np.linalg.lstsq(X, y.values, rcond=None)
        e = y.values - X @ b; cov = np.linalg.inv(X.T @ X) * e.var()
        res[f'{sea}_k{k}'] = {'n': int(len(x)), 'slope_luck': round(float(b[1]), 3), 'se_luck': round(float(np.sqrt(cov[1, 1])), 3),
                              'slope_minutes_dev': round(float(b[2]), 3), 'se_minutes_dev': round(float(np.sqrt(cov[2, 2])), 3)}
print(json.dumps(res, indent=1)); json.dump(res, open(sys.argv[2], 'w'), indent=1)
