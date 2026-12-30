"""FTN charting test (PREREG.md). Usage: python3 -I test.py RAW_DIR OUT.json [LEGS.json ...]
RAW_DIR holds nflverse files under their own names (stats_player_week, snap_counts, ftn_charting, play_by_play parquet, players)."""
import sys, os, json, glob, numpy as np, pandas as pd
from scipy.optimize import minimize
from scipy.special import gammaln, digamma
from scipy.stats import nbinom
H = os.path.dirname(os.path.abspath(__file__)); N = os.path.join(H, '..', 'nfl-opportunity'); sys.path.insert(0, N)
from model import decayed, priors, means
raw, OUT, legs = sys.argv[1], sys.argv[2], sys.argv[3:]
h = json.load(open(os.path.join(N, 'tune_results.json')))['chosen']
YR = range(2019, 2027)
S = ['attempts', 'passing_yards', 'carries', 'rushing_yards', 'receptions', 'targets', 'receiving_yards']
st = pd.concat([pd.read_csv(f'{raw}/stats_player_week_{y}.csv', usecols=['player_id', 'player_display_name', 'position', 'season', 'week', 'game_id', 'team'] + S, low_memory=False) for y in YR])
sn = pd.concat([pd.read_csv(f'{raw}/snap_counts_{y}.csv', usecols=['game_id', 'season', 'week', 'pfr_player_id', 'player', 'position', 'team', 'offense_snaps']) for y in YR])
pl = pd.read_csv(f'{raw}/players.csv', usecols=['gsis_id', 'pfr_id'], low_memory=False).dropna().drop_duplicates('pfr_id')
sn = sn[sn.offense_snaps > 0].merge(pl, left_on='pfr_player_id', right_on='pfr_id').rename(columns={'gsis_id': 'player_id', 'player': 'name'})
d = sn[['game_id', 'season', 'week', 'player_id', 'name', 'position', 'team']].merge(st.rename(columns={'player_display_name': 'name', 'position': 'position'}), on=['game_id', 'player_id'], how='outer', suffixes=('', '_s'))
for c in ('season', 'week', 'name', 'position', 'team'): d[c] = d[c].where(d[c].notna(), d[c + '_s'])
d[S] = d[S].fillna(0)
d['group'] = d.position.map(lambda p: p if p in ('QB', 'RB', 'WR', 'TE') else ('RB' if p == 'FB' else None))
d = d[d.group.notna()].drop_duplicates(['game_id', 'player_id']).sort_values(['season', 'week', 'game_id', 'player_id']).reset_index(drop=True)
d['opp'] = [a if t == b else b for t, a, b in zip(d.team, d.game_id.str.split('_').str[2], d.game_id.str.split('_').str[3])]
pri = priors(d[d.season.between(2019, 2023)]); P = means(d, pri, decayed(d, h['decay'], h['carry']), h)
d['c1_rec'], d['c1_yd'], d['n'] = P.c1_rec, P.c1_recyd, P.n_season

# targets with free play-by-play and FTN tags
T = []
for y in range(2022, 2027):
    p = pd.read_parquet(f'{raw}/play_by_play_{y}.parquet', columns=['game_id', 'play_id', 'season', 'week', 'posteam', 'defteam', 'pass_attempt', 'sack', 'receiver_player_id', 'complete_pass', 'air_yards', 'yards_after_catch', 'receiving_yards', 'cp', 'two_point_attempt'])
    f = pd.read_csv(f'{raw}/ftn_charting_{y}.csv', low_memory=False)
    T.append(p[(p.pass_attempt == 1) & (p.two_point_attempt != 1)].merge(f, left_on=['game_id', 'play_id'], right_on=['nflverse_game_id', 'nflverse_play_id'], how='left', suffixes=('', '_f')))
