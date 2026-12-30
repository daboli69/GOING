# Same test with the live page's own protection: no Fanatics price older than 90 minutes, and (as an injury report would) most sitters known. Two versions: only the age rule; age rule + everyone who sat removed.
import judge as J,numpy as np,pandas as pd,sys
from concurrent.futures import ProcessPoolExecutor
lib=J.lib;B=J.B;HIDE=J.HIDE
def job(x):
    d,seed,mode=x;A,b,C=J.load('a'),J.load('b'),J.load('c');N=B[(B.date==d)&(B.price_age_min<=90)]
    if mode=='noSit':N=N[N.void==0]
    if seed:
        r=np.random.default_rng(seed);ids=N.athlete_id.unique();N=N[N.athlete_id.isin(r.choice(ids,int(len(ids)*.65),replace=False))]
    n=N.drop(columns=[c for c in N if c in HIDE or c.endswith('_close')]);ms=N.missed_last.to_numpy();out=[];kal=n.kalshi_mid.notna().groupby(n.athlete_id).transform('any').to_numpy()
    pc=C.chances(n,ms)
    T=lambda p:lib.tickets(n,p,target=21.,step=.005)
    M={'price, 2200':lambda:lib.tickets(n,n.chance),'price, 2000':lambda:T(n.chance),'today, 2200':lambda:lib.tickets(n,lib.today(n)),'today, 2000':lambda:T(lib.today(n)),
       'A':lambda:A.pick(n.copy()),'B':lambda:b.pick(n.copy()),'C':lambda:C.pick(n.copy(),ms),
       'C + no Kalshi rule':lambda:C.many(n.decimal.to_numpy(float),np.where(kal,pc,pc*.7),n.game.to_numpy(),n.athlete_id.to_numpy(),target=21.) }
    for k,f in M.items():
        for t in f():
            q=B.loc[t]
            out.append(dict(mode=mode,m=k,date=d,seed=seed,n=len(t),void=q.void.max(),close=q.close.prod(),c=q.close.prod()*(1-q.void.max()),won=q.won.min(),lh=q.won[q.void==0].sum(),lp=q.close[q.void==0].sum()))
    return out
if __name__=='__main__':
    days=sorted(B.date.unique());X=[(d,s,m) for m in('age','noSit') for s in range(0,17) for d in days]
    with ProcessPoolExecutor(4) as e:R=pd.DataFrame(sum(e.map(job,X),[]))
    for (mode,real),Q in R.groupby(['mode',R.seed==0]):
        g=Q.groupby('m',sort=False);T=g.agg(k=('c','size'),legs=('n','mean'),sat=('void','mean'),c=('c','mean'),won=('won','mean'),wins=('won','sum'));T['legratio']=g.lh.sum()/g.lp.sum()
        nt=Q.groupby(['m','seed','date'],sort=False).c.agg(lambda c:1-(1-c).prod()).reset_index();T['night']=nt.groupby('m').c.mean();p=nt.groupby(['m','date']).c.mean().unstack(0)
        T['better']=[(p[m]>p['today, 2200']).sum() for m in T.index];print(mode,'REAL' if real else 'RESAMPLED');print(T.round(3).to_string())
