# On the older seasons only (walk-forward 2021-2024): how the four combine, and what the game over/under lean adds.
# python3 together.py ROWS.csv PARAMS.json GAMES.csv A.csv B.csv C.csv D.csv OA.csv OB.csv OC.csv
import sys,json,itertools,numpy as np,pandas as pd
from scipy.special import gammaln
SIX=['pts','reb','ast','tpm','stl','blk'];ALL=SIX+['pra','pr','pa','ra','sb'];P=json.load(open(sys.argv[2]));S={'game_id':str,'athlete_id':str}
R=pd.read_csv(sys.argv[1],dtype=S);R=R[R.season.between(2021,2024)].reset_index(drop=True);ix=pd.MultiIndex.from_arrays([R.game_id,R.athlete_id]);B={}
for n,f in zip('ABCD',sys.argv[4:8]):
    o=pd.read_csv(f,dtype=S,usecols=['game_id','athlete_id','stat','boost']).set_index(['stat','game_id','athlete_id']).boost;B[n]={s:o.loc[s].reindex(ix).fillna(0).to_numpy() for s in ALL}
size=lambda s,m:np.exp(P[s]['c0']+P[s]['c1']*np.log(m));ll=lambda y,m,r:gammaln(y+r)-gammaln(r)-gammaln(y+1)+r*np.log(r/(r+m))+y*np.log(m/(r+m))
bn=lambda v:pd.Series(np.asarray(v)).groupby(R.date.values).mean();t=lambda x:x.mean()/(x.std()/len(x)**.5)
def gain(s,b):m=R['base_'+s].to_numpy();y=R[s].to_numpy();return ll(y,m*np.exp(b),size(s,m*np.exp(b)))-ll(y,m,size(s,m))
print('correlation pts\n',pd.DataFrame({n:B[n]['pts'] for n in B}).corr().round(2).to_string());out={}
for k in range(1,5):
    for c in itertools.combinations('ABCD',k):
        for w in ((1.,1.15) if k>1 else (1.,)):out['+'.join(c)+(' x%.2f'%w if w>1 else '')]={s:1000*gain(s,w*sum(B[n][s] for n in c)/k).mean() for s in ALL}
print(pd.DataFrame(out).T.round(1).to_string())
g=pd.read_csv(sys.argv[3],dtype={'game_id':str}).drop_duplicates('game_id').set_index('game_id');sd=dict(A=1,B=1,C=1);e=0
for n,f in zip('ABC',sys.argv[8:11]):x=pd.read_csv(f,dtype={'game_id':str}).set_index('game_id').edge.reindex(g.index).fillna(0);e=e+x/x[(g.season<2025)&(x!=0)].std()/3
g['edge']=e;g['dev']=g.home_score+g.away_score-g.total_close;R['edge']=R.game_id.map(g.edge);R['dev']=R.game_id.map(g.dev);avg={s:sum(B[n][s] for n in B)/4 for s in ALL}
R['rank']=R.groupby(['game_id','team']).base_pts.rank(ascending=False)
print('\nGAME TO PLAYER: actual / expected after the average boost');print('stat | game went Over / Under (known after) | leaned Over (>=.954), n, t of slope | leaned Under (<=-.954)')
def ratio(k,s):m=R.loc[k,'base_'+s]*np.exp(avg[s][k.to_numpy()]);return R.loc[k,s].sum()/m.sum()
for s in ALL:
    m=R['base_'+s]*np.exp(avg[s]);res=(R[s]-m)/m.mean();x=bn(res*R.edge);print(s,'%.3f %.3f'%(ratio(R.dev>0,s),ratio(R.dev<0,s)),'| %.3f %d t %.1f'%(ratio(R.edge>=.954,s),(R.edge>=.954).sum(),t(x)),'| %.3f %d'%(ratio(R.edge<=-.954,s),(R.edge<=-.954).sum()),'| by role 1st,2nd,3-4,5+: '+' '.join('%.3f'%ratio((R.edge>=.954)&k,s) for k in(R['rank']==1,R['rank']==2,R['rank'].isin([3,4]),R['rank']>4)),'| gain of a small edge term x1000:',' '.join('%.2f(t%.1f)'%(1000*(gain(s,avg[s]+a*R.edge.clip(-2,2).to_numpy())-gain(s,avg[s])).mean(),t(bn(gain(s,avg[s]+a*R.edge.clip(-2,2).to_numpy())-gain(s,avg[s])))) for a in(.005,.01)))
print('\nPLAYER TO GAME: projected points beyond the bar, both teams, against the total')
q=pd.DataFrame({'game_id':R.game_id,'up':R.base_pts*(np.exp(avg['pts'])-1),'s':R.base_pts}).groupby('game_id').sum().join(g[['edge','dev','season','date']]).dropna()
q=q[q.dev!=0];q['z']=(q.up/q.s-(q.up/q.s).groupby(q.season).transform('mean'))/(q.up/q.s).std()
import numpy.linalg as L
for y in [None]+sorted(q.season.unique()):
    d=q if y is None else q[q.season==y];X=np.c_[np.ones(len(d)),d.edge,d.z];b=L.lstsq(X,d.dev,rcond=None)[0];r=d.dev-X@b;V=L.inv(X.T@X)@(X.T*(r.to_numpy()**2))@X@L.inv(X.T@X);print(y or 'all',len(d),'edge %.2f t %.1f | players lean %.2f t %.1f'%(b[1],b[1]/V[1,1]**.5,b[2],b[2]/V[2,2]**.5),'| top/bottom fifth of player leans over rate %.3f %.3f'%((d.dev>0)[d.z>=d.z.quantile(.8)].mean(),(d.dev>0)[d.z<=d.z.quantile(.2)].mean()))
