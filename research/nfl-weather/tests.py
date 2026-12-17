"""Run tests W1-W4 from PREREG.md. Usage: python3 -I tests.py GAMES_WX_CSV GAMES_CSV WEEK_DIR OUT_JSON"""
import sys, json, numpy as np, pandas as pd
from scipy.stats import binom
wxcsv, games_csv, weeks, out = sys.argv[1:5]
rng = np.random.default_rng(20261217)
d = pd.read_csv(wxcsv)
d['total'] = d.home_score + d.away_score
d['diff'] = d.total - d.total_line
d = d[d.total_line.notna()]
d['era'] = np.where(d.season >= 2018, '2018-26', '2010-17')
d['fc_snowy'] = d.fc_snow | (d.fc_temp <= 34)
res = {}

def payout(odds):
    o = odds.fillna(-110)
    return np.where(o < 0, 100 / -o, o / 100)

def under(x):
    w, l = int((x['diff'] < 0).sum()), int((x['diff'] > 0).sum()); p = int((x['diff'] == 0).sum())
    units = float((np.where(x['diff'] < 0, payout(x.under_odds), 0) - (x['diff'] > 0)).sum())
    n = w + l
    pval = float(binom.sf(w - 1, n, .5238)) if n else None
    return dict(games=len(x), record=f'{w}-{l}-{p}', win=round(w / n, 3) if n else None, roi=round(units / len(x), 3) if len(x) else None,
                units=round(units, 1), p=round(pval, 4) if pval is not None else None, avg_vs_total=round(float(x['diff'].mean()), 2) if len(x) else None)

def boot_mean(v, n=2000):
    v = np.asarray(v, float); v = v[~np.isnan(v)]
    if len(v) < 5: return [None, None]
    s = rng.choice(v, (n, len(v))).mean(1)
    return [round(float(np.percentile(s, 2.5)), 2), round(float(np.percentile(s, 97.5)), 2)]

# W1
fr = d[d.fc_rain]
w1 = dict(all=under(fr), by_era={e: under(x) for e, x in fr.groupby('era')},
          thresholds={t: under(d[(d.fc_pop >= t) & ~d.fc_snowy]) for t in (30, 40, 50, 60, 70, 80, 90)},
          since_2026_week14=under(fr[(fr.season == 2026) & (fr.week >= 14)]))
w1['pass'] = bool(w1['all']['p'] is not None and w1['all']['p'] < .05 and w1['all']['roi'] > 0)
res['W1'] = w1

# W2 residual vs the line
conds = {'forecast_rain': d.fc_rain, 'forecast_wind_15_19': d.fc_wind.between(15, 20, inclusive='left'),
         'forecast_wind_20': d.fc_wind >= 20, 'forecast_cold_20': (d.fc_temp <= 20) & ~d.fc_snow,
         'forecast_snow': d.fc_snow,
         'clean_forecast': (d.fc_pop < 50) & (d.fc_wind < 15) & (d.fc_temp > 20) & ~d.fc_snow}
obs = {'observed_light_rain': (d.rain_mm > 0) & (d.rain_mm < 6) & ~d.snow, 'observed_heavy_rain': (d.rain_mm >= 6) & ~d.snow,
       'observed_wind_20': d.wind >= 20, 'observed_cold_20': (d.temp <= 20) & ~d.snow & ~(d.rain_mm > 0), 'observed_snow': d.snow}
w2 = {}
for k, m in {**conds, **obs}.items():
    x = d[m]
    w2[k] = dict(games=int(m.sum()), mean_vs_total=round(float(x['diff'].mean()), 2) if len(x) else None, ci=boot_mean(x['diff']),
                 line=round(float(x.total_line.mean()), 1) if len(x) else None, under=under(x))
    w2[k]['pass'] = bool(k in conds and k != 'clean_forecast' and w2[k]['ci'][0] is not None and (w2[k]['ci'][1] < 0 or w2[k]['ci'][0] > 0))
res['W2'] = w2

# W3 player multipliers from forecasts
S = ['passing_yards', 'rushing_yards', 'receiving_yards', 'receptions', 'passing_tds', 'rushing_tds', 'receiving_tds', 'fantasy_points_ppr']
p = pd.concat([pd.read_csv(f'{weeks}/week-{y}.csv', usecols=['player_id', 'position', 'season', 'week', 'game_id'] + S, low_memory=False)
               for y in range(2018, 2027)], ignore_index=True)
