"""FBS v2 model, replayed week by week: opponent-adjusted offense/defense ratings (ridge toward a preseason prior) on
non-garbage EPA per play, success rate, explosive rate, points per game and plays per game, then linear margin and total
models fitted on development seasons. Writes data/v2_rows.csv (one row per game with features and walk-forward
ratings) for tune.py / evaluate.py.
  python3 research/fbs-v2/model.py [halflife_weeks lambda]
"""
import os, sys
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, 'data')
METRICS = ['epa', 'succ', 'expl', 'points', 'pace']
FINALS = {}   # season -> end-of-season ratings (filled by run)


def fit(rows, teams, prior, lam, now, halflife):
    """Weighted ridge toward the prior: y = mu_m + o[off] + d[def] + h*(home) - h*(away). Returns per-metric (mu, h, o, d)."""
    idx = {t: i for i, t in enumerate(teams)}; T = len(teams)
    oi = rows['pos_team_id'].map(idx).values; di = rows['def_pos_team_id'].map(idx).values
    age = (now - rows['t']).dt.days.values / 7.0
    decay = 0.5 ** (age / halflife)
    out = {}
    for m in METRICS:
        y = rows[m].values.astype(float)
        w = decay * (rows['w_rate'].values if m in ('epa', 'succ', 'expl') else 1.0)
        n = len(y); P = 2 * T + 2
        X = np.zeros((n, P)); X[np.arange(n), oi] = 1; X[np.arange(n), T + di] = 1
        X[:, 2 * T] = 1; X[:, 2 * T + 1] = rows['is_home'].values - rows['is_away'].values
        b0 = np.zeros(P); b0[:T] = prior[m][0]; b0[T:2 * T] = prior[m][1]
        b0[2 * T] = prior[m][2]; b0[2 * T + 1] = prior[m][3]
        pen = np.concatenate([lam[m] * prior['strength'], lam[m] * prior['strength'], [1e-6, 1e-3]])
        r = y - X @ b0
        A = (X * w[:, None]).T @ X + np.diag(pen)
        delta = np.linalg.solve(A, (X * w[:, None]).T @ r)
        b = b0 + delta
        out[m] = (b[2 * T], b[2 * T + 1], dict(zip(teams, b[:T])), dict(zip(teams, b[T:2 * T])))
    return out


def make_prior(final, teams, season, rp, carry, rs):
    """Preseason prior: last season's final ratings times (a + b * returning production); unknown teams start at the
    10th percentile (FCS level). The first season has no prior (weak pull toward the mean)."""
    prior = {'strength': np.ones(len(teams))}
    for m in METRICS:
        if final is None:
            mu = rs[m].mean() if len(rs) else 0
            prior[m] = (np.zeros(len(teams)), np.zeros(len(teams)), mu, 0.0)
            continue
        mu, h, o, d = final[m]
        fcs_o = np.percentile(list(o.values()), 10); fcs_d = np.percentile(list(d.values()), 90)
        po, pd_ = [], []
        for t in teams:
            k = carry['a'] + carry['b'] * rp.get((season, t), 0.45)
            po.append(o[t] * k if t in o else fcs_o); pd_.append(d[t] * k if t in d else fcs_d)
        prior[m] = (np.array(po), np.array(pd_), mu, h)
    if final is None:
        prior['strength'] = np.full(len(teams), 0.3)
    return prior


def prior_ratings(prior, teams):
    return {m: (prior[m][2], prior[m][3], dict(zip(teams, prior[m][0])), dict(zip(teams, prior[m][1]))) for m in METRICS}


def features(R, home, away, home_field):
    row = {}
    for m in METRICS:
        mu, h, o, d = R[m]
        eh = mu + o.get(home, 0) + d.get(away, 0) + h * home_field
        ea = mu + o.get(away, 0) + d.get(home, 0) - h * home_field
        row[m + '_diff'] = eh - ea; row[m + '_sum'] = eh + ea
    return row


def run(halflife=6.0, lam_scale=1.0, carry=None, lag_days=0):
    games = pd.read_csv(os.path.join(DATA, 'games.csv'), dtype={'id': str, 'homeId': str, 'awayId': str})
    games['t'] = pd.to_datetime(games['start'], utc=True)
    tr = pd.read_csv(os.path.join(DATA, 'team_rows.csv'), dtype={'game_id': str, 'pos_team_id': str, 'def_pos_team_id': str})
    tr['t'] = pd.to_datetime(tr['t'], utc=True)
    ret = pd.read_csv(os.path.join(DATA, 'returning.csv'), dtype={'team': str})
    rp = {(s, t): v for s, t, v in zip(ret['season'], ret['team'], ret['rp'])}
    # Prior weights in "games' worth" per metric (scaled by lam_scale); the prior carries last season's final rating.
    base_lam = {'epa': 3.0, 'succ': 3.0, 'expl': 3.0, 'points': 3.0, 'pace': 3.0}
    lam = {m: v * lam_scale for m, v in base_lam.items()}
    carry = carry or {'a': 0.35, 'b': 0.6}   # prior = last rating * (a + b * returning production)
    out = []
    final = None
    for season in sorted(games['season'].unique()):
        gs = games[games['season'] == season]; rs = tr[tr['season'] == season]
        teams = sorted(set(rs['pos_team_id']) | set(rs['def_pos_team_id']) | set(gs['homeId']) | set(gs['awayId']))
        prior = make_prior(final, teams, season, rp, carry, rs)
        # Week blocks: refit before each block of games (Tuesday-to-Monday weeks).
        wk = ((gs['t'] - pd.Timedelta(days=1)).dt.tz_convert(None).dt.to_period('W-MON'))
        for block in sorted(wk.unique()):
            todo = gs[wk == block]
            now = todo['t'].min()
            past = rs[rs['t'] < now - pd.Timedelta(hours=6) - pd.Timedelta(days=lag_days)]
            R = fit(past, teams, prior, lam, now, halflife) if len(past) else prior_ratings(prior, teams)
            played = past['pos_team_id'].value_counts()
            for _, g in todo.iterrows():
                row = {'id': g['id'], 'season': season, 'post': g['post'], 'home_field': g['home_field'], 'margin': g['margin'], 'total': g['total'],
                       'closeSpread': g['closeSpread'], 'openSpread': g['openSpread'], 'closeTotal': g['closeTotal'], 'openTotal': g['openTotal'],
                       'aml': g['aml'], 'hml': g['hml'], 'n_h': played.get(g['homeId'], 0), 'n_a': played.get(g['awayId'], 0)}
                row.update(features(R, g['homeId'], g['awayId'], g['home_field']))
                out.append(row)
        # End of season: final ratings from every game of the season, for next season's prior.
        final = fit(rs, teams, prior, lam, rs['t'].max() + pd.Timedelta(days=1), halflife * 3)
        FINALS[season] = final
    df = pd.DataFrame(out)
    return df


if __name__ == '__main__':
    hl = float(sys.argv[1]) if len(sys.argv) > 1 else 6.0
    ls = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    df = run(hl, ls)
    df.to_csv(os.path.join(DATA, 'v2_rows.csv'), index=False)
    print(len(df), 'rows')
