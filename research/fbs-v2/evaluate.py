"""FBS v2 holdout evaluation (run once with frozen settings): H1-H5 from PREREG.md, plus the market-anchored layer.
Writes results.json and data/v2_holdout.csv."""
import os, sys, json, math
import numpy as np, pandas as pd
from scipy import stats
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import run
from tune import design, ols, MX, TX

SETTINGS = {'halflife': 16, 'lam': 0.5, 'carry': {'a': 0.8, 'b': 0.4}, 'margin_features': MX + ['elo'], 'total_features': TX}
DEV, HOLD = list(range(2015, 2024)), [2024, 2025, 2026]


def bh(ps, q=.05):
    order = np.argsort(ps); n = len(ps); passed = [False] * n; k = 0
    for i, j in enumerate(order):
        if ps[j] <= q * (i + 1) / n: k = i + 1
    for i in range(k): passed[order[i]] = True
    return passed


def tstat(x):
    x = np.asarray(x, float); return float(x.mean() / (x.std(ddof=1) / math.sqrt(len(x)))) if len(x) > 2 else float('nan')


def wilson_low(w, n, z=1.96):
    if not n: return float('nan')
    p = w / n; return (p + z * z / (2 * n) - z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n)


def novig(aml, hml):
    p = lambda x: -x / (100 - x) if x < 0 else 100 / (x + 100)
    a, h = p(aml), p(hml); return h / (a + h)


