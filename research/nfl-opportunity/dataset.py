"""Build the NFL player-game table (PREREG.md). Usage: python3 -I dataset.py RAW_DIR OUT.pkl
RAW_DIR: stats_player_week_YYYY.csv as week-YYYY.csv, snap_counts as snaps-YYYY.csv, players.csv."""
import sys, pandas as pd, numpy as np
raw, out = sys.argv[1], sys.argv[2]
S = ['completions', 'attempts', 'passing_yards', 'carries', 'rushing_yards', 'receptions', 'targets', 'receiving_yards']
stats = pd.concat([pd.read_csv(f'{raw}/week-{y}.csv', usecols=['player_id', 'player_display_name', 'position', 'season', 'week',
                    'season_type', 'game_id', 'team'] + S, low_memory=False) for y in range(2018, 2027)], ignore_index=True)
snaps = pd.concat([pd.read_csv(f'{raw}/snaps-{y}.csv', usecols=['game_id', 'season', 'week', 'pfr_player_id', 'player', 'position',
                    'team', 'offense_snaps']) for y in range(2018, 2027)], ignore_index=True)
pl = pd.read_csv(f'{raw}/players.csv', usecols=['gsis_id', 'pfr_id', 'position', 'display_name'], low_memory=False).dropna(subset=['gsis_id', 'pfr_id'])
snaps = snaps[snaps.offense_snaps > 0].merge(pl[['gsis_id', 'pfr_id']].drop_duplicates('pfr_id'), left_on='pfr_player_id', right_on='pfr_id', how='left')
mapped = snaps.dropna(subset=['gsis_id'])
print('snap rows', len(snaps), 'mapped', len(mapped))
base = mapped[['game_id', 'season', 'week', 'gsis_id', 'player', 'position', 'team']].rename(columns={'gsis_id': 'player_id', 'player': 'name'})
st = stats.rename(columns={'player_display_name': 'name_s', 'position': 'pos_s', 'team': 'team_s', 'season': 'season_s', 'week': 'week_s'})
d = base.merge(st, on=['game_id', 'player_id'], how='outer', indicator=True)
# rows with stats but no mapped snap still count as played (they recorded a stat)
for a, b in (('name', 'name_s'), ('position', 'pos_s'), ('team', 'team_s'), ('season', 'season_s'), ('week', 'week_s')):
    d[a] = d[a].where(d[a].notna(), d[b])
d[S] = d[S].fillna(0)
d['season_type'] = d.season_type.fillna(pd.Series(np.where(d.week > 18, 'POST', 'REG'), index=d.index))
d = d[['player_id', 'name', 'position', 'team', 'season', 'week', 'season_type', 'game_id'] + S]
d['season'] = d.season.astype(int); d['week'] = d.week.astype(int)
d['group'] = d.position.map(lambda p: p if p in ('QB', 'RB', 'WR', 'TE') else ('RB' if p == 'FB' else None))
d = d[d.group.notna()].drop_duplicates(['game_id', 'player_id']).sort_values(['season', 'week', 'game_id', 'player_id']).reset_index(drop=True)
for c in ('rushing_yards', 'receiving_yards', 'passing_yards'):
    d[c + '_c'] = d[c].clip(lower=0).round()
d.to_pickle(out)
print(d.groupby('season').agg(rows=('player_id', 'size'), games=('game_id', 'nunique')))
