"""Test B (PREREG.md, exploratory): C1-NFL probabilities at Kalshi two-sided lines from GOING's NFL leg tracker.
Log loss and calibration slope against Kalshi no-vig; walk-forward recalibration by stat; betting the model's side
at Kalshi prices net of the taker fee. Usage: python3 -I test_b.py PG.pkl tune_results.json LEGS.json [LEGS.json...] OUT.json"""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import STATS, decayed, priors, means, fit_nb, fit_norm, sf, pmf_at
d = pd.read_pickle(sys.argv[1]).reset_index(drop=True)
T = json.load(open(sys.argv[2])); h = T['chosen']; fam = {s: T['family'][s]['chosen'] for s in STATS}
legs = [r for f in sys.argv[3:-1] for r in json.load(open(f))]; OUT = sys.argv[-1]
pri = priors(d[(d.season >= 2019) & (d.season <= 2023)])
P = means(d, pri, decayed(d, h['decay'], h['carry']), h)
from model import ELIG
coef = {}
for s, ycol in STATS.items():
    fit = d.group.isin(ELIG[s]) & (P.n_season >= 3) & d.season.between(2019, 2023)
    coef[s] = (fit_nb if fam[s] == 'nb' else fit_norm)(d.loc[fit, ycol].values, P.loc[fit, 'c1_' + s].values)
key = {'Receptions': 'rec', 'Receiving': 'recyd', 'Rush Attempts': 'ratt', 'Rushing': 'rushyd', 'Passing': 'passyd'}
L = pd.DataFrame([r for r in legs if r.get('provider') == 'Kalshi' and r.get('stat') in key and not r.get('alternate')
                  and r.get('result') in ('won', 'lost') and r.get('capturedAt', '') < r.get('tip', '')])
o = L[L.side == 'Over'].set_index(['game', 'player', 'stat', 'line']); u = L[L.side == 'Under'].set_index(['game', 'player', 'stat', 'line'])
j = o[['date', 'price', 'result', 'value']].join(u[['price']], rsuffix='_u', how='inner').reset_index()
imp = lambda a: np.where(a < 0, -a / (-a + 100), 100 / (a + 100))
j['po'] = imp(pd.to_numeric(j.price).values.astype(float)); j['pu'] = imp(pd.to_numeric(j.price_u).values.astype(float))
j['mkt'] = j.po / (j.po + j.pu); j['y'] = (j.result == 'won').astype(int)
row = pd.Series(np.arange(len(d)), index=d.set_index(['game_id', 'player_id']).index)
j['r'] = [row.get((g, p), -1) for g, p in zip(j.game, j.player)]
j = j[j.r >= 0].copy(); j['s'] = j.stat.map(key)
j = j[[P['n_season'].iat[r] >= 3 for r in j.r]].copy()
mu = np.array([P.iloc[r]['c1_' + s] for r, s in zip(j.r, j.s)])
j['c1'] = np.clip([float(sf(fam[s], l, m, coef[s])) for s, l, m in zip(j.s, j.line, mu)], .01, .99)
# whole-number lines push at the line: score Over among non-push outcomes
j = j.sort_values('date').reset_index(drop=True)
lg = lambda p: np.log(p / (1 - p)); sg = lambda z: 1 / (1 + np.exp(-z))
ll = lambda y, p: -(y * np.log(p) + (1 - y) * np.log(1 - p))
def fit_map(y, x, ridge=5.0):
    a, b = 0., 1.
    for _ in range(40):
        q = sg(a + b * x); w = q * (1 - q)
        g = np.array([np.sum(q - y) + ridge * a, np.sum((q - y) * x) + ridge * (b - 1)])
        H = np.array([[w.sum() + ridge, (w * x).sum()], [(w * x).sum(), (w * x * x).sum() + ridge]])
        a, b = np.array([a, b]) - np.linalg.solve(H, g)
    return a, b
