import os
# Ensemble members, season-out stacking, and holdout tests against closing lines.
import json, numpy as np, math, sys, collections
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge, LinearRegression
from scipy.stats import norm
D = os.environ.get('CBB_DATA', '.cache/cbb-research/')
F = json.load(open(D + 'features.json'))
G = [f for f in F if f['done'] and f.get('p1') is not None and f['type'] != 99 and f['season'] >= 2020 and f['tv_s1'] is not None]
FF = ['efg', 'tov', 'orb', 'ftr', 'tpr']

def X(g):
    loc = 0 if g['neutral'] else 1
    v = [g['tv_s2'] - g['tv_s1'], g['tv_s2'] + g['tv_s1'], g['adj_s2'] - g['adj_s1'], g['adj_s2'] + g['adj_s1'], g['adj_poss'],
         g['elo2'] - g['elo1'], loc, g['o1'], g['d1'], g['o2'], g['d2'], g['t1t'], g['t2t'], min(g['gp1'], 30), min(g['gp2'], 30),
         g['rest2'] - g['rest1'], g['type'], int(g['prior1']) + int(g['prior2'])]
    for fn in FF:
        for s in ('1', '2'):
            v += [g[fn + s] if g[fn + s] is not None else np.nan, g['d_' + fn + s] if g['d_' + fn + s] is not None else np.nan]
    return v
Xa = np.array([X(g) for g in G], dtype=float)
season = np.array([g['season'] for g in G])
M = np.array([g['p2'] - g['p1'] for g in G], dtype=float)
T = np.array([g['p2'] + g['p1'] for g in G], dtype=float)
early = np.array([g['gp1'] + g['gp2'] < 12 for g in G])

def members(train, test):
    """Return member margin and total predictions for test rows, fitting only on train rows."""
    out_m, out_t = {}, {}
    out_m['torvik'] = Xa[test, 0]; out_t['torvik'] = Xa[test, 1]
    # adjusted efficiency and Elo get a linear rescale fitted on train (bias, slope)
    for name, cm, ct in (('adj', 2, 3),):
        a = LinearRegression().fit(Xa[train][:, [cm]], M[train]); out_m[name] = a.predict(Xa[test][:, [cm]])
        b = LinearRegression().fit(Xa[train][:, [ct]], T[train]); out_t[name] = b.predict(Xa[test][:, [ct]])
    e = LinearRegression().fit(Xa[train][:, [5, 6]], M[train]); out_m['elo'] = e.predict(Xa[test][:, [5, 6]])
    gm = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=80, l2_regularization=1.0, random_state=1)
    gm.fit(Xa[train], M[train]); out_m['gbm'] = gm.predict(Xa[test])
    gt = HistGradientBoostingRegressor(max_iter=300, learning_rate=0.05, max_leaf_nodes=15, min_samples_leaf=80, l2_regularization=1.0, random_state=1)
    gt.fit(Xa[train], T[train]); out_t['gbm'] = gt.predict(Xa[test])
    return out_m, out_t

def stack_fit(seasons):
    """Season-out member predictions over the given seasons, then non-negative-ish linear stack."""
    pm, pt, idx = collections.defaultdict(list), collections.defaultdict(list), []
    for s in seasons:
        tr = np.isin(season, [x for x in seasons if x != s]) ; te = season == s
        a, b = members(tr, te)
        for k in a: pm[k].append(a[k])
        for k in b: pt[k].append(b[k])
        idx.append(np.where(te)[0])
    idx = np.concatenate(idx)
    Pm = np.c_[[np.concatenate(pm[k]) for k in sorted(pm)]].T
    Pt = np.c_[[np.concatenate(pt[k]) for k in sorted(pt)]].T
    E = early[idx][:, None].astype(float)
    sm = LinearRegression().fit(np.c_[Pm, Pm * E], M[idx]); st = LinearRegression().fit(np.c_[Pt, Pt * E], T[idx])
    resid = M[idx] - sm.predict(np.c_[Pm, Pm * E])
    return sm, st, sorted(pm), sorted(pt), float(np.std(resid))

