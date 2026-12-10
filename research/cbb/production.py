import os
# Fit the production ensemble on seasons 2020-2026 and export everything the site needs as JSON:
# member rescales, gradient-boosted trees, stack weights, margin spread, and the season-start seed.
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import json, numpy as np, io, contextlib
import models
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import HistGradientBoostingRegressor
D = os.environ.get('CBB_DATA', '.cache/cbb-research/')
seasons = list(range(2020, 2027))
with contextlib.redirect_stdout(io.StringIO()):
    sm, st, km, kt, sd = models.stack_fit(seasons)
tr = np.isin(models.season, seasons)
Xa, M, T = models.Xa, models.M, models.T

def lin(cols, y):
    r = LinearRegression().fit(Xa[tr][:, cols], y[tr]); return dict(cols=cols, coef=[float(c) for c in r.coef_], b=float(r.intercept_))

def gbm(y):
    g = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=80, l2_regularization=1.0, random_state=1)
    g.fit(Xa[tr], y[tr])
    trees = []
    for (p,) in g._predictors:
        N = p.nodes
        trees.append([[int(n['feature_idx']), float(n['num_threshold']), int(n['missing_go_to_left']), int(n['left']), int(n['right']), int(n['is_leaf']), float(n['value'])] for n in N])
    return g, dict(base=float(np.ravel(g._baseline_prediction)[0]), trees=trees)

gm, gm_j = gbm(M); gt, gt_j = gbm(T)
# check tree export reproduces sklearn
def tree_pred(j, x):
    s = j['base']
    for t in j['trees']:
        k = 0
        while not t[k][5]:
            f, thr, ml, l, r = t[k][0], t[k][1], t[k][2], t[k][3], t[k][4]
            v = x[f]
            k = (l if ml else r) if np.isnan(v) else (l if v <= thr else r)
        s += t[k][6]
    return s
chk = np.where(models.season == 2027)[0][:200]
err = max(abs(tree_pred(gm_j, Xa[i]) - gm.predict(Xa[i:i + 1])[0]) for i in chk)
print('tree export max error', err)
model = dict(
    version=1, trained='2019-20 to 2025-26 seasons', sd=sd,
    members_margin=km, members_total=kt,
    adj_margin=lin([2], M), adj_total=lin([3], T), elo_margin=lin([5, 6], M),
    stack_margin=dict(coef=[float(c) for c in sm.coef_], b=float(sm.intercept_)),
    stack_total=dict(coef=[float(c) for c in st.coef_], b=float(st.intercept_)),
    gbm_margin=gm_j, gbm_total=gt_j,
    seed=json.load(open(D + 'seed.json')))
json.dump(model, open(D + 'cbb-model.json', 'w'), separators=(',', ':'))
# reference predictions for the JS port check: 2027 games with features
ref = []
with contextlib.redirect_stdout(io.StringIO()):
    R = models.run(2027)
for k, i in enumerate(R['rows'][:400]):
    g = models.G[i]
    ref.append(dict(date=g['date'], t1=g['t1'], t2=g['t2'], x=[None if np.isnan(v) else float(v) for v in Xa[i]],
                    margin=float(R['a']['ensemble'][k]), total=float(R['b']['ensemble'][k])))
json.dump(ref, open(D + 'ref2027.json', 'w'))
print('members', km, kt, 'sd', round(sd, 3), 'size', len(json.dumps(model)) // 1024, 'KB')
