"""Test A (opened once): season 2026 player-games. Priors and NB sizes from 2023-2024; settings from frozen.json."""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_logpmf, fit_size, STATS
d = prep(pd.read_pickle(sys.argv[1])); d = d[d.season <= 2026].reset_index(drop=True)
h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frozen.json')))
pri = priors(d[d.season <= 2024]); P = project(d, pri, h)
m = d.played & (P.n_season >= 5); fit, test = m & (d.season <= 2024), m & (d.season == 2026)
rng = np.random.default_rng(20261214)
dates = d.loc[test, 'date'].values; ud, inv = np.unique(dates, return_inverse=True)
out = {'n_player_games': int(test.sum()), 'n_dates': len(ud), 'stats': {}}
for s in STATS:
    y = d.loc[test, s].values; ll = {}
    for mdl in ('c1', 'b0', 'b1'):
        size = fit_size(d.loc[fit, s].values, P.loc[fit, f'{mdl}_{s}'].values)
        ll[mdl] = -nb_logpmf(y, P.loc[test, f'{mdl}_{s}'].values, size)
    best = 'b0' if ll['b0'].mean() <= ll['b1'].mean() else 'b1'
    diff = ll['c1'] - ll[best]
    sums = np.bincount(inv, diff); cnt = np.bincount(inv)
    boots = [sums[i].sum()/cnt[i].sum() for i in (rng.integers(0, len(ud), len(ud)) for _ in range(2000))]
    lo, hi = np.percentile(boots, [2.5, 97.5])
    p = float((np.array(boots) >= 0).mean())
    out['stats'][s] = {'nll': {k: round(float(v.mean()), 4) for k, v in ll.items()}, 'best_baseline': best,
        'diff_c1_minus_best': round(float(diff.mean()), 4), 'ci95': [round(lo, 4), round(hi, 4)], 'p_one_sided': p,
        'mae': {k: round(float(np.abs(y - P.loc[test, f'{k}_{s}'].values).mean()), 3) for k in ('c1', 'b0', 'b1')},
        'pass': bool(diff.mean() <= -0.01 and hi < 0)}
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[2], 'w'), indent=1)
