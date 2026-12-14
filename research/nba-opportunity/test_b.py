"""Test B (opened once): DraftKings main-line pairs 2026-11-13..12-14. Market no-vig vs C1 vs blend.
Usage: python3 -I test_b.py PG.pkl LEGS_DIR OUT.json"""
import sys, os, json, glob, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import prep, priors, project, nb_sf, fit_size, STATS
from sklearn.linear_model import LogisticRegression
d = prep(pd.read_pickle(sys.argv[1])).reset_index(drop=True)
h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'frozen.json')))
pri = priors(d[d.season <= 2024]); P = project(d, pri, h)
fit = d.played & (P.n_season >= 5) & (d.season <= 2024)
size = {s: fit_size(d.loc[fit, s].values, P.loc[fit, f'c1_{s}'].values) for s in STATS}
key = {'Points': 'pts', 'Rebounds': 'reb', 'Assists': 'ast', 'Threes': 'tpm'}
legs = [r for f in sorted(glob.glob(sys.argv[2] + '/parlay-legs-*.json')) for r in json.load(open(f))]
L = pd.DataFrame([r for r in legs if r['provider'] == 'DraftKings' and not r.get('alternate')])
imp = lambda a: np.where(a < 0, -a/(-a+100), 100/(a+100))
L['price'] = pd.to_numeric(L.price, errors='coerce'); L = L[L.capturedAt < L.tip]
ov = L[L.side == 'Over'].set_index(['game', 'player', 'stat', 'line']); un = L[L.side == 'Under'].set_index(['game', 'player', 'stat', 'line'])
j = ov[['date', 'price', 'result', 'name']].join(un[['price']], rsuffix='_u', how='inner').reset_index()
j = j[j.result.isin(['won', 'lost'])]
po, pu = imp(j.price.values), imp(j.price_u.values); j['mkt'] = po/(po+pu); j['y'] = (j.result == 'won').astype(int)
idx = d.set_index(['gid', 'pid']).index
row = pd.Series(np.arange(len(d)), index=idx)
j['r'] = [row.get((g, p), -1) for g, p in zip(j.game.astype(str), j.player.astype(str))]
j = j[j.r >= 0]
j['s'] = j.stat.map(key)
mu = np.array([P.iloc[r][f'c1_{s}'] for r, s in zip(j.r, j.s)])
VAR = os.environ.get('DIST') == 'var'          # exploratory re-score with the Test C distribution
if VAR:
    cfit = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'test_c_results.json')))['fit']
    sz = lambda s, m: float(np.exp(cfit[s]['nb_var'][0] + cfit[s]['nb_var'][1]*np.log(max(m, .05))))
else:
    sz = lambda s, m: size[s]
j['c1'] = [float(nb_sf(l, m, sz(s, m))) for l, m, s in zip(j.line, mu, j.s)]
# B2: GOING hit-rate reference over this season's earlier games
pl = d[d.played & (d.season == 2027)]
hist = {k: g for k, g in pl.groupby('pid')}
def b2(r, s, line):
    g = hist.get(d.pid.iat[r]); prev = g[g.date < d.date.iat[r]][s].values if g is not None else np.array([])
    return (np.sum(prev > line) + 5) / (len(prev) + 10)
j['b2'] = [b2(r, s, l) for r, s, l in zip(j.r, j.s, j.line)]
j = j[np.isfinite(j.c1)].copy(); j['c1'] = j.c1.clip(.01, .99)
lg = lambda p: np.log(p/(1-p)); ll = lambda y, p: -(y*np.log(p) + (1-y)*np.log(1-p))
train, test = j[j.date <= '2026-11-30'], j[j.date >= '2026-12-01']
X = lambda t: np.c_[lg(t.mkt), lg(t.c1)]
clf = LogisticRegression(C=1e6).fit(X(train), train.y)
test = test.assign(blend=clf.predict_proba(X(test))[:, 1])
rng = np.random.default_rng(20261214)
def boot(t, a, b):
    diff = ll(t.y, t[a]) - ll(t.y, t[b]); g = t.date.values; ud, inv = np.unique(g, return_inverse=True)
    sm, cn = np.bincount(inv, diff), np.bincount(inv)
    bs = [sm[i].sum()/cn[i].sum() for i in (rng.integers(0, len(ud), len(ud)) for _ in range(4000))]
    return round(float(diff.mean()), 5), [round(float(x), 5) for x in np.percentile(bs, [2.5, 97.5])], float((np.array(bs) >= 0).mean())
out = {'pairs_matched': int(len(j)), 'train_pairs': int(len(train)), 'test_pairs': int(len(test)),
       'blend_coef': {'market': float(clf.coef_[0][0]), 'c1': float(clf.coef_[0][1]), 'intercept': float(clf.intercept_[0])},
       'test_logloss': {k: round(float(ll(test.y, test[k]).mean()), 5) for k in ('mkt', 'c1', 'b2', 'blend')},
       'blend_minus_market': boot(test, 'blend', 'mkt'),
       'whole_period': {'logloss': {k: round(float(ll(j.y, j[k]).mean()), 5) for k in ('mkt', 'c1', 'b2')},
                        'c1_minus_market': boot(j, 'c1', 'mkt'), 'b2_minus_market': boot(j, 'b2', 'mkt')},
       'by_stat_test': {s: {k: round(float(ll(g.y, g[k]).mean()), 5) for k in ('mkt', 'c1', 'blend')} | {'n': int(len(g))}
                        for s, g in test.groupby('stat')}}
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[3], 'w'), indent=1)
j.to_pickle(sys.argv[3].replace('.json', '.pkl'))
