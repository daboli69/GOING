"""Combine the published study with GOING's estimates (BLEND.md).
Usage: python3 -I blend.py GAMES_WX_CSV GAMES_CSV WEEK_DIR OUT_JSON"""
import sys, json, numpy as np, pandas as pd
from scipy.stats import norm
wxcsv, games_csv, weeks, out = sys.argv[1:5]
rng = np.random.default_rng(20261218)

# ---- The article's figures (Fantasy Points, Dec 15 2026). Fantasy cells are % vs the player's own average.
# Each entry: (effect, games). Fantasy rows come from the article's tables; stat rows from its text.
A = {
 'obs': {
  'light_rain': {'games': 531, 'QB|fantasy_points_ppr': -.080, 'RB|fantasy_points_ppr': -.038, 'WR|fantasy_points_ppr': -.069, 'TE|fantasy_points_ppr': -.083,
                 'RB|rushing_yards': .006, 'RB|receiving_yards': -.083},
  'heavy_rain': {'games': 67, 'QB|fantasy_points_ppr': -.266, 'RB|fantasy_points_ppr': -.072, 'WR|fantasy_points_ppr': -.208, 'TE|fantasy_points_ppr': -.083,
                 'RB|receiving_yards': -.163},
  'rain': {'games': 598, 'QB|passing_yards': -.105},
  'snow': {'games': 130, 'QB|fantasy_points_ppr': -.059, 'RB|fantasy_points_ppr': .081, 'WR|fantasy_points_ppr': -.052, 'TE|fantasy_points_ppr': -.086,
           'RB|rushing_yards': .142, 'QB|passing_yards': -.087},
  'light_snow': {'games': 97, 'QB|fantasy_points_ppr': .006, 'RB|fantasy_points_ppr': .087, 'WR|fantasy_points_ppr': -.019, 'TE|fantasy_points_ppr': -.003},
  'heavy_snow': {'games': 33, 'QB|fantasy_points_ppr': -.251, 'RB|fantasy_points_ppr': .064, 'WR|fantasy_points_ppr': -.150, 'TE|fantasy_points_ppr': -.319},
  'wind15': {'games': 390, 'QB|fantasy_points_ppr': -.072, 'RB|fantasy_points_ppr': -.010, 'WR|fantasy_points_ppr': -.075, 'TE|fantasy_points_ppr': .025},
  'wind20': {'games': 119, 'QB|fantasy_points_ppr': -.130, 'RB|fantasy_points_ppr': .009, 'WR|fantasy_points_ppr': -.109, 'TE|fantasy_points_ppr': -.172,
             'QB|passing_yards': -.111, 'RB|rushing_yards': .105, 'RB|receptions': -.090, 'RB|tds': -.075, 'TE|receiving_yards': -.138},
  'cold20': {'games': 54, 'QB|fantasy_points_ppr': -.179, 'RB|fantasy_points_ppr': -.023, 'WR|fantasy_points_ppr': -.147, 'TE|fantasy_points_ppr': -.037},
  'dome': {'games': 1738, 'QB|fantasy_points_ppr': .030, 'RB|fantasy_points_ppr': .020, 'WR|fantasy_points_ppr': .040, 'TE|fantasy_points_ppr': -.005},
 },
 'fc': {'rain': {'games': 478, 'QB|fantasy_points_ppr': -.105, 'RB|fantasy_points_ppr': -.030, 'WR|fantasy_points_ppr': -.090, 'TE|fantasy_points_ppr': -.080}},
 # Totals: under rate and games, or points vs total where the article gives them.
 'totals': {'rain_fc': dict(under=.597, games=478, basis='fc'), 'wind20': dict(under=.591, games=119, basis='obs'),
            'cold20': dict(points=-3.5, games=54, basis='obs'), 'snow': dict(points=3.1, games=130, basis='obs')},
}
# Which observed article row feeds each forecast condition.
FROM_OBS = {'rain': 'rain', 'wind15': 'wind15', 'wind20': 'wind20', 'cold20': 'cold20', 'snow': 'snow', 'dome': 'dome'}