def slope(y, p): return fit_map(y, lg(np.clip(p, .001, .999)), ridge=0)[1]
dates = sorted(j.date.unique()); j['cal'] = np.nan
for i, dt in enumerate(dates):
    if i < 5: continue
    tr = j[j.date < dt]
    for s, g in j[j.date == dt].groupby('s'):
        t = tr[tr.s == s]
        if len(t) < 50: continue
        a, b = fit_map(t.y.values, lg(t.c1.values)); j.loc[g.index, 'cal'] = sg(a + b * lg(g.c1.values))
rng = np.random.default_rng(20261215)
def boots(t):
    ud, inv = np.unique(t.date.values, return_inverse=True); by = [np.flatnonzero(inv == i) for i in range(len(ud))]
    return [np.concatenate([by[i] for i in rng.integers(0, len(ud), len(ud))]) for _ in range(2000)]
ci = lambda v: [round(float(x), 4) for x in np.percentile(v, [2.5, 97.5])]
B = boots(j); diff = (ll(j.y, j.c1) - ll(j.y, j.mkt)).values
out = {'lines': int(len(j)), 'dates': [str(j.date.min()), str(j.date.max())], 'slates': int(j.date.nunique()),
       'raw': {'log_loss': round(float(ll(j.y, j.c1).mean()), 5), 'slope': round(float(slope(j.y.values, j.c1.values)), 3),
               'slope_interval': ci([slope(j.y.values[b], j.c1.values[b]) for b in B[:400]])},
       'market': {'log_loss': round(float(ll(j.y, j.mkt).mean()), 5), 'slope': round(float(slope(j.y.values, j.mkt.values)), 3),
                  'slope_interval': ci([slope(j.y.values[b], j.mkt.values[b]) for b in B[:400]])},
       'raw_minus_market': {'mean': round(float(diff.mean()), 5), 'interval': ci([diff[b].mean() for b in B])},
       'by_stat': {s: {'n': int(len(g)), 'model': round(float(ll(g.y, g.c1).mean()), 5), 'market': round(float(ll(g.y, g.mkt).mean()), 5),
                       'slope': round(float(slope(g.y.values, g.c1.values)), 3)} for s, g in j.groupby('stat')}}
t = j[j.cal.notna()].reset_index(drop=True)
if len(t):
    Bt = boots(t); dt_ = (ll(t.y, t.cal) - ll(t.y, t.mkt)).values
    fee = lambda c: np.ceil(.07 * c * (1 - c) * 100 - 1e-9) / 100
    co, cu = np.round(t.po.values, 2), np.round(t.pu.values, 2)
    pay_o, pay_u = (1 - co - fee(co)) / (co + fee(co)), (1 - cu - fee(cu)) / (cu + fee(cu))
    eo, eu = t.cal * (1 + pay_o) - 1, (1 - t.cal) * (1 + pay_u) - 1
    over = (eo >= eu).values; ev = np.where(over, eo, eu); won = np.where(over, t.y == 1, t.y == 0)
    prof = np.where(won, np.where(over, pay_o, pay_u), -1.0)
    out['walk_forward'] = {'lines': int(len(t)), 'log_loss': round(float(ll(t.y, t.cal).mean()), 5),
        'minus_market': {'mean': round(float(dt_.mean()), 5), 'interval': ci([dt_[b].mean() for b in Bt])},
        'slope': round(float(slope(t.y.values, t.cal.values)), 3),
        'backtest_net_of_fee': [{'min_edge': th, 'bets': int((ev >= th).sum()), 'roi': round(float(prof[ev >= th].mean()), 4),
                                 'interval': ci([prof[b][(ev >= th)[b]].mean() for b in Bt[:1000] if (ev >= th)[b].any()])}
                                for th in (0, .02, .05, .08) if (ev >= th).sum() >= 30]}
out['frozen_map'] = {s: dict(zip(('a', 'b'), [round(float(v), 4) for v in fit_map(g.y.values, lg(g.c1.values))])) for s, g in j.groupby('stat')}
print(json.dumps(out, indent=1)); json.dump(out, open(OUT, 'w'), indent=1)
