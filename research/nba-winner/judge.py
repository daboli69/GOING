import json,numpy as np,pandas as pd,sys
from scipy.optimize import minimize
from scipy.stats import norm
g=pd.read_csv('ou/full/games.csv',dtype={'game_id':str}).set_index('game_id');g['y']=(g.home_score>g.away_score)*1.;old=g.season<=2024
lo=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));ex=lambda x:1/(1+np.exp(-x));LL=lambda y,p:-(y*np.log(np.clip(p,.005,.995))+(1-y)*np.log(1-np.clip(p,.005,.995)))
def fit(X,y):
    return minimize(lambda w:LL(y,ex(X@w)).mean(),np.zeros(X.shape[1])).x
S=g.home_spread_close.values;w=fit(np.c_[np.ones(old.sum()),-S[old]],g.y[old].values);g['fav']=ex(w[0]-w[1]*S)
def hit(p,y):return np.where(np.abs(p-.5)<1e-9,.5,((p>.5)==(y>.5))*1.)
g['favhit']=np.where(S==0,.5,hit(ex(-S),g.y))
N=[]
for n,f in [a.split('=') for a in sys.argv[1:]]:
    d=pd.read_csv(f,dtype={'game_id':str}).drop_duplicates('game_id').set_index('game_id');g[n]=d.p_home.reindex(g.index);assert g[n].notna().all(),n;N.append(n)
three=[n for n in('A','B','C') if n in N]
if len(three)==3:
    L=np.c_[tuple(lo(g[n]) for n in three)];g['AVG']=ex(L.mean(1));X=np.c_[np.ones(len(g)),L];w2=fit(X[old],g.y[old].values);g['FIT']=ex(X@w2);print('fitted weights (older games, partly in-sample)',w2.round(3));N+=['AVG','FIT']
c=json.load(open('cl.json'))['games'];six={str(x['gid']):x['p'] for x in(c.values() if isinstance(c,dict) else c)};g['SIX']=[six.get(i) for i in g.index];g['SIX']=g.SIX.astype(float)
def pair(d,a,b):
    x=LL(d.y,d[a])-LL(d.y,d[b]);h=(hit(d[a],d.y)-(d.favhit if b=='fav' else hit(d[b],d.y)))*100;h=pd.Series(h,index=d.index)
    r=[]
    for v in(x,h):u=(v-v.mean()).groupby(d.date).sum();r+=[v.mean(),np.sqrt((u**2).sum())/len(d)]
    return r
def table(lab,d,names,ref):
    print(f'\n{lab}: {len(d)} games. Favorite {100*d.favhit.mean():.1f}% log loss {LL(d.y,d.fav).mean():.4f}')
    for n in names:
        a,b,c,e=pair(d,n,ref);k=fit(np.c_[np.ones(len(d)),lo(d[n])],d.y.values);print(f'  {n:5} picked {100*hit(d[n],d.y).mean():.1f}%  LL {LL(d.y,d[n]).mean():.4f} Brier {((d[n]-d.y)**2).mean():.4f} slope {k[1]:.2f} | vs {ref}: LL {a:+.4f} ({b:.4f}) p1 {norm.cdf(a/b):.4f}, winners {c:+.1f} ({e:.1f}) per 100')
late=g[~old];table('HELD BACK',late,N,'fav')
for y in(2025,2026,2027):table(str(y),g[g.season==y],N,'fav')
d=g[g.SIX.notna()];table('SIX-MODEL GAMES',d,['fav',*N,'SIX'],'SIX')
g.to_pickle('judged.pkl')
