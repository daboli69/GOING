"""Fit priors on 2023-2024, tune C1 hyperparameters on 2025 by NB negative log-likelihood. No 2026/2027 outcomes."""
import sys, json, itertools, numpy as np, pandas as pd
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_logpmf, fit_size, STATS
d = prep(pd.read_pickle(sys.argv[1]))
d = d[d.season <= 2025].reset_index(drop=True)
pri = priors(d[d.season <= 2024])
base = dict(decay=.95, decay_min=.85, k=150, a2=150, a3=200, aft=60, carry=.6)
grid = {'decay':[.9,.95,.97],'decay_min':[.75,.85,.92],'k':[60,150,300],'carry':[.4,.6,.8]}
def score(h):
    P = project(d, pri, h)
    m = (d.played) & (P.n_season >= 5)
    fit, val = m & (d.season <= 2024), m & (d.season == 2025)
    res = {}
    for s in STATS:
        size = fit_size(d.loc[fit, s].values, P.loc[fit, f'c1_{s}'].values)
        res[s] = -nb_logpmf(d.loc[val, s].values, P.loc[val, f'c1_{s}'].values, size).mean()
    return res
results = []
for key, vals in grid.items():            # coordinate search: one parameter at a time around the base
    best = None
    for v in vals:
        h = {**base, key: v}; r = score(h); tot = sum(r.values())
        results.append({'h': h, 'nll': r, 'total': tot}); print(key, v, round(tot, 4), flush=True)
        if best is None or tot < best[0]: best = (tot, v)
    base[key] = best[1]
print('chosen', base)
json.dump({'chosen': base, 'runs': results}, open(sys.argv[2], 'w'), indent=1)
