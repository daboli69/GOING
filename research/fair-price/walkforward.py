"""Walk-forward recalibration of C1-D prop probabilities (exploratory; lines already opened for Test B).
Each date's probabilities are recalibrated with a logistic map fit only on earlier dates (by stat, ridge toward the
identity), then scored against outcomes and the DraftKings no-vig price, and bet at actual DraftKings prices.
Usage: python3 -I walkforward.py PKL OUT.json"""
import sys, json, numpy as np, pandas as pd
j = pd.read_pickle(sys.argv[1]).sort_values('date').reset_index(drop=True)
j['c1'] = j.c1.clip(.01, .99)
lg = lambda p: np.log(p / (1 - p)); sg = lambda z: 1 / (1 + np.exp(-z))
ll = lambda y, p: -(y * np.log(p) + (1 - y) * np.log(1 - p))
def fit(y, x, ridge=5.0):
    a, b = 0.0, 1.0
    for _ in range(40):
        q = sg(a + b * x); w = q * (1 - q)
        g = np.array([np.sum(q - y) + ridge * a, np.sum((q - y) * x) + ridge * (b - 1)])
        H = np.array([[w.sum() + ridge, (w * x).sum()], [(w * x).sum(), (w * x * x).sum() + ridge]])
        a, b = np.array([a, b]) - np.linalg.solve(H, g)
    return a, b
dates = sorted(j.date.unique()); MIN_TRAIN = 7
j['cal'] = np.nan
for i, d in enumerate(dates):
    if i < MIN_TRAIN: continue
    tr = j[j.date < d]; te = j.date == d
    for s, g in j[te].groupby('stat'):
        t = tr[tr.stat == s]; a, b = fit(t.y.values, lg(t.c1.values))
        j.loc[g.index, 'cal'] = sg(a + b * lg(g.c1.values))
t = j[j.cal.notna()].reset_index(drop=True)
rng = np.random.default_rng(20261215)
ud, inv = np.unique(t.date.values, return_inverse=True); by = [np.flatnonzero(inv == i) for i in range(len(ud))]
boots = [np.concatenate([by[i] for i in rng.integers(0, len(ud), len(ud))]) for _ in range(2000)]
ci = lambda v: [round(float(x), 4) for x in np.percentile(v, [2.5, 97.5])]
diff = ll(t.y, t.cal) - ll(t.y, t.mkt)
amer = lambda a: np.where(a < 0, 100 / -a, a / 100)
po, pu = amer(t.price.values.astype(float)), amer(t.price_u.values.astype(float))
def backtest(p):
    eo, eu = p * (1 + po) - 1, (1 - p) * (1 + pu) - 1
    over = eo >= eu; ev = np.where(over, eo, eu); won = np.where(over, t.y == 1, t.y == 0)
    prof = np.where(won, np.where(over, po, pu), -1.0); rows = []
    for th in (0, .01, .02, .03, .05, .08):
        m = ev >= th
        if m.sum() < 30: continue
        rois = [prof[b][m[b]].mean() for b in boots[:1000] if m[b].any()]
        rows.append({'min_edge': th, 'bets': int(m.sum()), 'avg_claimed_edge': round(float(ev[m].mean()), 4),
                     'roi': round(float(prof[m].mean()), 4), 'roi_interval': ci(rois)})
    return rows
x = t.cal.values
a_all, b_all = fit(t.y.values, lg(x), ridge=0)
out = {'scored_lines': int(len(t)), 'scored_dates': [str(t.date.min()), str(t.date.max())], 'min_training_dates': MIN_TRAIN,
       'log_loss': {'recalibrated_model': round(float(ll(t.y, t.cal).mean()), 5), 'raw_model': round(float(ll(t.y, t.c1).mean()), 5),
                    'no_vig_market': round(float(ll(t.y, t.mkt).mean()), 5)},
       'recalibrated_minus_market': {'mean': round(float(diff.mean()), 5), 'interval': ci([diff.values[b].mean() for b in boots])},
       'recalibrated_slope_out_of_sample': round(float(b_all), 3),
       'backtest_recalibrated': backtest(t.cal.values), 'backtest_raw': backtest(t.c1.values)}
# the map frozen for production: fit on every line, by stat
out['frozen_map'] = {s: dict(zip(('a', 'b'), [round(float(v), 4) for v in fit(g.y.values, lg(g.c1.values))])) for s, g in j.groupby('stat')}
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[2], 'w'), indent=1)