d = pd.read_csv(wxcsv)
d = d[d.total_line.notna()].copy()
d['diff'] = d.home_score + d.away_score - d.total_line
dry = (d.rain_mm.fillna(0) == 0) & ~d.snow
obs_cond = {
 'light_rain': (d.rain_mm > 0) & (d.rain_mm < 6) & ~d.snow, 'heavy_rain': (d.rain_mm >= 6) & ~d.snow, 'rain': (d.rain_mm > 0) & ~d.snow,
 'snow': d.snow, 'light_snow': d.snow & (d.rain_mm.fillna(0) * 10 / 25.4 < .5), 'heavy_snow': d.snow & (d.rain_mm.fillna(0) * 10 / 25.4 >= .5),
 'wind15': d.wind.between(15, 20, inclusive='left'), 'wind20': d.wind >= 20, 'cold20': (d.temp <= 20) & dry,
}
fcs = d.fc_snow | (d.fc_temp <= 34)
fc_cond = {'rain': d.fc_rain, 'wind15': d.fc_wind.between(15, 20, inclusive='left'), 'wind20': d.fc_wind >= 20,
           'cold20': (d.fc_temp <= 20) & ~d.fc_snow, 'snow': d.fc_snow}

# ---- Player games, as in tests.py.
S = ['passing_yards', 'rushing_yards', 'receiving_yards', 'receptions', 'passing_tds', 'rushing_tds', 'receiving_tds', 'fantasy_points_ppr']
p = pd.concat([pd.read_csv(f'{weeks}/week-{y}.csv', usecols=['player_id', 'position', 'season', 'week', 'game_id'] + S, low_memory=False)
               for y in range(2018, 2027)], ignore_index=True)
p = p[p.game_id.notna() & p.position.isin(['QB', 'RB', 'WR', 'TE'])]
p['tds'] = p.rushing_tds + p.receiving_tds
roof = pd.read_csv(games_csv, low_memory=False)[['game_id', 'roof']]
p = p.merge(roof, on='game_id', how='left')
grp = p.groupby(['player_id', 'season']); p['n'] = grp.game_id.transform('size'); p = p[p.n >= 5]
p['avg_ppr'] = (grp.fantasy_points_ppr.transform('sum') - p.fantasy_points_ppr) / (p.n - 1)
p = p[np.where(p.position == 'QB', p.avg_ppr >= 8, p.avg_ppr >= 5)]
grp = p.groupby(['player_id', 'season'])
STATS = ['fantasy_points_ppr', 'passing_yards', 'rushing_yards', 'receiving_yards', 'receptions', 'tds']
for s in STATS: p['exp_' + s] = (grp[s].transform('sum') - p[s]) / (grp[s].transform('size') - 1)
gid = {k: set(d.game_id[m]) for k, m in obs_cond.items()}
fid = {k: set(d.game_id[m]) for k, m in fc_cond.items()}
dome_ids = set(p.game_id[p.roof.isin(['dome', 'closed'])])

def absolute(rows, s, B=1000):
    """Output against the player's own average (the article's baseline), with a game-bootstrap standard error."""
    if len(rows) < 30: return None
    a = rows.groupby('game_id')[[s, 'exp_' + s]].sum().values
    est = a[:, 0].sum() / a[:, 1].sum() - 1
    ix = rng.integers(0, len(a), (B, len(a))); sm = a[ix].sum(1)
    return dict(effect=float(est), se=float(np.std(sm[:, 0] / sm[:, 1] - 1)), games=len(a))

def cell(ids, key):
    pos, s = key.split('|')
    return absolute(p[(p.position == pos) & p.game_id.isin(ids)], s)

# ---- 1. Like with like: GOING on observed weather with the article's definitions.
compare = []
for cond, row in A['obs'].items():
    ids = dome_ids if cond == 'dome' else gid[cond]
    for key, art in row.items():
        if key == 'games': continue
        g = cell(ids, key)
        if not g: compare.append(dict(cond=cond, cell=key, article=art, going=None, status='GOING has too few games')); continue
        se_a = g['se'] * np.sqrt(g['games'] / row['games']) * 1.5
        z = (art - g['effect']) / np.sqrt(se_a ** 2 + g['se'] ** 2)
        sig = abs(g['effect']) > 1.96 * g['se']
        status = 'conflict' if abs(z) >= 1.96 else 'confirmed' if sig and np.sign(g['effect']) == np.sign(art) else 'consistent, GOING sample too small'
        compare.append(dict(cond=cond, cell=key, article=art, article_games=row['games'], going=round(g['effect'], 4),
                            going_se=round(g['se'], 4), going_games=g['games'], z=round(float(z), 2), status=status))

# ---- 2. Forecast translation: GOING forecast vs observed, pooled over QB/WR/TE fantasy points.
def pooled(ids):
    rows = p[p.position.isin(['QB', 'WR', 'TE']) & p.game_id.isin(ids)]
    return rows.fantasy_points_ppr.sum() / rows.exp_fantasy_points_ppr.sum() - 1
