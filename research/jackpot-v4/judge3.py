# The combined method: B's price reading, C's small push from projection and lean, sit chance from known facts, exact +2000. Constants are the agents' own.
import judge as J,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
lib,B,HIDE=J.lib,J.B,J.HIDE;lo=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));sg=lambda x:1/(1+np.exp(-x))
def price(n):
    o=lo(n.own_chance);return np.where(n.kalshi_mid.notna(),.87*lo(n.kalshi_mid)+.13*o,np.where(n.fair.notna(),.2*lo(n.fair)+.8*o,o))
def sit(n,ms):
    no=~n.kalshi_mid.notna().groupby(n.athlete_id).transform('any').to_numpy();b=(n.rest==1).to_numpy();s=.012*np.where(b,3,1)*np.where(ms>0,4,1);return np.where(no,np.maximum(s,.15),s)
def comb(n,ms,base=None,nudge=True):
    l=price(n) if base is None else lo(n[base]);g=np.nan_to_num(lo(n.model_plain)-l)*n.model_plain.notna();le=np.nan_to_num(n.lean)*np.where(n.side=='Over',1,-1)
    return sg(l+(.184*g+.708*le if nudge else 0))*(1-sit(n,ms))
def job(x):
    d,seed,mode=x;b=J.load('b');N=B[(B.date==d)&(B.price_age_min<=90)]
    if mode=='noSit':N=N[N.void==0]
    if seed:
        r=np.random.default_rng(seed);ids=N.athlete_id.unique();N=N[N.athlete_id.isin(r.choice(ids,int(len(ids)*.65),replace=False))]
    n=N.drop(columns=[c for c in N if c in HIDE or c.endswith('_close')]);ms=N.missed_last.to_numpy();out=[];T=lambda p,**k:lib.tickets(n,p,target=21.,step=.005,**k)
    M={'today, 2200':lambda:lib.tickets(n,lib.today(n)),'today, 2000':lambda:T(lib.today(n)),'COMBINED':lambda:T(comb(n,ms)),'COMBINED no nudge':lambda:T(comb(n,ms,nudge=False)),'COMBINED old price':lambda:T(comb(n,ms,'chance')),'B':lambda:b.pick(n.copy())}
    for k,f in M.items():
        p=pd.Series(comb(n,ms),n.index)
        for t in f():
            q=B.loc[t];out.append(dict(mode=mode,m=k,date=d,seed=seed,n=len(t),void=q.void.max(),c=q.close.prod()*(1-q.void.max()),said=p[t].prod(),won=q.won.min(),lh=q.won[q.void==0].sum(),lp=q.close[q.void==0].sum()))
    return out
if __name__=='__main__':
    X=[(d,s,m) for m in('age','noSit') for s in range(0,9) for d in sorted(B.date.unique())]
    with ProcessPoolExecutor(4) as e:R=pd.DataFrame(sum(e.map(job,X),[]))
    for (mode,real),Q in R.groupby(['mode',R.seed==0]):
        g=Q.groupby('m',sort=False);T=g.agg(k=('c','size'),legs=('n','mean'),sat=('void','mean'),said=('said','mean'),c=('c','mean'),won=('won','mean'));T['legratio']=g.lh.sum()/g.lp.sum()
        nt=Q.groupby(['m','seed','date'],sort=False).c.agg(lambda c:1-(1-c).prod()).reset_index();T['night']=nt.groupby('m').c.mean();p=nt.groupby(['m','date']).c.mean().unstack(0);T['better']=[(p[m]>p['today, 2200']).sum() for m in T.index];print(mode,'REAL' if real else 'RESAMPLED');print(T.round(3).to_string())
