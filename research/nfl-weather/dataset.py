"""Join NFL games to observed weather (IEM ASOS) and the pregame GFS MOS forecast (PREREG.md).
Usage: python3 -I dataset.py GAMES_CSV WX_DIR OUT_CSV
WX_DIR holds stations.tsv (stadium_id, ASOS id, MOS id), asos/<id>.csv and mos/<id>-<season>.csv."""
import sys, os, numpy as np, pandas as pd
games_csv, wx, out = sys.argv[1:4]
st = pd.read_csv(f'{wx}/stations.tsv', sep='\t', header=None, names=['stadium_id', 'asos', 'mos'])
g = pd.read_csv(games_csv, low_memory=False)
g = g[(g.season >= 2010) & g.roof.isin(['outdoors', 'open']) & g.home_score.notna()].merge(st, on='stadium_id')
t = g.gametime.fillna('13:00')
g['kick'] = pd.to_datetime(g.gameday + ' ' + t).dt.tz_localize('America/New_York', ambiguous=False, nonexistent='shift_forward').dt.tz_convert('UTC').dt.tz_localize(None)
END = pd.Timedelta(hours=3, minutes=15)

asos = {}
def obs(sid):
    if sid not in asos:
        f = f'{wx}/asos/{sid}.csv'
        d = pd.read_csv(f, low_memory=False) if os.path.exists(f) else pd.DataFrame(columns=['valid', 'tmpf', 'sknt', 'p01i', 'wxcodes'])
        d['valid'] = pd.to_datetime(d.valid)
        d['p'] = pd.to_numeric(d.p01i.replace('T', '0.0001'), errors='coerce')
        for c in ('tmpf', 'sknt'): d[c] = pd.to_numeric(d[c], errors='coerce')
        asos[sid] = d.set_index('valid').sort_index()
    return asos[sid]

mos = {}
def fc(mid, season):
    k = (mid, season)
    if k not in mos:
        f = f'{wx}/mos/{mid}-{season}.csv'
        d = pd.read_csv(f, low_memory=False) if os.path.exists(f) and os.path.getsize(f) > 0 else pd.DataFrame(columns=['runtime', 'ftime'])
        if len(d):
            d['runtime'] = pd.to_datetime(d.runtime); d['ftime'] = pd.to_datetime(d.ftime)
            for c in ('tmp', 'wsp', 'p06', 'pos', 'snw'): d[c] = pd.to_numeric(d.get(c), errors='coerce')
        mos[k] = d
    return mos[k]

rows = []
for r in g.itertuples():
    a, b = r.kick, r.kick + END
    o = obs(r.asos)
    w = o[(o.index > a) & (o.index <= b + pd.Timedelta(minutes=10))]
    rain = w.p.sum(min_count=1) * 25.4 if len(w) else np.nan
    temp = w.tmpf.mean() if len(w) else np.nan
    wind = w.sknt.mean() * 1.15078 if len(w) else np.nan
    snow = bool(w.wxcodes.astype(str).str.contains('SN').any()) or (rain > 0 and temp <= 34) if len(w) else False
    m = fc(r.mos, r.season)
    f = dict(fc_pop=np.nan, fc_temp=np.nan, fc_wind=np.nan, fc_snow=False, fc_lead=np.nan)
    if len(m):
        runs = m.runtime[m.runtime <= a - pd.Timedelta(hours=6)]
        if len(runs):
            run = runs.max(); x = m[m.runtime == run]
            p6 = x[(x.ftime > a) & (x.ftime - pd.Timedelta(hours=6) < b) & x.p06.notna()]
            near = x[(x.ftime >= a - pd.Timedelta(hours=1)) & (x.ftime <= b + pd.Timedelta(hours=1))]
            if not len(near): near = x.iloc[(x.ftime - a).abs().argsort()[:1]]
            f = dict(fc_pop=p6.p06.max() if len(p6) else np.nan, fc_temp=near.tmp.min(), fc_wind=near.wsp.mean() * 1.15078,
                     fc_snow=bool(((near.typ.astype(str).str.strip() == 'S').any() or (near.pos >= 50).any()) and (p6.p06.max() if len(p6) else 0) >= 30
                                     or (near.snw.fillna(0) > 0).any()),
                     fc_lead=(a - run).total_seconds() / 3600)
    rows.append(dict(game_id=r.game_id, kick=r.kick, obs_n=len(w), rain_mm=rain, temp=temp, wind=wind, snow=snow, **f))
d = g[['game_id', 'season', 'game_type', 'week', 'gameday', 'home_team', 'away_team', 'home_score', 'away_score', 'total_line',
       'under_odds', 'over_odds', 'roof', 'stadium_id', 'temp', 'wind']].rename(columns={'temp': 'nfl_temp', 'wind': 'nfl_wind'}).merge(pd.DataFrame(rows), on='game_id')
d['fc_rain'] = (d.fc_pop >= 50) & ~d.fc_snow & (d.fc_temp > 34)
d.to_csv(out, index=False)
print(len(d), 'games;', d.obs_n.gt(0).mean().round(3), 'with obs;', d.fc_pop.notna().mean().round(3), 'with forecast;',
      int(d.fc_rain.sum()), 'forecast-rain games')
