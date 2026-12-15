"""Validation on 2024 (PREREG.md): grid over decay, shrinkage, carry-over and efficiency pseudo-counts; distribution
family per stat. Never touches 2025 or 2026. Usage: python3 -I tune.py PG.pkl OUT.json"""
import sys, os, json, itertools, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import STATS, ELIG, decayed, priors, means, fit_nb, fit_norm, logpmf
d = pd.read_pickle(sys.argv[1]); d = d[d.season <= 2024].reset_index(drop=True)
pri = priors(d[(d.season >= 2019) & (d.season <= 2023)])
res = []
for decay, carry in itertools.product([.8, .9, .95], [.3, .6]):
    sums = decayed(d, decay, carry)
    for k, a, b, e in itertools.product([2, 4, 8], [20, 60], [20, 60], [20, 60]):
        h = dict(decay=decay, carry=carry, k=k, a=a, b=b, e=e); P = means(d, pri, sums, h); tot = 0; per = {}
        for s, ycol in STATS.items():
            elig = d.group.isin(ELIG[s]) & (P.n_season >= 3)
            fit, val = elig & d.season.between(2019, 2023), elig & (d.season == 2024)
            y_f, m_f = d.loc[fit, ycol].values, P.loc[fit, 'c1_' + s].values
            c = fit_nb(y_f, m_f); v = -logpmf('nb', d.loc[val, ycol].values, P.loc[val, 'c1_' + s].values, c).mean()
            per[s] = round(float(v), 4); tot += v
        res.append({**h, 'nll': round(float(tot), 4), 'by_stat': per}); print(res[-1], flush=True)
best = min(res, key=lambda r: r['nll']); h = {k: best[k] for k in ('decay', 'carry', 'k', 'a', 'b', 'e')}
# family choice per stat on 2024 with the chosen settings
P = means(d, pri, decayed(d, h['decay'], h['carry']), h); fam = {}
for s, ycol in STATS.items():
    elig = d.group.isin(ELIG[s]) & (P.n_season >= 3)
    fit, val = elig & d.season.between(2019, 2023), elig & (d.season == 2024)
    y_f, m_f, y_v, m_v = d.loc[fit, ycol].values, P.loc[fit, 'c1_' + s].values, d.loc[val, ycol].values, P.loc[val, 'c1_' + s].values
    nb, nm = fit_nb(y_f, m_f), fit_norm(y_f, m_f)
    fam[s] = {'nb': round(float(-logpmf('nb', y_v, m_v, nb).mean()), 4), 'normal': round(float(-logpmf('normal', y_v, m_v, nm).mean()), 4)}
    fam[s]['chosen'] = 'nb' if fam[s]['nb'] <= fam[s]['normal'] else 'normal'
out = {'chosen': h, 'family': fam, 'grid': res, 'priors': pri}
json.dump(out, open(sys.argv[2], 'w'), indent=1); print('CHOSEN', h, fam)
