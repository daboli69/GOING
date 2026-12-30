import sys,numpy as np,pandas as pd
sys.path.insert(0,'../f4');import lib;from lib import logit,sig
from sklearn.linear_model import LogisticRegression
B=pd.read_pickle('B.pkl');B=B[(B.void==0)&B.decimal.between(1.25,5)]
def cmp(Q,p,q):
    f=lambda z:-(Q.won*np.log(z.clip(.005,.995))+(1-Q.won)*np.log(1-z.clip(.005,.995)));d=(f(p)-f(q))*1000;g=d.groupby(Q.game).agg(['sum','size']);n=g['size'].sum();m=g['sum'].sum()/n;se=((g['sum']-m*g['size'])**2).sum()**.5/n;return f'{m:+.2f} (t {m/se:+.1f}, n {n})'
for lead in (60,240):
    Q=B[B.lead==lead];print('LEAD',lead)
    a=Q[Q.kalshi.notna()&Q.novig.notna()];print(' both: N-K',cmp(a,a.novig,a.kalshi),'| mean-K',cmp(a,(a.novig+a.kalshi)/2,a.kalshi))
    a=Q[Q.kalshi.isna()&Q.novig.notna()];print(' no K: N-own',cmp(a,a.novig,a.own_chance),'won',a.won.mean().round(3),'N',a.novig.mean().round(3),'own',a.own_chance.mean().round(3))
    for o in('pinnacle','dk','fd','mgm'):
        a=Q[Q[o].notna()&Q.kalshi.notna()];print(' ',o,'-K',cmp(a,a[o],a.kalshi),'| .8K+.2',cmp(a,.8*a.kalshi+.2*a[o],a.kalshi),'| half',cmp(a,.5*a.kalshi+.5*a[o],a.kalshi))
        a=Q[Q[o].notna()&Q.kalshi.isna()&Q.novig.isna()]
        if len(a)>200:print('    without K,N: ',cmp(a,a[o],a.own_chance))
    a=Q[Q.kalshi.notna()&Q.novig.notna()];X=np.c_[logit(a.kalshi),logit(a.novig),logit(a.own_chance)];c=[]
    r=np.random.default_rng(1);ga=a.game.to_numpy();ug=np.unique(ga);ix={g:np.flatnonzero(ga==g) for g in ug}
    for _ in range(40):
        i=np.concatenate([ix[g] for g in r.choice(ug,len(ug))]);c.append(LogisticRegression(C=1e4,fit_intercept=False).fit(X[i],a.won.to_numpy()[i]).coef_[0])
    print(' fitted weights K,N,Fan',np.mean(c,0).round(2),'+-',np.std(c,0).round(2))
