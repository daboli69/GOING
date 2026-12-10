import os
# Point-in-time features for each game: every value uses only games completed before that game's date.
import json, math, collections, numpy as np, sys
D = os.environ.get('CBB_DATA', '.cache/cbb-research/')
games = json.load(open(D + 'games.json'))
P = dict(hca=3.5, half=120.0, prior_games=3.0, carry=0.8, elo_k=38.0, elo_home=95.0, elo_carry=0.7, shrink=8.0)
if len(sys.argv) > 1:
    P.update(json.loads(sys.argv[1]))

def solve(rows, teams, prior_o, prior_d, prior_t, mu, tmu, prior_w):
    """rows: (i, j, loc_i, eff_i, eff_j, poss, w) with loc_i=+1 if i home, -1 away, 0 neutral.
    Fits eff_i = mu + o_i - d_j + hca*loc_i and poss = tmu + t_i + t_j by alternating weighted means with priors."""
    n = len(teams)
    o = prior_o.copy(); d = prior_d.copy(); t = prior_t.copy()
    if not rows:
        return o, d, t, mu, tmu
    R = np.array(rows, dtype=float)
    I = R[:, 0].astype(int); J = R[:, 1].astype(int); loc = R[:, 2]; ei = R[:, 3]; ej = R[:, 4]; ps = R[:, 5]; w = R[:, 6]
    h = P['hca'] * 100 / 68 / 2  # half of points-scale home edge in efficiency units, applied to each side
    mu = np.average(np.r_[ei, ej], weights=np.r_[w, w])
    tmu = np.average(ps, weights=w)
    W = np.bincount(I, w, n) + np.bincount(J, w, n)
    for _ in range(25):
        # offense of i from games where i scored ei against defense j (and j scored ej against i's defense)
        ro = np.bincount(I, w * (ei - mu + d[J] - h * loc), n) + np.bincount(J, w * (ej - mu + d[I] + h * loc), n)
        o = (ro + prior_w * prior_o) / (W + prior_w)
        rd = np.bincount(I, w * (mu + o[J] - h * loc - ej), n) + np.bincount(J, w * (mu + o[I] + h * loc - ei), n)
        d = (rd + prior_w * prior_d) / (W + prior_w)
        rt = np.bincount(I, w * (ps - tmu - t[J]), n) + np.bincount(J, w * (ps - tmu - t[I]), n)
        t = (rt + prior_w * prior_t) / (W + prior_w)
    return o, d, t, mu, tmu

by_season = collections.defaultdict(list)
for g in games:
    by_season[g['season']].append(g)
FF = ['efg', 'tov', 'orb', 'ftr', 'tpr']

def ff(b, ob):
    fgm, fga, tpm, tpa, ftm, fta, oreb, dreb = b[:8]; tov = b[12]
    poss = fga - oreb + tov + 0.475 * fta
    return dict(efg=(fgm + 0.5 * tpm) / max(fga, 1), tov=tov / max(poss, 1), orb=oreb / max(oreb + ob[7], 1),
                ftr=fta / max(fga, 1), tpr=tpa / max(fga, 1))