def main():
    df = run(SETTINGS['halflife'], SETTINGS['lam'], SETTINGS['carry'])
    v1 = pd.read_csv(os.path.join(HERE, 'data', 'v1_rows.csv'), dtype={'id': str})
    df['id'] = df['id'].astype(str); df = df.merge(v1, on='id', how='left')
    df = df.dropna(subset=['points_diff', 'elo', 'v1_margin'])
    dev = df[df['season'].isin(DEV)]
    MXf = SETTINGS['margin_features']
    bm = ols(design(dev, MXf), dev['margin'].values); bt = ols(design(dev, TX, False), dev['total'].values)
    # Residual SD for win chance from leave-one-season-out development forecasts.
    res = []
    for s in DEV:
        tr, te = dev[dev['season'] != s], dev[dev['season'] == s]
        res.append(design(te, MXf) @ ols(design(tr, MXf), tr['margin'].values) - te['margin'].values)
    sd = float(np.std(np.concatenate(res)))
    v1sd = float(np.std(dev['v1_margin'] - dev['margin']))
    df['v2_margin'] = design(df, MXf) @ bm; df['v2_total'] = design(df, TX, False) @ bt
    # Market-anchored layer, developed on seasons with opening lines (2015, 2016, 2023).
    mk = dev.dropna(subset=['openSpread', 'closeSpread']).copy()
    mk['v2_margin'] = design(mk, MXf) @ bm
    Xa = np.c_[np.ones(len(mk)), -mk['openSpread'], mk['v2_margin'] + mk['openSpread']]
    ba = ols(Xa, -mk['closeSpread'].values)
    h = df[df['season'].isin(HOLD)].copy()
    out = {'settings': SETTINGS, 'sd': sd, 'v1_sd': v1sd, 'margin_coef': dict(zip(['c'] + MXf + ['post', 'post_pts', 'early'], map(float, bm))),
           'anchor_coef': {'c': float(ba[0]), 'open': float(ba[1]), 'v2_minus_open': float(ba[2]), 'dev_games': int(len(mk))}}
    # H1
    e2, e1 = np.abs(h['v2_margin'] - h['margin']), np.abs(h['v1_margin'] - h['margin'])
    d = e2 - e1; t = tstat(d)
    hc = h.dropna(subset=['closeSpread'])
    out['H1'] = {'games': int(len(h)), 'v2_mae': float(e2.mean()), 'v1_mae': float(e1.mean()), 'dm_t': t, 'p': float(stats.norm.cdf(t)),
                 'pass': bool(e2.mean() < e1.mean() and stats.norm.cdf(t) < .05),
                 'with_close': {'games': int(len(hc)), 'v2': float(np.abs(hc['v2_margin'] - hc['margin']).mean()),
                                'v1': float(np.abs(hc['v1_margin'] - hc['margin']).mean()), 'close': float(np.abs(-hc['closeSpread'] - hc['margin']).mean()),
                                'open': float(np.abs(-hc['openSpread'] - hc['margin']).dropna().mean())},
                 'by_season': {int(s): {'v2': float(np.abs(g['v2_margin'] - g['margin']).mean()), 'v1': float(np.abs(g['v1_margin'] - g['margin']).mean()),
                                        'close': float(np.abs(-g['closeSpread'] - g['margin']).dropna().mean())} for s, g in h.groupby('season')},
                 'postseason': {'games': int(h['post'].sum()), 'v2': float(e2[h['post'] == 1].mean()), 'v1': float(e1[h['post'] == 1].mean())}}
    # H2 closing value on spreads
    o = h.dropna(subset=['openSpread', 'closeSpread']).copy()
    o['edge'] = o['v2_margin'] + o['openSpread']; s2 = o[o['edge'].abs() >= 3]
    mv = (s2['openSpread'] - s2['closeSpread']) * np.sign(s2['edge'])
    t2 = tstat(mv)
    out['H2'] = {'bets': int(len(s2)), 'mean_move': float(mv.mean()), 't': t2, 'p': float(1 - stats.norm.cdf(t2)), 'toward': int((mv > 0).sum()), 'away': int((mv < 0).sum())}
    out['H2']['pass_t'] = bool(mv.mean() > 0 and t2 >= 3)
    # Market-anchored prediction of the close: does it beat "close = open"?
    pa = np.c_[np.ones(len(o)), -o['openSpread'], o['v2_margin'] + o['openSpread']] @ ba
    out['anchor_holdout'] = {'games': int(len(o)), 'mae_open_as_close': float(np.abs(-o['openSpread'] + o['closeSpread']).mean()),
                             'mae_anchor': float(np.abs(pa + o['closeSpread']).mean())}
    # H3 against the close
    c = hc.copy(); c['edge'] = c['v2_margin'] + c['closeSpread']; c = c[c['edge'].abs() >= 3]
    cover = c['margin'] + c['closeSpread']; c = c[cover != 0]; cover = cover[cover != 0]
    w = int((np.sign(cover) == np.sign(c['edge'])).sum()); n = int(len(c))
    p3 = float(1 - stats.binom.cdf(w - 1, n, .5238)) if n else 1.0
    out['H3'] = {'bets': n, 'wins': w, 'rate': w / n if n else None, 'low95': wilson_low(w, n), 'p': p3, 'pass_ci': bool(wilson_low(w, n) > .5238)}
    # H4 totals
    ht = h.dropna(subset=['v1_total'])
    a2, a1 = np.abs(ht['v2_total'] - ht['total']), np.abs(ht['v1_total'] - ht['total'])
    t4 = tstat(a2 - a1)
    htc = ht.dropna(subset=['closeTotal'])
    out['H4a'] = {'games': int(len(ht)), 'v2_mae': float(a2.mean()), 'v1_mae': float(a1.mean()), 'dm_t': t4, 'p': float(stats.norm.cdf(t4)),
                  'close_mae': float(np.abs(htc['closeTotal'] - htc['total']).mean()), 'pass': bool(a2.mean() < a1.mean() and stats.norm.cdf(t4) < .05)}
    ot = h.dropna(subset=['openTotal', 'closeTotal']).copy(); ot['edge'] = ot['v2_total'] - ot['openTotal']; ot = ot[ot['edge'].abs() >= 3]
    mt = (ot['closeTotal'] - ot['openTotal']) * np.sign(ot['edge']); t4b = tstat(mt)
    out['H4b'] = {'bets': int(len(ot)), 'mean_move': float(mt.mean()), 't': t4b, 'p': float(1 - stats.norm.cdf(t4b)), 'pass_t': bool(mt.mean() > 0 and t4b >= 3)}
    # H5 winners
    hw = h[h['margin'] != 0].copy(); y = (hw['margin'] > 0).astype(float)
    ll = lambda p: float(-np.mean(y * np.log(np.clip(p, 1e-6, 1 - 1e-6)) + (1 - y) * np.log(np.clip(1 - p, 1e-6, 1 - 1e-6))))
    p2 = stats.norm.cdf(hw['v2_margin'] / sd); p1 = stats.norm.cdf(hw['v1_margin'] / v1sd)
    m = hw.dropna(subset=['aml', 'hml'])
    ym = (m['margin'] > 0).astype(float); pm = np.array([novig(a, b) for a, b in zip(m['aml'], m['hml'])])
    llm = lambda p, yy: float(-np.mean(yy * np.log(np.clip(p, 1e-6, 1 - 1e-6)) + (1 - yy) * np.log(np.clip(1 - p, 1e-6, 1 - 1e-6))))
    out['H5'] = {'games': int(len(hw)), 'v2_logloss': ll(p2), 'v1_logloss': ll(p1),
                 'priced_games': int(len(m)), 'market_logloss': llm(pm, ym),
                 'v2_on_priced': llm(stats.norm.cdf(m['v2_margin'] / sd), ym), 'v1_on_priced': llm(stats.norm.cdf(m['v1_margin'] / v1sd), ym)}
    passed = bh([out['H2']['p'], out['H3']['p'], out['H4b']['p']])
    out['BH'] = {'H2': passed[0], 'H3': passed[1], 'H4b': passed[2]}
    json.dump(out, open(os.path.join(HERE, 'results.json'), 'w'), indent=1, default=float)
    h[['id', 'season', 'post', 'margin', 'total', 'v2_margin', 'v2_total', 'v1_margin', 'v1_total', 'openSpread', 'closeSpread', 'openTotal', 'closeTotal']].to_csv(os.path.join(HERE, 'data', 'v2_holdout.csv'), index=False)
    print(json.dumps({k: v for k, v in out.items() if k not in ('settings', 'margin_coef')}, indent=1, default=float))


if __name__ == '__main__':
    main()
