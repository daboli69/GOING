"""Distribution candidates for C1 means. Fit 2023-2024, choose on 2025, then Test C on 2027 (flag --test)."""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_logpmf, STATS
from scipy.optimize import minimize
from scipy.stats import norm, nbinom
d = prep(pd.read_pickle(sys.argv[1])).reset_index(drop=True)
h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frozen.json')))
P = project(d, priors(d[d.season <= 2024]), h); d = d.join(P)
base = d[d.played & (d.n_season >= 5)]
fit, val, tst = base[base.season <= 2024], base[base.season == 2025], base[base.season == 2027]
const = json.load(open(sys.argv[2]))['nbSize']
def nb_var(c, mu): return np.exp(c[0] + c[1]*np.log(np.maximum(mu, .05)))
def fit_nbv(y, mu):
    r = minimize(lambda c: -nb_logpmf(y, mu, nb_var(c, mu)).mean(), [1.0, 0.5], method='Nelder-Mead'); return r.x
def norm_ll(c, y, mu):
    sd = np.maximum(c[0] + c[1]*mu, .3); return np.log(np.maximum(norm.cdf(y+.5, mu, sd) - norm.cdf(y-.5, mu, sd), 1e-12))
def fit_norm(y, mu):
    r = minimize(lambda c: -norm_ll(c, y, mu).mean(), [1.0, .3], method='Nelder-Mead'); return r.x
out = {'fit': {}, 'validation': {}, 'chosen': {}}
for s in STATS:
    y, mu = fit[s].values, fit[f'c1_{s}'].values
    cn, cz = fit_nbv(y, mu), fit_norm(y, mu)
    yv, mv = val[s].values, val[f'c1_{s}'].values
    sc = {'nb_const': -nb_logpmf(yv, mv, const[s]).mean(), 'nb_var': -nb_logpmf(yv, mv, nb_var(cn, mv)).mean(),
          'normal_var': -norm_ll(cz, yv, mv).mean()}
    out['fit'][s] = {'nb_var': cn.round(4).tolist(), 'normal_var': cz.round(4).tolist()}
    out['validation'][s] = {k: round(float(v), 4) for k, v in sc.items()}
    out['chosen'][s] = min(('nb_var', 'normal_var'), key=lambda k: sc[k])
if '--test' in sys.argv:
    rng = np.random.default_rng(20261214); out['test_c'] = {}
    for s in STATS:
        y, mu = tst[s].values, tst[f'c1_{s}'].values; ch = out['chosen'][s]; c = np.array(out['fit'][s][ch])
        new = -(nb_logpmf(y, mu, nb_var(c, mu)) if ch == 'nb_var' else norm_ll(c, y, mu)); old = -nb_logpmf(y, mu, const[s])
        diff = new - old; ud, inv = np.unique(tst.date.values, return_inverse=True); sm, cnt = np.bincount(inv, diff), np.bincount(inv)
        bs = [sm[i].sum()/cnt[i].sum() for i in (rng.integers(0, len(ud), len(ud)) for _ in range(2000))]
        lo, hi = np.percentile(bs, [2.5, 97.5])
        line = np.floor(mu) + .5
        pn = (nbinom.sf(np.floor(line), nb_var(c, mu), nb_var(c, mu)/(nb_var(c, mu)+mu)) if ch == 'nb_var'
              else 1 - norm.cdf(np.floor(line)+.5, mu, np.maximum(c[0]+c[1]*mu, .3)))
        po = nbinom.sf(np.floor(line), const[s], const[s]/(const[s]+mu)); act = (y > line)
        cal = {}
        for q in (.33, .66, 1.0):
            m = mu <= np.quantile(mu, q); m &= mu > (np.quantile(mu, q-.33) if q > .4 else -1)
            cal[f'mean_tercile_{q}'] = {'old': round(float(po[m].mean()), 3), 'new': round(float(pn[m].mean()), 3), 'actual': round(float(act[m].mean()), 3)}
        out['test_c'][s] = {'n': int(len(y)), 'nll_old': round(float(old.mean()), 4), 'nll_new': round(float(new.mean()), 4),
            'diff': round(float(diff.mean()), 4), 'ci95': [round(lo, 4), round(hi, 4)], 'pass': bool(diff.mean() <= -.005 and hi < 0), 'calibration': cal}
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[3], 'w'), indent=1)
