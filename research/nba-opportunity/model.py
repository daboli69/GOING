"""Pregame NBA projections. Every prediction for a game uses only that player's earlier games.
Opportunity model (C1): minutes x per-minute attempt/event rates x shrunk conversion rates.
Baselines: season average to date (B0), last-10 average (B1)."""
import numpy as np, pandas as pd

STATS = ['pts','reb','ast','tpm']
# per-minute event columns used by C1
EV = ['p2a','p3a','fta','oreb','dreb','ast','p2m','p3m','ftm']

def prep(d):
    d = d.copy()
    d['p3a'] = d.tpa; d['p3m'] = d.tpm
    d['p2a'] = d.fga - d.tpa; d['p2m'] = d.fgm - d.tpm
    d['g'] = d.pos.fillna('G').str[0].map({'G':'G','F':'F','C':'C'}).fillna('F')
    return d

def priors(fit):
    """Per-minute rates by position group and league conversion rates, from the fit seasons only."""
    p = fit[fit.played]
    by = p.groupby('g')[EV + ['min']].sum()
    rate = by[EV].div(by['min'], axis=0)
    lg = p[EV].sum()
    conv = {'p2': lg.p2m/lg.p2a, 'p3': lg.p3m/lg.p3a, 'ft': lg.ftm/lg.fta}
    mins = p.groupby('g')['min'].mean()
    return rate, conv, mins

def project(d, pri, h):
    """h: hyperparameters. Returns frame of pregame means per stat for C1, B0, B1 plus history counts."""
    rate, conv, mins = pri
    dec, dec_min, k, a2, a3, aft, carry = (h['decay'], h['decay_min'], h['k'], h['a2'], h['a3'], h['aft'], h['carry'])
    out = np.full((len(d), 4*3 + 2 + 5), np.nan)   # C1 x4, B0 x4, B1 x4, n_season, n_all, M, p2, p3, pf, exp_pts_given_opps
    order = d.sort_values(['pid','date','gid']).index.values
    pid = d.pid.values; season = d.season.values; played = d.played.values; g = d.g.values
    evv = d[EV].values.astype(float); mn = d['min'].values.astype(float); st = d[STATS].values.astype(float)
    i = 0; n = len(order)
    while i < n:
        j = i
        while j < n and pid[order[j]] == pid[order[i]]: j += 1
        if j == i: raise ValueError('missing player id in projection input')
        S = np.zeros(len(EV)); Smin = 0.0; Mw = 0.0; Mx = 0.0; last_season = None; nall = 0
        hist = []   # this season's played stat rows
        for t in order[i:j]:
            if season[t] != last_season:
                if last_season is not None:
                    S *= carry; Smin *= carry; Mw *= carry; Mx *= carry
                hist = []; last_season = season[t]
            if Mw > 0 and len(hist) > 0:
                M = Mx / Mw
                r = (S + k * rate.loc[g[t]].values) / (Smin + k)          # per-minute events
                p2 = (S[6] + a2*conv['p2']) / (S[0] + a2)
                p3 = (S[7] + a3*conv['p3']) / (S[1] + a3)
                pf = (S[8] + aft*conv['ft']) / (S[2] + aft)
                pts = M * (2*r[0]*p2 + 3*r[1]*p3 + r[2]*pf)
                out[t, 0:4] = [pts, M*(r[3]+r[4]), M*r[5], M*r[1]*p3]
                hs = np.array(hist)
                out[t, 4:8] = hs.mean(0)
                out[t, 8:12] = hs[-10:].mean(0)
                out[t, 12] = len(hist); out[t, 13] = nall
                out[t, 14:18] = [M, p2, p3, pf]
                out[t, 18] = 2*evv[t,0]*p2 + 3*evv[t,1]*p3 + evv[t,2]*pf   # this game's attempts at pregame make rates
            if played[t]:
                S = S*dec + evv[t]; Smin = Smin*dec + mn[t]
                Mw = Mw*dec_min + 1; Mx = Mx*dec_min + mn[t]
                hist.append(st[t]); nall += 1
        i = j
    cols = [f'{m}_{s}' for m in ('c1','b0','b1') for s in STATS] + ['n_season','n_all','m_proj','p2','p3','pf','xpts_opps']
    return pd.DataFrame(out, index=d.index, columns=cols)

def nb_logpmf(y, mu, size):
    from scipy.special import gammaln
    mu = np.maximum(mu, 1e-6)
    return (gammaln(y+size) - gammaln(size) - gammaln(y+1) + size*np.log(size/(size+mu)) + y*np.log(mu/(size+mu)))

def nb_sf(line, mu, size):
    """P(Y > line) for half-point lines under NB(mean mu, size)."""
    from scipy.stats import nbinom
    p = size/(size+mu)
    return nbinom.sf(np.floor(line), size, p)

def fit_size(y, mu):
    from scipy.optimize import minimize_scalar
    f = lambda ls: -nb_logpmf(y, mu, np.exp(ls)).mean()
    r = minimize_scalar(f, bounds=(-3, 8), method='bounded')
    return float(np.exp(r.x))
