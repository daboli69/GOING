"""Validation-season (2025) checks: shrinkage edge, distribution family, baselines. No test-period outcomes."""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_logpmf, fit_size, STATS
from scipy.stats import poisson, norm
d = prep(pd.read_pickle(sys.argv[1])); d = d[d.season <= 2025].reset_index(drop=True)
pri = priors(d[d.season <= 2024]); h = json.load(open(sys.argv[2]))['chosen']
def nll(P, s, col, fam, fit, val):
    y_f, m_f = d.loc[fit, s].values, P.loc[fit, col].values
    y, mu = d.loc[val, s].values, P.loc[val, col].values
    if fam == 'nb': return -nb_logpmf(y, mu, fit_size(y_f, m_f)).mean()
    if fam == 'poisson': return -poisson.logpmf(y, np.maximum(mu, 1e-6)).mean()
    sd = np.std(y_f - m_f)                     # normal with continuity: P(y-.5 < X < y+.5)
    return -np.log(np.maximum(norm.cdf(y+.5, mu, sd) - norm.cdf(y-.5, mu, sd), 1e-12)).mean()
for k in [20, 35, 60]:
    for dec in [.97, .985]:
        hh = {**h, 'k': k, 'decay': dec}; P = project(d, pri, hh)
        m = d.played & (P.n_season >= 5); fit, val = m & (d.season <= 2024), m & (d.season == 2025)
        print('k', k, 'decay', dec, round(sum(nll(P, s, f'c1_{s}', 'nb', fit, val) for s in STATS), 4), flush=True)
P = project(d, pri, h); m = d.played & (P.n_season >= 5); fit, val = m & (d.season <= 2024), m & (d.season == 2025)
print('n val', int(val.sum()))
for s in STATS:
    row = {fam: round(nll(P, s, f'c1_{s}', fam, fit, val), 4) for fam in ('nb', 'poisson', 'normal')}
    row.update({f'{b}_nb': round(nll(P, s, f'{b}_{s}', 'nb', fit, val), 4) for b in ('b0', 'b1')})
    row.update({f'mae_{b}': round(float(np.abs(d.loc[val, s] - P.loc[val, f'{b}_{s}']).mean()), 3) for b in ('c1', 'b0', 'b1')})
    print(s, row)