atten = {}
for c in ('rain', 'wind15', 'wind20', 'cold20', 'snow'):
    o, f = pooled(gid[c]), pooled(fid[c])
    atten[c] = dict(observed=round(float(o), 4), forecast=round(float(f), 4), factor=round(float(np.clip(f / o if o else 1, .3, 1)), 3))
atten['dome'] = dict(factor=1.0)

def dl(m1, s1, m2, s2):
    w1, w2 = 1 / s1 ** 2, 1 / s2 ** 2
    fixed = (w1 * m1 + w2 * m2) / (w1 + w2)
    q = w1 * (m1 - fixed) ** 2 + w2 * (m2 - fixed) ** 2
    tau2 = max(0., (q - 1) / (w1 + w2 - (w1 ** 2 + w2 ** 2) / (w1 + w2)))
    v1, v2 = 1 / (s1 ** 2 + tau2), 1 / (s2 ** 2 + tau2)
    mean = (v1 * m1 + v2 * m2) / (v1 + v2)
    se = max(np.sqrt(1 / (v1 + v2)), min(s1, s2))
    return float(mean), float(se), float(tau2)

# ---- 3. Blend on the forecast basis.
blend = {}
for c in ('rain', 'wind15', 'wind20', 'cold20', 'snow', 'dome'):
    ids = dome_ids if c == 'dome' else fid[c]
    fc_row = A['fc'].get(c, {})
    obs_row = A['obs'][FROM_OBS[c]]
    keys = set(k for k in list(fc_row) + list(obs_row) if k != 'games')
    for key in sorted(keys):
        g = cell(ids, key)
        if not g: continue
        if key in fc_row:
            art, n_art, source = fc_row[key], fc_row['games'], 'article forecast row'
        else:
            art, n_art, source = obs_row[key] * atten[c]['factor'], obs_row['games'], f'article observed x {atten[c]["factor"]}'
        se_a = g['se'] * np.sqrt(g['games'] / n_art) * 1.5
        m, se, tau2 = dl(art, se_a, g['effect'], g['se'])
        z = (art - g['effect']) / np.sqrt(se_a ** 2 + g['se'] ** 2)
        blend[f'{c}|{key}'] = dict(article=round(art, 4), article_source=source, article_se=round(float(se_a), 4), going=round(g['effect'], 4),
                                   going_se=round(g['se'], 4), going_games=g['games'], blended=round(float(np.clip(m, -.35, .35)), 4),
                                   se=round(se, 4), z=round(float(z), 2), conflict=bool(abs(z) >= 1.96))

# ---- 4. Totals.
sd = float(d['diff'].std())
def boot(v, B=2000):
    v = np.asarray(v, float); s = rng.choice(v, (B, len(v))).mean(1); return float(v.mean()), float(s.std())
tot = {}
for k, t in A['totals'].items():
    cond = k.replace('_fc', '')
    pts = t.get('points', -sd * norm.ppf(t['under']) if 'under' in t else None)
    f = atten[cond]['factor'] if t['basis'] == 'obs' else 1
    art, se_a = pts * f, sd / np.sqrt(t['games']) * 1.5 * f
    gm, gs = boot(d['diff'][fc_cond[cond]])
    m, se, tau2 = dl(art, se_a, gm, gs)
    z = (art - gm) / np.sqrt(se_a ** 2 + gs ** 2)
    tot[cond] = dict(article=round(art, 2), article_raw=round(pts, 2), article_se=round(se_a, 2), going=round(gm, 2), going_se=round(gs, 2),
                     going_games=int(fc_cond[cond].sum()), blended=round(m, 2), se=round(se, 2), z=round(float(z), 2), conflict=bool(abs(z) >= 1.96))

summary = {k: sum(1 for r in compare if r['status'] == k) for k in ('confirmed', 'consistent, GOING sample too small', 'conflict', 'GOING has too few games')}
res = dict(summary=summary, sd_total=round(sd, 2), attenuation=atten, compare=compare, blend=blend, totals=tot)
json.dump(res, open(out, 'w'), indent=1)
print('summary', summary); print('attenuation', json.dumps(atten))
for r in compare: print('CMP', r['cond'], r['cell'], r['article'], r.get('going'), r.get('z'), r['status'])
for k, v in blend.items(): print('BLEND', k, v['article'], v['going'], v['blended'], 'conflict' if v['conflict'] else '')
for k, v in tot.items(): print('TOTAL', k, v)