T = pd.concat(T, ignore_index=True)
num = lambda c: T[c].map({True: 1., False: 0., 'TRUE': 1., 'FALSE': 0.}).astype(float)
for a, b in dict(drop='is_drop', catchable='is_catchable_ball', contested='is_contested_ball', created='is_created_reception', screen='is_screen_pass', pa='is_play_action').items(): T[a] = num(b)
T['first'] = np.where(T.read_thrown.isna(), np.nan, (T.read_thrown.astype(str) == '1') * 1.)
T['blitz'] = np.where(T.n_blitzers.isna(), np.nan, (pd.to_numeric(T.n_blitzers, errors='coerce') > 0) * 1.)
T['cpoe'] = T.complete_pass - T.cp; T['rec_y'] = T.receiving_yards.fillna(0)
R = T[T.receiver_player_id.notna()].copy()
key = lambda q: q.catchable.astype(str) + q.contested.astype(str) + q.screen.astype(str) + pd.cut(q.air_yards, [-50, 0, 5, 10, 20, 90]).astype(str)
R['key'] = key(R); fit = R[R.season <= 2023].groupby('key').complete_pass.agg(['mean', 'size'])   # expected catch from the tags, learned on 2022-23
R['luck'] = R.complete_pass - R.key.map(fit['mean'].where(fit['size'] >= 30)).fillna(R.complete_pass.mean()); R.loc[R.catchable.isna(), 'luck'] = np.nan

def rate(tab, who, col, k, rows, by):
    """Decayed earlier-game average of `col` for each (row's `by`, season, week), shrunk with k plays toward the running mean before 2024."""
    g = tab[tab[col].notna()].groupby([who, 'season', 'week'])[col].agg(['sum', 'size']); base = float(tab[(tab.season <= 2023)][col].mean())
    hist = {}
    for (w, s, wk), a, b in zip(g.index, g['sum'], g['size']): hist.setdefault(w, []).append((s, wk, a, b))
    out = np.full(len(rows), base)
    for i, (w, s, wk) in enumerate(zip(rows[by], rows.season, rows.week)):
        A = B = 0.; cur = None
        for hs, hw, a, b in hist.get(w, ()):
            if (hs, hw) >= (s, wk): break
            if cur is not None and hs != cur: A *= h['carry']; B *= h['carry']
            cur = hs; A = A * h['decay'] + a; B = B * h['decay'] + b
        if cur is not None and cur != s: A *= h['carry']; B *= h['carry']
        out[i] = (A + k * base) / (B + k)
    return out
E = d[d.group.isin(['RB', 'WR', 'TE']) & (d.n >= 3) & (d.season >= 2022)].reset_index(drop=True)
R = R.rename(columns={'receiver_player_id': 'rid'})
R['g'] = R.rid.map(d.drop_duplicates('player_id', keep='last').set_index('player_id').group)
X = pd.DataFrame(index=E.index)
def player(col, k, only=None):   # shrink toward the position's own average
    out = np.zeros(len(E)); t = R if only is None else R[only]
    for g in ('RB', 'WR', 'TE'):
        m = (E.group == g).values; out[m] = rate(t[t.g == g], 'rid', col, k, E[m], 'player_id')
    return out
free = {'adot': player('air_yards', 20), 'yac': player('yards_after_catch', 20, R.complete_pass == 1), 'cpoe': player('cpoe', 40)}
tm = T.groupby(['posteam', 'season', 'week']).size().rename('v').reset_index().rename(columns={'posteam': 'w'}); free['team_att'] = rate(tm, 'w', 'v', 3, E, 'team')
for n, c in (('opp_catch', 'complete_pass'), ('opp_yds', 'rec_y')): free[n] = rate(R, 'defteam', c, 60, E, 'opp')
ftn = {c: player(c, 30) for c in ('drop', 'catchable', 'contested', 'created', 'first', 'screen', 'pa', 'luck')}
ftn['qb_catchable'] = rate(R, 'posteam', 'catchable', 60, E, 'team')
for c in ('catchable', 'contested'): ftn['opp_' + c] = rate(R, 'defteam', c, 60, E, 'opp')
ftn['opp_blitz'] = rate(T, 'defteam', 'blitz', 60, E, 'opp')
def design(stat, cols):
    tr = (E.season <= 2023).values; lm = np.log(np.clip(E['c1_' + stat], .05, None)).values; A = [np.ones(len(E)), lm]
    for g in ('RB', 'TE'): m = (E.group == g).values * 1.; A += [m, m * lm]
    n0 = len(A)
    for c in cols: v = {**free, **ftn}[c]; A.append((v - v[tr].mean()) / v[tr].std())
    return np.column_stack(A), n0
