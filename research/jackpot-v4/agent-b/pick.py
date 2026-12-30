"""Agent B. pick(N): up to five tickets at decimal 21+ for one night's board. Uses only prices known when betting:
decimal, own_chance, fair, kalshi, kalshi_mid, price_age_min. Never the projection columns: they are empty for players who sat."""
import numpy as np,pandas as pd
from itertools import combinations
sig=lambda x:1/(1+np.exp(-x));logit=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)))
_C={}
def combos(n,k):
    if (n,k) not in _C:_C[n,k]=np.array(list(combinations(range(n),k)),dtype=np.int16).reshape(-1,k)
    return _C[n,k]
def sit(N):
    """Chance that he sits: 40% when Kalshi lists nothing for him, or his Fanatics prices are over two hours old; otherwise 2.5%."""
    kal=N.kalshi.notna().groupby(N.athlete_id).transform('max');old=N.price_age_min.fillna(1).groupby(N.athlete_id).transform('median')>120
    return np.where(~kal.astype(bool)|old,.4,.025)
def chance(N,wm=.87,wd=.2,mid='kalshi_mid'):
    """Tight Kalshi middle nearly alone; otherwise Fanatics' own price with a small pull to the other book."""
    o=logit(N.own_chance);m=logit(N[mid]);f=logit(N.fair);return sig(np.where(N[mid].notna(),wm*m+(1-wm)*o,np.where(N.fair.notna(),wd*f+(1-wd)*o,o)))
SIZE={3:85,4:55,5:38,6:25}
def search(N,p=None,v=None,entries=5,target=21.,sizes=(3,4,5),share='cost',maxedge=1.10,per_game=1,lo=1.2,hi=8.,lam=1.07,needfair=False,maxshare=9,size=SIZE,cap=None,pen=.08,rounds=2):
    p=chance(N) if p is None else np.asarray(p,float);v=sit(N) if v is None else np.asarray(v,float);d=N.decimal.to_numpy()
    ok=(p*d<=maxedge)&(d>=lo)&(d<=hi)&(p>.03)&(p<.97)
    if needfair:ok&=N.fair.notna().to_numpy()
    q=p*(1-v);ld=np.log(d);lq=np.log(q);I=np.flatnonzero(ok)
    # best line of each player, stat, side for each trade-off
    key=(N.athlete_id.astype(str)+N.stat+N.side).to_numpy()
    ath=N.athlete_id.astype(str).to_numpy();game=N.game.astype(str).to_numpy();stat=N.stat.to_numpy();side=N.side.to_numpy();line=N.line.to_numpy(float);S={};ng=len(np.unique(game))
    for k in sizes:
        sc=lq+lam*ld-pen*np.abs(ld-np.log(target)/k);keep=[];cnt={};pc={}
        for i in I[np.argsort(-sc[I],kind='stable')]:
            if cnt.get(key[i],0)>=2 or pc.get(game[i],0)>=(cap or max(4,int(np.ceil(1.6*size[k]/ng)))):continue
            cnt[key[i]]=cnt.get(key[i],0)+1;pc[game[i]]=pc.get(game[i],0)+1;keep.append(i)
            if len(keep)>=size[k]:break
        S[k]=np.array(keep,int)
    K=np.unique(np.concatenate(list(S.values())))
    if len(K)<3:return []
    gi=pd.factorize(game[K])[0];ai=pd.factorize(ath[K])[0];T=[];W=6;u=gi if per_game==1 else ai
    for k in sizes:
        if len(S[k])<k:continue
        c=np.searchsorted(K,S[k]).astype(np.int16)[combos(len(S[k]),k)];c=c[ld[K][c].sum(1)>=np.log(target)+1e-9];s=np.sort(u[c],1);c=c[(s[:,1:]!=s[:,:-1]).all(1)]
        if len(c):T.append(np.c_[c,np.full((len(c),W-k),-1,np.int16)])
    if not T:return []
    T=np.concatenate(T);l=np.append(lq[K],0.)[T].sum(1);o=np.argsort(-l,kind='stable')[:60000];T=T[o];P=np.exp(l[o]);n=len(K)
    # pair table: factor J[i,j] = P(both)/P(i)P(j) for a leg in one ticket and a leg in another
    qk=q[K];pk=p[K];J=np.ones((n+1,n+1));same=ai[:,None]==ai[None,:]
    for i in range(n):
        for j in range(n):
            if not same[i,j]:continue
            if stat[K[i]]!=stat[K[j]]:J[i,j]=1/(1-v[K[i]]);continue
            if side[K[i]]==side[K[j]]:b=min(pk[i],pk[j])
            else:
                u,w=(i,j) if side[K[i]]=='Under' else (j,i);b=max(0,pk[u]+pk[w]-1) if line[K[u]]>line[K[w]] else 0.
            J[i,j]=b/(pk[i]*pk[j])/(1-v[K[i]])
    members=np.zeros((len(T),n+1),bool);members[np.arange(len(T))[:,None],T]=1;members[:,n]=0;A=np.zeros((n+1,ai.max()+1),bool);A[np.arange(n),ai]=1;memo={}
    def loss(b):
        if b not in memo:
            t=[x for x in T[b] if x>=0];f=np.ones(len(T))
            for x in t:f*=np.prod(J[T,x],1)
            z=P*P[b]*f
            if share=='none':z[A[T][:,:,ai[t]].any((1,2))]=9
            elif share=='leg':z[members[:,t].any(1)]=9
            z[members[:,t].sum(1)>=min(len(t),maxshare)]=9;z[b]=9;memo[b]=z
        return memo[b]
    # greedy, then each ticket is chosen again given the other four
    got=[];C=np.zeros(len(T))
    for r in range(1+rounds):
        for e in range(entries):
            if r and e<len(got):C=C-loss(got[e])
            elif r:continue
            b=int(np.argmax(P-C))
            if P[b]-C[b]<=0:
                if r:C=C+loss(got[e])
                continue
            if r:got[e]=b
            else:got.append(b)
            C=C+loss(b)
    return [[N.index[K[x]] for x in T[b] if x>=0] for b in got]

def pick(N):
    N=N.drop(columns=[c for c in N.columns if c in ('value','void','won') or c.endswith('_close')])
    a=search(N)
    if len(a)<5 and N.athlete_id.nunique()>=3:
        b=search(N,per_game=0);a=b if len(b)>len(a) else a      # one- or two-game nights
    return a