def run(test_season):
    train_seasons = sorted({s for s in season if s < test_season})
    sm, st, km, kt, sd = stack_fit(train_seasons)
    tr = np.isin(season, train_seasons); te = season == test_season
    a, b = members(tr, te)
    Pm = np.c_[[a[k] for k in km]].T; Pt = np.c_[[b[k] for k in kt]].T
    E = early[te][:, None].astype(float)
    a['ensemble'] = sm.predict(np.c_[Pm, Pm * E]); b['ensemble'] = st.predict(np.c_[Pt, Pt * E])
    print(f'\n=== test {test_season}: trained on {train_seasons}  games {te.sum()}  margin sd {sd:.2f}')
    print('stack margin weights', dict(zip(km + [k + '*early' for k in km], np.round(sm.coef_, 3))), 'int', round(sm.intercept_, 2))
    print('stack total weights', dict(zip(kt + [k + '*early' for k in kt], np.round(st.coef_, 3))), 'int', round(st.intercept_, 2))
    rows = np.where(te)[0]
    mk = [G[i].get('mkt') for i in rows]
    ok = np.array([m is not None and m['prov'] != 'accuscore' and m['spread2'] is not None for m in mk])
    okt = np.array([m is not None and m['prov'] != 'accuscore' and m['total'] is not None for m in mk])
    r = lambda p, y, msk: math.sqrt(np.mean((y[msk] - p[msk]) ** 2))
    ms = np.array([-m['spread2'] if o else np.nan for m, o in zip(mk, ok)])
    mt = np.array([m['total'] if o else np.nan for m, o in zip(mk, okt)])
    y, yt = M[te], T[te]
    print('margin RMSE (games with lines)   market %.3f' % r(ms, y, ok), ' '.join('%s %.3f' % (k, r(a[k], y, ok)) for k in a),
          '| early market %.3f ens %.3f' % (r(ms, y, ok & early[te]), r(a['ensemble'], y, ok & early[te])))
    print('total RMSE (games with lines)    market %.3f' % r(mt, yt, okt), ' '.join('%s %.3f' % (k, r(b[k], yt, okt)) for k in b))
    # winner: probability from margin with normal sd
    p = norm.cdf(a['ensemble'] / sd); win = (y > 0).astype(float)
    def ll(q, msk): q = np.clip(q[msk], 1e-4, 1 - 1e-4); return -np.mean(win[msk] * np.log(q) + (1 - win[msk]) * np.log(1 - q))
    def dv(m):
        if not m or m.get('ml1') is None or m.get('ml2') is None: return np.nan
        f = lambda x: 100 / (x + 100) if x > 0 else -x / (-x + 100)
        a1, a2 = f(m['ml1']), f(m['ml2']); return a2 / (a1 + a2)
    pm = np.array([dv(m) for m in mk]); okm = ~np.isnan(pm)
    tvp = norm.cdf(a['torvik'] / sd)
    print('winner log loss (games with ML)   market %.4f ensemble %.4f torvik %.4f  n %d | accuracy market %.3f ensemble %.3f' %
          (ll(pm, okm), ll(p, okm), ll(tvp, okm), okm.sum(), np.mean((pm[okm] > .5) == win[okm].astype(bool)), np.mean((p[okm] > .5) == win[okm].astype(bool))))
    # ATS / OU at the closing line, -110 unless prices recorded
    for thr in (1, 2, 3, 4, 5):
        gap = a['ensemble'] - ms; pick = np.sign(gap); res = np.sign(y - ms)
        sel = ok & (np.abs(gap) >= thr) & (res != 0)
        w = (pick[sel] == res[sel]).mean() if sel.sum() else np.nan
        gapt = b['ensemble'] - mt; pk = np.sign(gapt); rt_ = np.sign(yt - mt); st_ = okt & (np.abs(gapt) >= thr) & (rt_ != 0)
        wt = (pk[st_] == rt_[st_]).mean() if st_.sum() else np.nan
        print(f'gap>={thr}: ATS {w:.3f} of {sel.sum()}  | O/U {wt:.3f} of {st_.sum()}   (break-even at -110 is 0.524)')
    # opening lines: bet the model side at the open, graded at the open; also how often the line moved toward the model
    def open2(m):
        if not m or m.get('open_spread') is None or not m.get('spread_home'): return np.nan
        sg = 1 if m['spread2'] == m['spread_home'] else -1
        return -m['open_spread'] * sg
    mo = np.array([open2(m) for m in mk]); oko = ~np.isnan(mo)
    for thr in (2, 3, 4):
        gap = a['ensemble'] - mo; sel = oko & (np.abs(gap) >= thr); res = np.sign(y - mo); sel &= res != 0
        mv = np.sign(ms - mo)
        tow = (mv[sel] == np.sign(gap[sel])).mean(); away = (mv[sel] == -np.sign(gap[sel])).mean()
        print(f'open gap>={thr}: ATS at open {(np.sign(gap[sel]) == res[sel]).mean():.3f} of {sel.sum()} | close moved toward model {tow:.2f}, away {away:.2f}')
    # market blend for winners: logistic on market logit + ensemble logit, fitted on the first half of the test season, scored on the second half
    from sklearn.linear_model import LogisticRegression
    lg = lambda q: np.log(np.clip(q,1e-4,1-1e-4) / (1 - np.clip(q,1e-4,1-1e-4)))
    h = np.arange(okm.sum()) < okm.sum() // 2
    Z = np.c_[lg(pm[okm]), lg(p[okm])]; yy = win[okm]
    bl = LogisticRegression(C=100).fit(Z[h], yy[h]); q = bl.predict_proba(Z[~h])[:, 1]
    L = lambda q, y: -np.mean(y * np.log(np.clip(q,1e-4,1)) + (1 - y) * np.log(np.clip(1 - q,1e-4,1)))
    print('blend second half: market %.4f blend %.4f  weights %s' % (L(pm[okm][~h], yy[~h]), L(q, yy[~h]), np.round(bl.coef_, 3)))
    return dict(a=a, b=b, sd=sd, rows=rows, ms=ms, mt=mt, ok=ok, okt=okt, pm=pm, sm=sm, st=st, km=km, kt=kt)

if __name__ == '__main__':
    for s in [int(x) for x in sys.argv[1:]] or [2026, 2027]:
        run(s)