def loss(y, mu, c): k = np.exp(c[0] + c[1] * np.log(mu)); return -(gammaln(y + k) - gammaln(k) - gammaln(y + 1) + k * np.log(k / (k + mu)) + y * np.log(mu / (k + mu)))
def fitnb(A, y, n0, pen):
    p = A.shape[1]; w = np.r_[np.zeros(n0), np.full(p - n0, pen)]
    def f(t):
        b, c = t[:p], t[p:]; eta = np.clip(A @ b, -6, 7); mu = np.exp(eta); k = np.exp(c[0] + c[1] * eta)
        L = -(gammaln(y + k) - gammaln(k) - gammaln(y + 1) + k * np.log(k / (k + mu)) + y * np.log(mu / (k + mu)))
        dk = -(digamma(y + k) - digamma(k) + np.log(k / (k + mu)) + 1 - (k + y) / (k + mu)) * k; de = -(y - mu) * k / (k + mu)
        return L.mean() + (w * b * b).sum(), np.r_[A.T @ (de + dk * c[1]) / len(y) + 2 * w * b, dk.mean(), (dk * eta).mean()]
    t0 = np.zeros(p + 2); t0[1] = 1; t0[p] = .5
    r = minimize(f, t0, jac=True, method='L-BFGS-B', options={'maxiter': 800}); return r.x[:p], r.x[p:]
Y = {'rec': E.receptions.values, 'yd': E.receiving_yards.clip(lower=0).round().values}
sets = {'M0': [], 'M1': list(free), 'M2': list(free) + list(ftn), 'M1+luck': list(free) + ['luck']}
fit1, val, fit2, test = (E.season <= 2023).values, (E.season == 2024).values, (E.season <= 2024).values, (E.season >= 2025).values
wk = (E.season * 100 + E.week).values; rng = np.random.default_rng(20261229)
def gap(x, m):
    s = pd.Series(x[m]).groupby(wk[m]).agg(['sum', 'size']).values; b = s[rng.integers(0, len(s), (4000, len(s)))].sum(1); b = b[:, 0] / b[:, 1]
    return dict(mean=round(float(x[m].mean()), 5), lo=round(float(np.percentile(b, 2.5)), 5), hi=round(float(np.percentile(b, 97.5)), 5), p=round(float(min(1, 2 * min((b >= 0).mean(), (b <= 0).mean()))), 4))
out = {'rows': {str(k): int(v) for k, v in E.season.value_counts().sort_index().items()}, 'stats': {}}; MU = {}; C = {}
for s in ('rec', 'yd'):
    L = {}; o = {'penalty': {}, 'validation2024': {}}
    for m, cols in sets.items():
        A, n0 = design(s, cols); best = None
        for pen in ([0] if m == 'M0' else [1e-4, 1e-3, 3e-3, 1e-2, 3e-2, .1, 1]):
            b, c = fitnb(A[fit1], Y[s][fit1], n0, pen); v = loss(Y[s][val], np.exp(A[val] @ b), c).mean()
            if best is None or v < best[0]: best = (v, pen)
        o['penalty'][m] = best[1]; o['validation2024'][m] = round(float(best[0]), 5)
        b, c = fitnb(A[fit2], Y[s][fit2], n0, best[1]); mu = np.exp(A @ b); MU[s, m] = mu; C[s, m] = c; L[m] = loss(Y[s], mu, c)
        if m == 'M2': o['weights'] = {k: round(float(x), 4) for k, x in zip(cols, b[n0:])}
    o['test_n'] = int(test.sum()); o['test_loss'] = {m: round(float(x[test].mean()), 5) for m, x in L.items()}
    o['mean_abs_error'] = {m: round(float(np.abs(Y[s] - MU[s, m])[test].mean()), 4) for m in sets}
    for a, b in (('M2', 'M1'), ('M1', 'M0'), ('M1+luck', 'M1')):
        o[f'{a} minus {b}'] = {**gap(L[a] - L[b], test), **{str(y): round(float((L[a] - L[b])[(E.season == y).values].mean()), 5) for y in (2025, 2026)}}
    out['stats'][s] = o
if legs:
    J = pd.DataFrame([r for f in legs for r in json.load(open(f))]); out['legs_seen'] = len(J); J.to_pickle(OUT + '.legs.pkl')
pd.to_pickle((E, MU, C), OUT + '.pkl'); json.dump(out, open(OUT, 'w'), indent=1); print(json.dumps(out, indent=1))
