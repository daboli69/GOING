"""Forward tests F1-F4 (PREREG.md). Scores DraftKings two-sided main lines from START onward with the frozen model and
recalibration map. Usage: python3 -I forward.py PG.pkl LEGS_DIR OUT.json [START=2026-12-15]
PG.pkl: research/nba-opportunity/build_dataset.py output including the forward games."""
import sys, os, json, glob, numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'nba-opportunity'))
from model import prep, priors, project, nb_sf, STATS
START = sys.argv[4] if len(sys.argv) > 4 else '2026-12-15'
d = prep(pd.read_pickle(sys.argv[1])).reset_index(drop=True)
h = json.load(open(os.path.join(HERE, '..', 'nba-opportunity', 'frozen.json')))
P = project(d, priors(d[d.season <= 2024]), h)          # projections use only games before each row's date
cfit = json.load(open(os.path.join(HERE, '..', 'nba-opportunity', 'test_c_results.json')))['fit']
fmap = json.load(open(os.path.join(HERE, 'walkforward_results.json')))['frozen_map']
size = lambda s, m: float(np.exp(cfit[s]['nb_var'][0] + cfit[s]['nb_var'][1] * np.log(max(m, .05))))
key = {'Points': 'pts', 'Rebounds': 'reb', 'Assists': 'ast', 'Threes': 'tpm'}
legs = [r for f in sorted(glob.glob(sys.argv[2] + '/parlay-legs-*.json')) if not f.endswith('-index.json') for r in json.load(open(f))]
L = pd.DataFrame([r for r in legs if r.get('provider') == 'DraftKings' and not r.get('alternate')])
L['price'] = pd.to_numeric(L.price, errors='coerce'); L = L[(L.capturedAt < L.tip) & (L.date >= START)]
ov = L[L.side == 'Over'].set_index(['game', 'player', 'stat', 'line']); un = L[L.side == 'Under'].set_index(['game', 'player', 'stat', 'line'])
j = ov[['date', 'price', 'result']].join(un[['price']], rsuffix='_u', how='inner').reset_index()
j = j[j.result.isin(['won', 'lost']) & j.stat.isin(key)]
imp = lambda a: np.where(a < 0, -a / (-a + 100), 100 / (a + 100)); amer = lambda a: np.where(a < 0, 100 / -a, a / 100)
po, pu = imp(j.price.values), imp(j.price_u.values); j['mkt'] = po / (po + pu); j['y'] = (j.result == 'won').astype(int)
row = pd.Series(np.arange(len(d)), index=d.set_index(['gid', 'pid']).index)
j['r'] = [row.get((g, p), -1) for g, p in zip(j.game.astype(str), j.player.astype(str))]
j = j[j.r >= 0].copy(); j['s'] = j.stat.map(key)
mu = np.array([P.iloc[r][f'c1_{s}'] for r, s in zip(j.r, j.s)])
raw = np.array([float(nb_sf(l, m, size(s, m))) for l, m, s in zip(j.line, mu, j.s)]).clip(.01, .99)
lg = lambda p: np.log(p / (1 - p))
j['cal'] = [1 / (1 + np.exp(-(fmap[st]['a'] + fmap[st]['b'] * lg(p)))) for st, p in zip(j.stat, raw)]
j = j.reset_index(drop=True)
out = {'start': START, 'lines': int(len(j)), 'slates': int(j.date.nunique())}
if len(j) and out['slates'] >= 2:
    rng = np.random.default_rng(20261215)
    ud, inv = np.unique(j.date.values, return_inverse=True); by = [np.flatnonzero(inv == i) for i in range(len(ud))]
    boots = [np.concatenate([by[i] for i in rng.integers(0, len(ud), len(ud))]) for _ in range(2000)]
    ci = lambda v: [round(float(x), 4) for x in np.percentile(v, [2.5, 97.5])]
    ll = lambda y, p: -(y * np.log(p) + (1 - y) * np.log(1 - p))
    def slope(y, p):
        x = lg(np.clip(p, .001, .999)); a, b = 0., 1.
        for _ in range(30):
            q = 1 / (1 + np.exp(-(a + b * x))); w = q * (1 - q)
            H = np.array([[w.sum(), (w * x).sum()], [(w * x).sum(), (w * x * x).sum()]])
            a, b = np.array([a, b]) - np.linalg.solve(H, np.array([np.sum(q - y), np.sum((q - y) * x)]))
        return b
    diff = (ll(j.y, j.cal) - ll(j.y, j.mkt)).values
    f1 = ci([diff[b].mean() for b in boots])
    f2 = ci([slope(j.y.values[b], j.cal.values[b]) for b in boots[:500]])
    f4 = ci([slope(j.y.values[b], j.mkt.values[b]) for b in boots[:500]])
    pa_o, pa_u = amer(j.price.values), amer(j.price_u.values)
    eo, eu = j.cal * (1 + pa_o) - 1, (1 - j.cal) * (1 + pa_u) - 1
    over = (eo >= eu).values; ev = np.where(over, eo, eu); won = np.where(over, j.y == 1, j.y == 0)
    prof = np.where(won, np.where(over, pa_o, pa_u), -1.0)
    f3 = {}
    for th in (.02, .05):
        m = ev >= th
        f3[str(th)] = {'bets': int(m.sum()), 'roi': round(float(prof[m].mean()), 4) if m.any() else None,
                       'interval': ci([prof[b][m[b]].mean() for b in boots[:1000] if m[b].any()]) if m.sum() > 1 else None}
    ready = out['slates'] >= 30
    out.update({'ready': ready,
        'F1': {'model_minus_market': round(float(diff.mean()), 5), 'interval': f1, 'pass': ready and f1[1] < 0},
        'F2': {'slope': round(float(slope(j.y.values, j.cal.values)), 3), 'interval': f2, 'pass': ready and f2[0] <= 1 <= f2[1]},
        'F3': {k: {**v, 'pass': ready and v['bets'] >= 500 and v['interval'] is not None and v['interval'][0] > 0} for k, v in f3.items()},
        'F4': {'slope': round(float(slope(j.y.values, j.mkt.values)), 3), 'interval': f4, 'pass': ready and f4[0] > 1}})
print(json.dumps(out, indent=1)); json.dump(out, open(sys.argv[3], 'w'), indent=1)
