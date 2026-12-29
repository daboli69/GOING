import pandas as pd,sys,datetime as dt,warnings;warnings.filterwarnings('ignore')
sys.path.insert(0,'data/pl');from lib import N
S='data/'
g=pd.read_csv(S+'tt/games.csv',low_memory=False);g=g[g.season==2026]
s=pd.read_csv(S+'nfl/new-snap_counts_2026.csv').merge(g[['game_id','gameday']],on='game_id')
w=pd.read_csv(S+'nfl/new-stats_player_week_2026.csv',low_memory=False).merge(g[['game_id','gameday']],on='game_id')
w['td']=w[['rushing_tds','receiving_tds','special_teams_tds','fumble_recovery_tds']].fillna(0).sum(axis=1)
PL={(N(r.player),r.gameday) for r in s.itertuples()}|{(N(r.player_display_name),r.gameday) for r in w.itertuples()}
TD={(N(r.player_display_name),r.gameday) for r in w.itertuples() if r.td>0}
POS={N(r.player):r.position for r in s.itertuples()}
day=lambda ko:(dt.datetime.fromisoformat(ko.replace('Z','+00:00'))-dt.timedelta(hours=5)).date().isoformat()
def res(p,ko,prov):
    k=(p,day(ko))
    if k in TD:return 'won'
    if k in PL:return 'lost'
    return prov if prov in('won','lost') else 'void'
