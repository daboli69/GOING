"""FBS v2 modelling table: one row per finished game (2014 on) joining the play files, the schedule and the lines,
plus team-game rows and returning production. Output: data/games.csv, data/team_rows.csv, data/returning.csv."""
import json, os
import numpy as np, pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, 'data')


def build():
    lines = pd.DataFrame(json.load(open(os.path.join(DATA, 'lines.json'))))
    lines['id'] = lines['id'].astype(str)
    meta = pd.read_csv(os.path.join(DATA, 'game_meta.csv'), dtype={'game_id': str, 'home_id': str, 'away_id': str})
    tg = pd.read_csv(os.path.join(DATA, 'team_games.csv'), dtype={'game_id': str, 'pos_team_id': str, 'def_pos_team_id': str})
    g = lines[lines['as'].notna() & lines['hs'].notna()].copy()
    g = g[g['id'].isin(set(meta['game_id']))]
    for c in ['openSpread', 'closeSpread', 'openTotal', 'closeTotal', 'aml', 'hml']:
        g[c] = pd.to_numeric(g[c], errors='coerce')
    g.loc[g['aml'] == 0, 'aml'] = np.nan; g.loc[g['hml'] == 0, 'hml'] = np.nan
    g['margin'] = g['hs'] - g['as']; g['total'] = g['hs'] + g['as']
    g['post'] = (g['type'] == 'POST').astype(int)
    g['home_field'] = 1 - g['neutral'].fillna(0).astype(int)
    g['t'] = pd.to_datetime(g['start'], utc=True)
    g = g.sort_values('t').reset_index(drop=True)
    # Team-game rows: offense vs defense, non-garbage rates and points.
    for c in ('pos_team_id', 'def_pos_team_id'): tg[c] = tg[c].str.replace(r'\.0$', '', regex=True)
    tg = tg[tg['game_id'].isin(set(g['id']))].copy()
    side = g.set_index('id')[['homeId', 'awayId', 'hs', 'as', 't', 'home_field']]
    tg = tg.join(side, on='game_id')
    tg = tg[(tg['pos_team_id'] == tg['homeId']) | (tg['pos_team_id'] == tg['awayId'])]
    tg['is_home'] = (tg['pos_team_id'] == tg['homeId']).astype(int) * tg['home_field']
    tg['is_away'] = (tg['pos_team_id'] == tg['awayId']).astype(int) * tg['home_field']
    tg['points'] = np.where(tg['pos_team_id'] == tg['homeId'], tg['hs'], tg['as'])
    n = tg['ng_plays'].clip(lower=1)
    tg['epa'] = tg['ng_epa'] / n; tg['succ'] = tg['ng_succ'] / n; tg['expl'] = tg['ng_expl'] / n
    tg['pace'] = tg['all_plays']; tg['w_rate'] = tg['ng_plays'].clip(upper=80) / 60
    keep = ['game_id', 'season', 't', 'pos_team_id', 'def_pos_team_id', 'is_home', 'is_away', 'epa', 'succ', 'expl', 'points', 'pace', 'w_rate', 'st_epa', 'ng_plays']
    tg = tg[keep].dropna(subset=['epa'])
    # Returning production: share of last season's yards gained by players who play for the team again.
    py = pd.read_csv(os.path.join(DATA, 'player_yards.csv'), dtype={'pos_team_id': str, 'player_id': str})
    for c in ('player_id', 'pos_team_id'): py[c] = py[c].str.replace(r'\.0$', '', regex=True)
    tot = py.groupby(['season', 'pos_team_id', 'player_id'])['yards'].sum().reset_index()
    rows = []
    for s in sorted(tot['season'].unique())[1:]:
        last = tot[tot['season'] == s - 1]; now = set(zip(tot[tot['season'] == s]['pos_team_id'], tot[tot['season'] == s]['player_id']))
        last = last.assign(back=[(t, p) in now for t, p in zip(last['pos_team_id'], last['player_id'])])
        last['yp'] = last['yards'].clip(lower=0)
        r = last.groupby('pos_team_id').apply(lambda d: d.loc[d['back'], 'yp'].sum() / max(d['yp'].sum(), 1), include_groups=False)
        rows.append(pd.DataFrame({'season': s, 'team': r.index, 'rp': r.values}))
    ret = pd.concat(rows)
    g.drop(columns=['t']).to_csv(os.path.join(DATA, 'games.csv'), index=False)
    tg.to_csv(os.path.join(DATA, 'team_rows.csv'), index=False)
    ret.to_csv(os.path.join(DATA, 'returning.csv'), index=False)
    print(len(g), 'games', len(tg), 'team rows', len(ret), 'returning rows; median rp', round(ret['rp'].median(), 2))


if __name__ == '__main__':
    build()
