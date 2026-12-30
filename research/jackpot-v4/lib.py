"""Shared by all three agents. board(): every leg a night at Fanatics' price (real from Dec 16, estimated from Kalshi/DraftKings before). tickets(): today's method. score(): grades any tickets."""
import numpy as np,pandas as pd,json,sys
MARK=[(.05,1.664),(.1,1.405),(.2,1.216),(.3,1.126),(.4,1.085),(.5,1.067),(.6,1.073),(.7,1.07),(.8,1.075),(.9,1.065),(1.01,1.047)]
dec=lambda a:np.where(np.asarray(a,float)>0,1+np.asarray(a,float)/100,1-100/np.where(np.asarray(a,float)==0,-1,np.asarray(a,float)))
logit=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));sig=lambda x:1/(1+np.exp(-x))
def board(path):
    L=pd.read_csv(path,dtype={'game':str,'athlete_id':str},low_memory=False)
    real=set(L[L.src=='Fanatics'].date);k=['date','game','athlete_id','stat','side','line']
    F=L[L.src=='Fanatics'].sort_values('price',ascending=False).drop_duplicates(k).copy();F['decimal']=dec(F.price);F['real']=1
    E=L[(L.src!='Fanatics')&~L.date.isin(real)&L.fair.notna()].drop_duplicates(k).copy();m=np.array([next(r for hi,r in MARK if f<hi) for f in E.fair]) if len(E) else np.array([]);E['decimal']=1/np.minimum(.99,E.fair*m);E['real']=0
    B=pd.concat([F,E],ignore_index=True);B['chance']=B.fair.where(B.fair.notna(),B.own_chance);return B
def tickets(N,chance,entries=5,target=23.,min_legs=3,max_legs=6,lo=1.25,hi=5.,same_player=False,step=.02):
    """One night's board N, `chance` an array on its rows. Likeliest ticket at `target` decimal or longer, one leg a game, then again without the players used."""
    N=N.assign(p=np.asarray(chance,float)).query('p>.03 and p<.97 and decimal>=@lo and decimal<=@hi');out=[];W=int(np.ceil(np.log(target)/step));used=set()
    for _ in range(entries):
        Q=N[~N.athlete_id.isin(used)] if not same_player else N;best={(0,0):(0.,())}
        for g,G in Q.groupby('game'):
            w=np.floor(np.log(G.decimal.to_numpy())/step).astype(int);v=np.log(G.p.to_numpy());o={}
            for a,b,i in zip(w,v,G.index):
                if a not in o or b>o[a][0]:o[a]=(b,i)
            keep=[];top=-9
            for a in sorted(o,reverse=True):
                if o[a][0]>top:keep.append((a,*o[a]));top=o[a][0]
            new=dict(best)
            for (n,x),(s,l) in best.items():
                if n>=max_legs:continue
                for a,b,i in keep:
                    q=(n+1,min(W,x+a));t=s+b
                    if q not in new or t>new[q][0]:new[q]=(t,l+(i,))
            best=new
        c=[(s,l) for (n,x),(s,l) in best.items() if n>=min_legs and x>=W]
        if not c:break
        s,l=max(c);out.append(list(l));used|=set(N.loc[list(l)].athlete_id)
    return out
def score(B,T,name='',show=True):
    """T: {date: [[row index,...],...]}. A void loses the entry. hit/chance uses the price's chance, not yours."""
    r=[]
    for d,ts in T.items():
        for t in ts:
            q=B.loc[t];r.append(dict(date=d,real=q.real.min(),n=len(t),decimal=q.decimal.prod(),p=q.chance.prod(),won=int(q.won.min()),legs_hit=q.won.sum(),legs_p=q.chance.sum(),void=int(q.void.max()),miss1=int(q.won.sum()==len(t)-1)))
    r=pd.DataFrame(r);g=r.groupby('date');any_p=1-g.p.apply(lambda x:(1-x).prod())
    o=dict(name=name,nights=g.ngroups,entries=len(r),won=int(r.won.sum()),expected=round(r.p.sum(),2),nights_hit=int(g.won.max().sum()),nights_expected=round(any_p.sum(),2),legs=int(r.n.sum()),leg_ratio=round(r.legs_hit.sum()/r.legs_p.sum(),3),chance_per_ticket=round(r.p.mean(),4),one_short=int(r.miss1.sum()),void_tickets=int(r.void.sum()),short_of_21=int((r.decimal<21).sum()))
    if show:print(o)
    return o,r
def today(N):
    """The page's chance: the price pulled 18% toward the projection, one leg a game, +2200."""
    m=N.model_plain.fillna(N.chance);l=logit(N.chance);return sig(l+.18428*(logit(m)-l))
if __name__=='__main__':
    B=board(sys.argv[1]);import time;t=time.time()
    for name,f in(('price only',lambda N:N.chance),('today',today)):
        T={d:tickets(N,f(N)) for d,N in B.groupby('date')};score(B,T,name);score(B,{d:x for d,x in T.items() if B[B.date==d].real.max()},name+' (real prices)')
    print(round(time.time()-t),'s')
