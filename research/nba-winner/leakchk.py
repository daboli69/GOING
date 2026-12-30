# own check on the held-back seasons: change every result, line and box score from D on; keep only who played and started on D
import pandas as pd,numpy as np,subprocess,os,sys
D=sys.argv[1];o=f'lk/{D}';os.makedirs(o,exist_ok=True);r=np.random.default_rng(1)
g=pd.read_csv('ou/full/games.csv',dtype=str);p=pd.read_csv('ou/full/players.csv',dtype=str,low_memory=False)
m=g.date>=D
for c in('home_score','away_score','home_spread_close','total_close'):g.loc[m,c]=r.permutation(g.loc[m,c].values)
q=p.game_date>=D;stat=[c for c in p if c not in('game_id','game_date','game_date_time','season','athlete_id','athlete_display_name','athlete_position_abbreviation','team_abbreviation','opponent_team_abbreviation','home_away','starter','did_not_play')]
pl=pd.to_numeric(p.minutes,errors='coerce').fillna(0)>0;k=q&pl;ix=r.permutation(np.flatnonzero(k))
p.loc[k,stat]=p[stat].values[ix]
g.to_csv(o+'/games.csv',index=False);p.to_csv(o+'/players.csv',index=False)
for n,a in(('a',[]),('b',[]),('c',[])):
    subprocess.run(['python3','predict.py',os.path.abspath(o),os.path.abspath(f'{o}/{n}.csv'),*a],cwd=n,check=True,capture_output=True)
    x=pd.read_csv(f'{o}/{n}.csv',dtype={'game_id':str}).set_index('game_id').p_home;y=pd.read_csv(n.upper()+'.csv',dtype={'game_id':str}).set_index('game_id').p_home
    i=g[g.date<=D].game_id;j=g[g.date>D].game_id;print(D,n,'on or before',float((x[i]-y[i]).abs().max()),'after',float((x[j]-y[j]).abs().mean()))
