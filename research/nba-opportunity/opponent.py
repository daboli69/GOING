"""Test D: opponent adjustment on top of C1-D. Usage: python3 -I opponent.py PG.pkl PARAMS.json OUT.json [--test]"""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_logpmf, STATS
d = prep(pd.read_pickle(sys.argv[1])); d = d[d.season <= 2026].reset_index(drop=True)
h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frozen.json')))
d = d.join(project(d, priors(d[d.season <= 2024]), h))
cfit = json.load(open(sys.argv[2]))['nbSizeByMean']
size = lambda s, mu: np.exp(cfit[s]['c0'] + cfit[s]['c1']*np.log(np.maximum(mu, .05)))
use = d[d.played & (d.n_season >= 5)].copy()
def factors(df, s, base, tau):
    """Opponent factor from earlier dates in the same season (cumulative sums shifted past the current date)."""
    g = df.groupby(['season', 'opp', 'g', 'date'])[[s, base]].sum().groupby(level=[0, 1, 2]).cumsum()
    g = g.groupby(level=[0, 1, 2]).shift(1).fillna(0)           # only dates before this one
    f = (g[s] + tau) / (g[base] + tau)
    return df.join(f.rename('f'), on=['season', 'opp', 'g', 'date'])['f'].values
def nll(df, s, mu): return -nb_logpmf(df[s].values, mu, size(s, mu))
grid = {'pts': [100, 300, 1000, 3000], 'reb': [30, 100, 300, 1000], 'ast': [30, 100, 300, 1000], 'tpm': [10, 30, 100, 300]}
out = {'tau': {}, 'validation': {}}
for s in STATS:
    v = use[use.season == 2025]; base = nll(v, s, v[f'c1_{s}'].values).mean(); best = None
    for tau in grid[s]:
        adj = nll(v, s, v[f'c1_{s}'].values * factors(v, s, f'c1_{s}', tau)).mean()
        out['validation'][f'{s}_{tau}'] = round(float(adj - base), 5)
        if best is None or adj < best[0]: best = (adj, tau)
    out['tau'][s] = best[1]
if '--test' in sys.argv:
    t = use[use.season == 2026]; rng = np.random.default_rng(20261214); out['test_d'] = {}
    ud, inv = np.unique(t.date.values, return_inverse=True)
    for s in STATS:
        base = nll(t, s, t[f'c1_{s}'].values); res = {}
        for name, b in (('adjusted', f'c1_{s}'), ('raw', f'b0_{s}')):
            mu = t[f'c1_{s}'].values * factors(t, s, b, out['tau'][s]); diff = nll(t, s, mu) - base
            sm, cn = np.bincount(inv, diff), np.bincount(inv)
            bs = [sm[i].sum()/cn[i].sum() for i in (rng.integers(0, len(ud), len(ud)) for _ in range(2000))]
            lo, hi = np.percentile(bs, [2.5, 97.5])
            res[name] = {'diff': round(float(diff.mean()), 5), 'ci95': [round(lo, 5), round(hi, 5)], 'pass': bool(diff.mean() <= -.002 and hi < 0)}
        out['test_d'][s] = res
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[3], 'w'), indent=1)
