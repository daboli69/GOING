"""FBS v2 T1/T2 (trends) and W1 (college weather) from PREREG.md. Writes side_results.json."""
import os, json, math
import numpy as np, pandas as pd
from scipy import stats
import statsmodels.api as sm

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, 'data')
DEV, HOLD = range(2016, 2024), range(2024, 2027)
BE = 0.5238


def wilson_low(w, n, z=1.96):
    if not n: return float('nan')
    p = w / n; return (p + z * z / (2 * n) - z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n)


def bh(ps, q=.05):
    order = np.argsort(ps); n = len(ps); k = 0
    for i, j in enumerate(order):
        if ps[j] <= q * (i + 1) / n: k = i + 1
    out = [False] * n
    for i in range(k): out[order[i]] = True
    return out


def ml_profit(r):
    price = r['price']
    return np.where(r['result'] > 0, np.where(price > 0, price / 100, 100 / -price), np.where(r['result'] < 0, -1.0, 0.0))


def trends():
    import glob
    t = pd.concat([pd.read_csv(f, dtype={'game': str}) for f in sorted(glob.glob(os.path.join(DATA, 'trend_picks_*.csv')))])
    t = t[t['result'].notna()]
    out = {'picks': int(len(t))}
    rows, ps = [], []
    for label, part in [('all', t), ('top', t[t['rank'] == 0])]:
        for market in ['ats', 'ou', 'su']:
            for period, years in [('development', DEV), ('holdout', HOLD)]:
                d = part[(part['market'] == market) & part['season'].isin(years)]
                # One bet per game and side: duplicates of the same bet in one game count once.
                d = d.drop_duplicates(['game', 'market', 'bet'])
                dec = d[d['result'] != 0]
                w, n = int((dec['result'] > 0).sum()), int(len(dec))
                r = {'set': label, 'market': market, 'period': period, 'bets': n, 'wins': w, 'rate': w / n if n else None}
                if market == 'su':
                    lines = json.load(open(os.path.join(DATA, 'lines.json')))
                    price = {(g['date'], g['home']): (g.get('aml'), g.get('hml'), g['home']) for g in lines}
                    def px(row):
                        a, h, home = price.get((row['date'], row['home']), (None, None, None))
                        p = h if row['side'] == home else a
                        return p if p not in (None, 0) else np.nan
                    d = d.assign(price=d.apply(px, axis=1)).dropna(subset=['price'])
                    pr = ml_profit(d)
                    tt = pr.mean() / (pr.std(ddof=1) / math.sqrt(len(pr))) if len(pr) > 2 else float('nan')
                    r.update({'priced': int(len(pr)), 'units': float(pr.sum()), 'roi': float(pr.mean()) if len(pr) else None, 't': float(tt)})
                    p = float(1 - stats.norm.cdf(tt)) if np.isfinite(tt) else 1.0
                else:
                    r['low95'] = wilson_low(w, n)
                    p = float(1 - stats.binom.cdf(w - 1, n, BE)) if n else 1.0
                r['p'] = p
                rows.append(r)
                if period == 'holdout': ps.append(p)
    passed = bh(ps)
    for r, ok in zip([r for r in rows if r['period'] == 'holdout'], passed): r['bh_pass'] = bool(ok)
    out['T1'] = rows
    # T2: does the trend's shrunk record predict the cover? Empirical Bayes shrink toward 50% (beta prior fitted on
    # development), logistic regression with the spread size as a control. One row per game and bet.
    s = t[(t['market'].isin(['ats', 'ou'])) & (t['result'] != 0)].drop_duplicates(['game', 'market', 'bet']).copy()
    dev = s[s['season'].isin(DEV)]
    p = dev['w'] / dev['n']; m, v = p.mean(), p.var()
    k = max(m * (1 - m) / max(v - (m * (1 - m) / dev['n']).mean(), 1e-6) - 1, 1)
    s['shrunk'] = (s['w'] + k * .5) / (s['n'] + k) - .5
    s['y'] = (s['result'] > 0).astype(int); s['size'] = s['spread'].abs().fillna(0)
    t2 = {}
    for period, years in [('development', DEV), ('holdout', HOLD)]:
        d = s[s['season'].isin(years)]
        X = sm.add_constant(d[['shrunk', 'size']]); fit = sm.Logit(d['y'], X).fit(disp=0, cov_type='cluster', cov_kwds={'groups': d['game']})
        t2[period] = {'n': int(len(d)), 'prior_k': float(k), 'coef': float(fit.params['shrunk']), 'z': float(fit.tvalues['shrunk']),
                      'p_one_sided': float(1 - stats.norm.cdf(fit.tvalues['shrunk']))}
    t2['pass'] = bool(t2['holdout']['coef'] > 0 and t2['holdout']['p_one_sided'] < .05)
    out['T2'] = t2
    return out


def weather():
    lines = pd.DataFrame(json.load(open(os.path.join(DATA, 'lines.json'))))
    lines['id'] = lines['id'].astype(str)
    w = json.load(open(os.path.join(DATA, 'weather.json')))
    g = lines[lines['id'].isin(w) & lines['closeTotal'].notna()].copy()
    for k in ('rain', 'snow', 'wind', 'low', 'temp'): g[k] = [w[i][k] for i in g['id']]
    g['resid'] = g['hs'] + g['as'] - g['closeTotal']
    g['under'] = np.sign(g['closeTotal'] - (g['hs'] + g['as']))
    cond = {'rain': (g['rain'] >= .1) & (g['snow'] <= 0) & (g['low'] > 34), 'wind20': g['wind'] >= 20,
            'cold20': (g['low'] <= 20) & (g['snow'] <= 0), 'snow': g['snow'] > 0}
    base = g[~pd.concat(cond, axis=1).any(axis=1)]
    out = {'games': int(len(g)), 'baseline': {'n': int(len(base)), 'mean_resid': float(base['resid'].mean())}}
    ps = []
    for c, mask in cond.items():
        d = g[mask]; r = d['resid']
        tt = r.mean() / (r.std(ddof=1) / math.sqrt(len(r))) if len(r) > 2 else float('nan')
        dec = d[d['under'] != 0]
        out[c] = {'n': int(len(d)), 'mean_resid': float(r.mean()) if len(r) else None, 't': float(tt),
                  'under_rate': float((dec['under'] > 0).mean()) if len(dec) else None, 'p': float(stats.norm.cdf(tt)) if np.isfinite(tt) else 1.0}
        ps.append(out[c]['p'])
    for c, ok in zip(cond, bh(ps)): out[c]['pass'] = bool(ok and out[c]['mean_resid'] < 0 and out[c]['t'] <= -2)
    return out


if __name__ == '__main__':
    res = {}
    res['trends'] = trends()
    if os.path.exists(os.path.join(DATA, 'weather.json')): res['weather'] = weather()
    json.dump(res, open(os.path.join(HERE, 'side_results.json'), 'w'), indent=1, default=float)
    print(json.dumps(res, indent=1, default=float))