out = []
last_final = {}  # team -> (o, d, t) end of previous season, relative to league mean
elo = {}
for season in sorted(by_season):
    if season == max(by_season):
        json.dump(dict(season=season, P=P, last_final={k: [round(float(x), 4) for x in v] for k, v in last_final.items()}, elo={k: round(v, 3) for k, v in elo.items()}), open(D + 'seed.json', 'w'))
    G = sorted(by_season[season], key=lambda g: g['date'])
    names = sorted({g['t1'] for g in G} | {g['t2'] for g in G})
    idx = {n: i for i, n in enumerate(names)}
    n = len(names)
    po = np.array([last_final.get(k, (0, 0, 0))[0] * P['carry'] for k in names])
    pd_ = np.array([last_final.get(k, (0, 0, 0))[1] * P['carry'] for k in names])
    pt = np.array([last_final.get(k, (0, 0, 0))[2] * P['carry'] for k in names])
    has_prior = np.array([k in last_final for k in names])
    # new-to-data teams (non-D1) start low
    po[~has_prior] = -8; pd_[~has_prior] = -8
    for k in names:
        elo[k] = 1500 + (elo.get(k, 1350) - 1500) * P['elo_carry'] if k in elo else 1350
    rows = []
    ffsum = {k: collections.defaultdict(float) for k in names}
    ffn = collections.Counter()
    gp = collections.Counter(); lastday = {}
    mu, tmu = 103.0, 68.0
    o, d, t = po.copy(), pd_.copy(), pt.copy()
    dates = sorted({g['date'] for g in G})
    day_games = collections.defaultdict(list)
    for g in G:
        day_games[g['date']].append(g)
    import datetime as dt
    for day in dates:
        D0 = dt.date.fromisoformat(day)
        if rows:
            R = [(i, j, l, ei, ej, ps, math.pow(0.5, (D0 - dd).days / P['half'])) for (i, j, l, ei, ej, ps, dd) in rows]
            o, d, t, mu, tmu = solve(R, names, po, pd_, pt, mu, tmu, P['prior_games'])
        lg = {f: np.mean([ffsum[k][f] / ffn[k] for k in names if ffn[k] > 3]) if any(ffn[k] > 3 for k in names) else None for f in FF + ['d_' + f for f in FF]}
        for g in day_games[day]:
            i, j = idx[g['t1']], idx[g['t2']]
            loc2 = 0 if g['neutral'] else 1  # team2 is home unless neutral
            h = P['hca'] * 100 / 68 / 2
            poss = tmu + t[i] + t[j]
            e1 = mu + o[i] - d[j] - h * loc2
            e2 = mu + o[j] - d[i] + h * loc2
            f = dict(season=season, date=day, t1=g['t1'], t2=g['t2'], neutral=g['neutral'], type=g['type'], done=g['done'],
                     adj_s1=e1 * poss / 100, adj_s2=e2 * poss / 100, adj_poss=poss,
                     o1=o[i], d1=d[i], o2=o[j], d2=d[j], t1t=t[i], t2t=t[j], gp1=gp[g['t1']], gp2=gp[g['t2']],
                     elo1=elo[g['t1']], elo2=elo[g['t2']],
                     rest1=min((D0 - lastday[g['t1']]).days, 7) if g['t1'] in lastday else 7,
                     rest2=min((D0 - lastday[g['t2']]).days, 7) if g['t2'] in lastday else 7,
                     prior1=bool(has_prior[i]), prior2=bool(has_prior[j]))
            for side, k in (('1', g['t1']), ('2', g['t2'])):
                for fn in FF + ['d_' + x for x in FF]:
                    base = lg[fn]
                    if base is None:
                        f[fn + side] = None
                    else:
                        f[fn + side] = (ffsum[k][fn] + P['shrink'] * base) / (ffn[k] + P['shrink'])
            tv = g.get('tv') or (g.get('tv_cur') if not g['done'] else None)
            f['tv_s1'] = tv['s1'] if tv else None; f['tv_s2'] = tv['s2'] if tv else None; f['tv_wp2'] = (g.get('tv') or {}).get('wp2')
            if g['done']:
                f.update(p1=g['p1'], p2=g['p2'], poss=g['poss'])
            out.append(f)
        # update with the day's results
        for g in day_games[day]:
            if not g['done'] or g.get('p1') is None or not g.get('poss'):
                continue
            i, j = idx[g['t1']], idx[g['t2']]
            loc2 = 0 if g['neutral'] else 1
            ps = g['poss']
            rows.append((j, i, loc2, g['p2'] / ps * 100, g['p1'] / ps * 100, ps, D0))
            # margin Elo
            e1, e2 = elo[g['t1']], elo[g['t2']]
            dr = e2 + P['elo_home'] * loc2 - e1
            exp2 = 1 / (1 + 10 ** (-dr / 400))
            mar = g['p2'] - g['p1']
            win2 = 1.0 if mar > 0 else 0.0
            mult = math.log(abs(mar) + 1) * 2.2 / ((dr if win2 else -dr) * 0.001 + 2.2)
            delta = P['elo_k'] * mult * (win2 - exp2)
            elo[g['t2']] += delta; elo[g['t1']] -= delta
            gp[g['t1']] += 1; gp[g['t2']] += 1
            lastday[g['t1']] = D0; lastday[g['t2']] = D0
            if g.get('b1') and g.get('b2'):
                for k, b, ob in ((g['t1'], g['b1'], g['b2']), (g['t2'], g['b2'], g['b1'])):
                    a = ff(b, ob); dd_ = ff(ob, b)
                    for fn in FF:
                        ffsum[k][fn] += a[fn]; ffsum[k]['d_' + fn] += dd_[fn]
                    ffn[k] += 1
    # end of season ratings become next season's prior (only teams with 10+ games)
    last_final = {k: (o[idx[k]], d[idx[k]], t[idx[k]]) for k in names if gp[k] >= 10}
    print(season, len(G), 'mu', round(mu, 1), 'tempo', round(tmu, 1), file=sys.stderr)
json.dump(out, open(D + 'features.json', 'w'))
print(len(out))