p = p[p.game_id.notna() & p.position.isin(['QB', 'RB', 'WR', 'TE'])]
p['tds'] = p.rushing_tds + p.receiving_tds
g = pd.read_csv(games_csv, low_memory=False)[['game_id', 'roof']]
p = p.merge(g, on='game_id', how='left').merge(d[['game_id', 'fc_rain', 'fc_pop', 'fc_wind', 'fc_temp', 'fc_snow', 'fc_snowy']], on='game_id', how='left')
for c in ('fc_rain', 'fc_snow', 'fc_snowy'): p[c] = p[c].fillna(False).astype(bool)
grp = p.groupby(['player_id', 'season'])
p['n'] = grp.game_id.transform('size')
p = p[p.n >= 5]
p['avg_ppr'] = (grp.fantasy_points_ppr.transform('sum') - p.fantasy_points_ppr) / (p.n - 1)
p = p[np.where(p.position == 'QB', p.avg_ppr >= 8, p.avg_ppr >= 5)]
grp = p.groupby(['player_id', 'season'])
STATS = ['fantasy_points_ppr', 'passing_yards', 'passing_tds', 'rushing_yards', 'receiving_yards', 'receptions', 'tds']
for s in STATS:
    p['exp_' + s] = (grp[s].transform('sum') - p[s]) / (grp[s].transform('size') - 1)
p['cond'] = None
dome = p.roof.isin(['dome', 'closed'])
has = p.fc_pop.notna() & ~dome
p.loc[has & (p.fc_pop < 50) & (p.fc_wind < 15) & (p.fc_temp > 20) & ~p.fc_snow, 'cond'] = 'clean'
p['c_rain'] = has & p.fc_rain
p['c_wind15'] = has & p.fc_wind.between(15, 20, inclusive='left')
p['c_wind20'] = has & (p.fc_wind >= 20)
p['c_cold20'] = has & (p.fc_temp <= 20) & ~p.fc_snow
p['c_snow'] = has & p.fc_snow
p['c_dome'] = dome
CELLS = {'QB': ['fantasy_points_ppr', 'passing_yards', 'passing_tds', 'rushing_yards'], 'RB': ['fantasy_points_ppr', 'rushing_yards', 'receiving_yards', 'receptions', 'tds'],
         'WR': ['fantasy_points_ppr', 'receiving_yards', 'receptions', 'tds'], 'TE': ['fantasy_points_ppr', 'receiving_yards', 'receptions', 'tds']}

def effect(x, base, s, B=2000):
    if len(x) < 30: return None
    def ratio(df): return df[s].sum() / df['exp_' + s].sum()
    est = ratio(x) / ratio(base) - 1
    xa = x.groupby('game_id')[[s, 'exp_' + s]].sum(); ba = base.groupby('game_id')[[s, 'exp_' + s]].sum()
    xv, bv = xa.values, ba.values
    ix = rng.integers(0, len(xv), (B, len(xv))); ib = rng.integers(0, len(bv), (B, len(bv)))
    xs = xv[ix].sum(1); bs = bv[ib].sum(1)
    sims = (xs[:, 0] / xs[:, 1]) / (bs[:, 0] / bs[:, 1]) - 1
    return dict(effect=round(float(est), 4), ci=[round(float(np.percentile(sims, 2.5)), 4), round(float(np.percentile(sims, 97.5)), 4)],
                rows=len(x), games=int(x.game_id.nunique()))

w3 = {}
for c in ('c_rain', 'c_wind15', 'c_wind20', 'c_cold20', 'c_snow', 'c_dome'):
    for pos, stats in CELLS.items():
        for s in stats:
            q = p[p.position == pos]
            base = q[q.cond == 'clean']; x = q[q[c]]
            e = effect(x, base, s)
            if e is None: continue
            halves = []
            for lo, hi in ((2018, 2022), (2023, 2026)):
                qh = q[q.season.between(lo, hi)]
                eh = effect(qh[qh[c]], qh[qh.cond == 'clean'], s, B=200)
                halves.append(eh['effect'] if eh else None)
            e['halves'] = halves
            e['pass'] = bool((e['ci'][0] > 0 or e['ci'][1] < 0) and None not in halves and np.sign(halves[0]) == np.sign(halves[1]) == np.sign(e['effect']))
            w3[f'{c[2:]}|{pos}|{s}'] = e
res['W3'] = w3
res['W4'] = dict(snow=w2['forecast_snow'], observed_snow=w2['observed_snow'])
res['meta'] = dict(games=len(d), seasons=[int(d.season.min()), int(d.season.max())], with_forecast=int(d.fc_pop.notna().sum()),
                   with_obs=int((d.obs_n > 0).sum()), player_rows=len(p), last_game=str(d.gameday.max()))
json.dump(res, open(out, 'w'), indent=1)
print(json.dumps(dict(W1=w1['all'], eras=w1['by_era'], W2={k: (v['games'], v['mean_vs_total'], v['ci'], v['pass']) for k, v in w2.items()}), indent=0))
for k, v in w3.items(): print(k, v['effect'], v['ci'], v['halves'], 'PASS' if v['pass'] else '')
