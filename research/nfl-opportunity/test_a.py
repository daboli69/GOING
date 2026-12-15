"""Test A (PREREG.md, opened once): 2025 season NLL, C1-NFL minus the better baseline, by stat; BH at 10%.
Usage: python3 -I test_a.py PG.pkl tune_results.json OUT.json"""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import STATS, ELIG, decayed, priors, means, fit_nb, fit_norm, logpmf
d = pd.read_pickle(sys.argv[1]); d = d[d.season <= 2025].reset_index(drop=True)
T = json.load(open(sys.argv[2])); h = T['chosen']; fam = {s: T['family'][s]['chosen'] for s in STATS}
pri = priors(d[(d.season >= 2019) & (d.season <= 2023)])
P = means(d, pri, decayed(d, h['decay'], h['carry']), h)
rng = np.random.default_rng(20261215); out = {'settings': h, 'family': fam, 'stats': {}}
for s, ycol in STATS.items():
    elig = d.group.isin(ELIG[s]) & (P.n_season >= 3)
    fit, test = elig & d.season.between(2019, 2023), elig & (d.season == 2025)
    fitter = fit_nb if fam[s] == 'nb' else fit_norm
    y_t = d.loc[test, ycol].values; nll = {}
    for m in ('c1', 'b0', 'b1'):
        ok_f = fit & P['%s_%s' % (m, s)].notna()
        c = fitter(d.loc[ok_f, ycol].values, P.loc[ok_f, f'{m}_{s}'].values)
        mu = P.loc[test, f'{m}_{s}'].fillna(P.loc[test, f'b0_{s}']).values
        nll[m] = -logpmf(fam[s], y_t, mu, c)
    best = 'b0' if nll['b0'].mean() <= nll['b1'].mean() else 'b1'
    diff = nll['c1'] - nll[best]; wk = d.loc[test, 'week'].values; uw, inv = np.unique(wk, return_inverse=True)
    sm, cn = np.bincount(inv, diff), np.bincount(inv)
    bs = [sm[i].sum() / cn[i].sum() for i in (rng.integers(0, len(uw), len(uw)) for _ in range(2000))]
    lo, hi = np.percentile(bs, [2.5, 97.5]); p = float((np.array(bs) >= 0).mean())
    out['stats'][s] = {'n': int(test.sum()), 'nll': {k: round(float(v.mean()), 4) for k, v in nll.items()}, 'baseline': best,
                       'diff': round(float(diff.mean()), 4), 'interval': [round(float(lo), 4), round(float(hi), 4)], 'p_one_sided': p,
                       'mae': {m: round(float(np.abs(y_t - P.loc[test, f'{m}_{s}'].fillna(P.loc[test, f'b0_{s}']).values).mean()), 2) for m in ('c1', 'b0', 'b1')}}
# Benjamini-Hochberg at 10% over the five one-sided p-values (C1 better)
ps = sorted((v['p_one_sided'], s) for s, v in out['stats'].items()); m = len(ps); cut = 0
for i, (p, s) in enumerate(ps, 1):
    if p <= .10 * i / m: cut = i
for i, (p, s) in enumerate(ps, 1):
    st = out['stats'][s]; st['bh_pass'] = i <= cut; st['pass'] = st['bh_pass'] and st['interval'][1] < 0
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[3], 'w'), indent=1)
