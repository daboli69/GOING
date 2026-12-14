"""Build a compact NBA player-game table from hoopR box scores.
Usage: python3 -I build_dataset.py RAW_DIR OUT.pkl   (RAW_DIR holds box-2023.csv .. box-2027.csv)"""
import sys, pandas as pd, numpy as np
raw, out = sys.argv[1], sys.argv[2]
cols = ['game_id','season','season_type','game_date','game_date_time','athlete_id','athlete_display_name',
        'team_abbreviation','opponent_team_abbreviation','home_away','minutes','field_goals_made',
        'field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted',
        'free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','rebounds',
        'assists','steals','blocks','turnovers','fouls','points','starter','did_not_play','reason','active',
        'athlete_position_abbreviation','team_score','opponent_team_score']
frames = []
for y in range(2023, 2028):
    d = pd.read_csv(f'{raw}/box-{y}.csv', usecols=cols, low_memory=False)
    frames.append(d[d.season_type == 2])
d = pd.concat(frames, ignore_index=True)
d['date'] = pd.to_datetime(d.game_date)
d['played'] = (d.did_not_play.astype(str).str.lower() != 'true') & (d.minutes.fillna(0) > 0)
d['starter'] = d.starter.astype(str).str.lower() == 'true'
num = ['minutes','field_goals_made','field_goals_attempted','three_point_field_goals_made',
       'three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds',
       'defensive_rebounds','rebounds','assists','steals','blocks','turnovers','fouls','points']
d[num] = d[num].apply(pd.to_numeric, errors='coerce').fillna(0)
d = d.rename(columns={'athlete_id':'pid','game_id':'gid','team_abbreviation':'team','opponent_team_abbreviation':'opp',
  'minutes':'min','field_goals_made':'fgm','field_goals_attempted':'fga','three_point_field_goals_made':'tpm',
  'three_point_field_goals_attempted':'tpa','free_throws_made':'ftm','free_throws_attempted':'fta',
  'offensive_rebounds':'oreb','defensive_rebounds':'dreb','rebounds':'reb','assists':'ast','points':'pts',
  'athlete_position_abbreviation':'pos','athlete_display_name':'name'})
d = d[d.pid.notna() & d.gid.notna()]   # 33 rows in season 2026 have no athlete id
d['pid'] = d.pid.astype('int64').astype(str); d['gid'] = d.gid.astype('int64').astype(str)
d = d.drop_duplicates(['gid','pid']).sort_values(['date','gid','pid']).reset_index(drop=True)
d.to_pickle(out)
print(d.groupby('season').agg(rows=('pid','size'), played=('played','sum'), games=('gid','nunique')))
