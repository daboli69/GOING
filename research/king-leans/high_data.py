# Data for the season-high searches. python3 high_data.py PLAYERS.csv GAMES.csv TIERS.pkl OUTDIR  -> OUTDIR/find (to 2023-24) and OUTDIR/full (all)
import sys,numpy as np,pandas as pd
from scipy.optimize import minimize
A={2:51.3,3:52.1,4:54.8,5:54.7,6:55.0,7:57.4,8:57.6,9:58.5,10:57.7,11:60.2,12:60.1}
R=pd.read_csv(sys.argv[1],dtype=str);p=R[['game_id','game_date','season','athlete_id','points','rebounds','assists','minutes']].dropna(subset=['athlete_id']).copy();p['athlete_id']=p.athlete_id.str.replace('.0','',regex=False)
for c in('points','rebounds','assists','minutes'):p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0)
p=p[p.minutes>0].copy();p['v']=p.points+p.rebounds+p.assists;p['season']=p.season.astype(int);p=p.sort_values(['game_date','game_id'],kind='stable').drop_duplicates(['athlete_id','game_date'])
g=p.groupby(['season','athlete_id']).v;p['high']=g.transform(lambda x:x.cummax().shift());p['gp']=g.cumcount()
l=p.groupby(['athlete_id','season']).v.max().reset_index().rename(columns={'v':'last_high'});l['season']+=1;p=p.merge(l,on=['athlete_id','season'],how='left')
T=pd.read_pickle(sys.argv[3]);T=T.rename(columns={'q':'final'}).merge(p[['game_id','athlete_id','high','gp','last_high']],on=['game_id','athlete_id'],how='inner');T=T[T.gp>=5];T['need']=T.games_tonight.map(A).fillna(58.8)
T['new_high']=(T.pra>T.high).astype(int);T['short']=T.high-T.need
X=lambda D:np.column_stack([np.ones(len(D)),(D.high-D.proj)/10,((D.high-D.proj)/10)**2,np.log(D.gp),D.proj/10,(D.high-D.proj)/D.proj.clip(5)])
O=T[(T.season<2025)&(T.proj>=20)&(T.gp>=10)];x,y=X(O),O.new_high.to_numpy()
def f(w):z=x@w;q=1/(1+np.exp(-z));return np.logaddexp(0,z).sum()-(y*z).sum()+.01*(w@w),x.T@(q-y)+.02*w
w=minimize(f,np.zeros(6),jac=True).x;T['base']=1/(1+np.exp(-X(T)@w));print('weights',w.round(6))
C=['season','date','game_id','athlete_id','name','team','opp','home','spot','team_spread','total','proj','place','games_tonight','final','gp','high','last_high','need','short','base','pra','pts','reb','ast','led','new_high']
G=pd.read_csv(sys.argv[2],dtype=str)
for n,k in(('find',lambda s:s<2025),('full',lambda s:s>0)):
    d=T[k(T.season)][C];d.to_csv(f'{sys.argv[4]}/{n}/candidates.csv',index=False);R[k(R.season.astype(int))].to_csv(f'{sys.argv[4]}/{n}/players.csv',index=False);G[k(pd.to_datetime(G.date).map(lambda t:t.year+(t.month>=9)))].to_csv(f'{sys.argv[4]}/{n}/games.csv',index=False)
d=T[(T.season<2025)&(T.proj>=20)&(T.gp>=10)];d=d.assign(s=(d.high-d.proj)//5*5)
print('older rows',len(d),'nights',d.date.nunique(),'new highs',round(100*d.new_high.mean(),2),'%');print(d.groupby('s').agg(n=('base','size'),said=('base','mean'),was=('new_high','mean')).round(3).to_string());print(d.groupby(pd.cut(d.gp,[9,15,25,40,60,90])).agg(n=('base','size'),said=('base','mean'),was=('new_high','mean')).round(3).to_string())
print('long shots (final .2-4%)',len(d[d.final.between(.002,.04)]),'led',d[d.final.between(.002,.04)].led.sum())
