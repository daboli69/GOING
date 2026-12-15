"""C1-NFL (PREREG.md): opportunity x efficiency means, negative binomial or discretized normal distributions."""
import numpy as np, pandas as pd
from scipy.special import gammaln
from scipy.stats import norm
from scipy.optimize import minimize
STATS = {'rec': 'receptions', 'recyd': 'receiving_yards_c', 'ratt': 'carries', 'rushyd': 'rushing_yards_c', 'passyd': 'passing_yards_c'}
ELIG = {'rec': ('RB', 'WR', 'TE'), 'recyd': ('RB', 'WR', 'TE'), 'ratt': ('RB', 'WR', 'TE'), 'rushyd': ('RB', 'WR', 'TE'), 'passyd': ('QB',)}
RAW = ['targets', 'receptions', 'receiving_yards', 'carries', 'rushing_yards', 'attempts', 'passing_yards']

def decayed(d, decay, carry):
    """Per row: decayed sums of RAW and of games over earlier played games (carry-over across seasons), plus
    season-to-date sums, games this season and the last-4 means. Uses only games before the row."""
    n = len(d); K = len(RAW)
    S = np.zeros((n, K)); G = np.zeros(n); seas_sum = np.zeros((n, K)); seas_n = np.zeros(n); last4 = np.full((n, K), np.nan)
    vals = d[RAW].values.astype(float)
    for pid, idx in d.groupby('player_id', sort=False).indices.items():
        idx = np.sort(idx)
        s = np.zeros(K); g = 0.0; cur = None; ss = np.zeros(K); sn = 0; hist = []
        for i in idx:
            season = d.season.iat[i]
            if cur is not None and season != cur:
                s *= carry; g *= carry; ss[:] = 0; sn = 0; hist = []
            cur = season
            S[i] = s; G[i] = g; seas_sum[i] = ss; seas_n[i] = sn
            if hist: last4[i] = np.mean(hist[-4:], axis=0)
            v = vals[i]; s = s * decay + v; g = g * decay + 1; ss = ss + v; sn += 1; hist.append(v)
    return S, G, seas_sum, seas_n, last4

def priors(d):
    """Position means from fit seasons: opportunity per game and efficiency rates."""
    out = {}
    for g, x in d.groupby('group'):
        t = x[RAW].sum(); n = len(x)
        out[g] = {'tgt': t.targets / n, 'car': t.carries / n, 'att': t.attempts / n,
                  'cr': t.receptions / max(t.targets, 1), 'ypt': t.receiving_yards / max(t.targets, 1),
                  'ypc': t.rushing_yards / max(t.carries, 1), 'ypa': t.passing_yards / max(t.attempts, 1)}
    return out

def means(d, pri, sums, h):
    S, G, ss, sn, l4 = sums; k, a, b, e = h['k'], h['a'], h['b'], h['e']
    P = pd.DataFrame(index=d.index); pr = lambda key: d.group.map(lambda g: pri[g][key]).values
    col = {c: i for i, c in enumerate(RAW)}
    tgt = (S[:, col['targets']] + k * pr('tgt')) / (G + k)
    car = (S[:, col['carries']] + k * pr('car')) / (G + k)
    att = (S[:, col['attempts']] + k * pr('att')) / (G + k)
    cr = (S[:, col['receptions']] + a * pr('cr')) / (S[:, col['targets']] + a)
    ypt = (S[:, col['receiving_yards']] + a * pr('ypt')) / (S[:, col['targets']] + a)
    ypc = (S[:, col['rushing_yards']] + b * pr('ypc')) / (S[:, col['carries']] + b)
    ypa = (S[:, col['passing_yards']] + e * pr('ypa')) / (S[:, col['attempts']] + e)
    P['c1_rec'], P['c1_recyd'], P['c1_ratt'] = tgt * cr, tgt * ypt, car
    P['c1_rushyd'], P['c1_passyd'] = car * np.maximum(ypc, 0), att * ypa
    raw_of = {'rec': 'receptions', 'recyd': 'receiving_yards', 'ratt': 'carries', 'rushyd': 'rushing_yards', 'passyd': 'passing_yards'}
    for s, r in raw_of.items():
        P['b0_' + s] = np.where(sn > 0, ss[:, col[r]] / np.maximum(sn, 1), np.nan)
        P['b1_' + s] = l4[:, col[r]]
    for c in P.columns: P[c] = np.clip(P[c].astype(float), .05, None)
    P['n_season'] = sn
    return P

def nb_logpmf(y, mu, size):
    return gammaln(y + size) - gammaln(size) - gammaln(y + 1) + size * np.log(size / (size + mu)) + y * np.log(mu / (size + mu))

def fit_nb(y, mu):
    f = lambda c: -nb_logpmf(y, mu, np.exp(c[0] + c[1] * np.log(mu))).mean()
    return minimize(f, [0.5, 0.3], method='Nelder-Mead', options={'xatol': 1e-4, 'fatol': 1e-7, 'maxiter': 600}).x

def norm_logpmf(y, mu, sd):
    return np.log(np.maximum(norm.cdf(y + .5, mu, sd) - norm.cdf(y - .5, mu, sd), 1e-12))

def fit_norm(y, mu):
    f = lambda c: -norm_logpmf(y, mu, np.exp(c[0] + c[1] * np.log(mu))).mean()
    return minimize(f, [0.5, 0.5], method='Nelder-Mead', options={'xatol': 1e-4, 'fatol': 1e-7, 'maxiter': 600}).x

def logpmf(fam, y, mu, c):
    return nb_logpmf(y, mu, np.exp(c[0] + c[1] * np.log(mu))) if fam == 'nb' else norm_logpmf(y, mu, np.exp(c[0] + c[1] * np.log(mu)))

def sf(fam, line, mu, c):
    """P(Y > line) for a half-point or whole line."""
    k = np.floor(line)
    if fam == 'nb':
        from scipy.stats import nbinom
        size = np.exp(c[0] + c[1] * np.log(mu)); return nbinom.sf(k, size, size / (size + mu))
    return 1 - norm.cdf(k + .5, mu, np.exp(c[0] + c[1] * np.log(mu)))

def pmf_at(fam, k, mu, c):
    return np.exp(logpmf(fam, np.asarray(k, float), mu, c))
