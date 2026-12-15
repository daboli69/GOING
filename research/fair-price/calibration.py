"""Out-of-sample calibration of NBA prop probabilities: model C1-D (no market inputs) and DraftKings no-vig.
Data: research/nba-opportunity/test_b_var_exploratory.pkl - 10,467 two-sided DraftKings main lines, 2026-11-17 to
2026-12-13, with the C1-D probability of Over (rates and dispersion fit on 2023-2024, tuned on 2025), the paired
no-vig market probability and the result. These lines were scored once for Test B; this re-reads them (disclosed).
Usage: python3 -I calibration.py PKL OUT.json"""
import sys, json, numpy as np, pandas as pd
j = pd.read_pickle(sys.argv[1]).reset_index(drop=True)
j['c1'] = j.c1.clip(.01, .99)
rng = np.random.default_rng(20261215)
def make_boots(t, B):
    ud, inv = np.unique(t.date.values, return_inverse=True)
    by = [np.flatnonzero(inv == i) for i in range(len(ud))]
    return [np.concatenate([by[i] for i in rng.integers(0, len(ud), len(ud))]) for _ in range(B)]
boots = make_boots(j, 2000)
lg = lambda p: np.log(p / (1 - p))
ll = lambda y, p: -(y * np.log(p) + (1 - y) * np.log(1 - p))
amer = lambda a: np.where(a < 0, 100 / -a, a / 100)          # profit per 1 staked

def slope_int(y, p):
    """Logistic recalibration y ~ a + b*logit(p): b=1, a=0 when calibrated. Newton steps."""
    x = lg(p); a, b = 0.0, 1.0
    for _ in range(30):
        q = 1 / (1 + np.exp(-(a + b * x))); w = q * (1 - q)
        g = np.array([np.sum(q - y), np.sum((q - y) * x)])
        H = np.array([[w.sum(), (w * x).sum()], [(w * x).sum(), (w * x * x).sum()]])
        a, b = np.array([a, b]) - np.linalg.solve(H, g)
    return a, b

def ci(vals):
    return [round(float(v), 4) for v in np.percentile(vals, [2.5, 97.5])]

def reliability(t, col, bt, edges=np.arange(.2, .81, .05)):
    out = []
    for lo, hi in zip(edges[:-1], edges[1:]):
        m = (t[col] >= lo) & (t[col] < hi)
        if m.sum() < 40: continue
        sel = np.flatnonzero(m.values)
        bs = []
        for b in bt[:500]:
            s = np.intersect1d(b, sel, assume_unique=False)
            if len(s): bs.append(t.y.values[s].mean() - t[col].values[s].mean())
        out.append({'from': round(float(lo), 2), 'to': round(float(hi), 2), 'n': int(m.sum()),
                    'predicted': round(float(t.loc[m, col].mean()), 4), 'observed': round(float(t.loc[m, 'y'].mean()), 4),
                    'gap_interval': ci(bs)})
    return out

def summary(t, col):
    y, p = t.y.values, t[col].values
    a, b = slope_int(y, p)
    bt = boots if len(t) == len(j) else make_boots(t, 400)
    bs = [slope_int(y[s], p[s]) for s in bt[:400]]
    return {'n': int(len(t)), 'log_loss': round(float(ll(y, p).mean()), 5), 'brier': round(float(((p - y) ** 2).mean()), 5),
            'slope': round(float(b), 3), 'slope_interval': ci([x[1] for x in bs]),
            'intercept': round(float(a), 3), 'intercept_interval': ci([x[0] for x in bs]),
            'reliability': reliability(t, col, bt)}

# Over and Under both: each line gives two sides; Over prob p and Under prob 1-p, outcome flipped. Pushes are absent
# (half-point main lines), so this is symmetric; calibration is reported on the Over side.
out = {'data': 'research/nba-opportunity/test_b_var_exploratory.pkl', 'lines': int(len(j)),
       'dates': [str(j.date.min()), str(j.date.max())], 'bootstrap': 'whole dates resampled, 2000 draws (400-500 for curves)',
       'model': summary(j, 'c1'), 'market': summary(j, 'mkt'), 'by_stat': {}}
for s, g in j.groupby('stat'):
    g = g.reset_index(drop=True)
    out['by_stat'][s] = {k: {kk: v for kk, v in summary(g, c).items() if kk != 'reliability'} for k, c in (('model', 'c1'), ('market', 'mkt'))}

# Betting backtest at the actual DraftKings prices: take the side where the model's probability beats the price's
# break-even by at least the threshold (edge = p_model * (1 + profit) - 1 per 1 staked). Flat 1-unit stakes.
po, pu = j.price.values.astype(float), j.price_u.values.astype(float)
pay_o, pay_u = amer(po), amer(pu)
ev_o = j.c1.values * (1 + pay_o) - 1; ev_u = (1 - j.c1.values) * (1 + pay_u) - 1
side_over = ev_o >= ev_u; ev = np.where(side_over, ev_o, ev_u)
won = np.where(side_over, j.y.values == 1, j.y.values == 0)
profit = np.where(won, np.where(side_over, pay_o, pay_u), -1.0)
mkt_ev = np.where(side_over, j.mkt.values * (1 + pay_o) - 1, (1 - j.mkt.values) * (1 + pay_u) - 1)
bt = []
for th in (0, .02, .04, .06, .08, .10, .15):
    m = ev >= th
    if m.sum() < 30: continue
    sel = np.flatnonzero(m)
    rois = []
    for b in boots[:1000]:
        s = b[m[b]]
        if len(s): rois.append(profit[s].mean())
    bt.append({'min_model_edge': th, 'bets': int(m.sum()), 'avg_model_edge': round(float(ev[m].mean()), 4),
               'avg_edge_by_no_vig_market': round(float(mkt_ev[m].mean()), 4),
               'roi': round(float(profit[m].mean()), 4), 'roi_interval': ci(rois), 'win_rate': round(float(won[m].mean()), 4)})
out['backtest'] = bt
# Minimum edge rule: the smallest threshold whose ROI interval lies above zero; none means the model alone is not a
# reason to bet at DraftKings.
ok = [r for r in bt if r['roi_interval'][0] > 0]
out['minimum_edge'] = ok[0]['min_model_edge'] if ok else None
print(json.dumps({k: v for k, v in out.items() if k not in ('by_stat',)}, indent=1)[:6000])
json.dump(out, open(sys.argv[2], 'w'), indent=1)
