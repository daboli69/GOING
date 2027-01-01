"""Shared scorer. load(date, lead=None) -> Fanatics board; rule: chance array -> tickets(); score() grades. See BRIEF.md."""
import numpy as np,pandas as pd,glob,os,math
D=os.path.dirname(os.path.abspath(__file__))+'/data/'
MARK=[(.05,1.664),(.1,1.405),(.2,1.216),(.3,1.126),(.4,1.085),(.5,1.067),(.6,1.073),(.7,1.07),(.8,1.075),(.9,1.065),(1.01,1.047)]
logit=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));sig=lambda x:1/(1+np.exp(-x))
DATES=sorted(os.path.basename(f)[:10] for f in glob.glob(D+'20*.pkl'))
def own(dec):
    """Fanatics' price without its margin (bands measured against Kalshi)."""
    g=np.linspace(.01,.985,400);m=np.array([next(r for h,r in MARK if x<h) for x in g]);q=np.maximum.accumulate(g*m);return np.interp(1/np.asarray(dec,float),q,g)
def load(date,lead=None,path=None):
    B=pd.read_pickle(path or D+date+'.pkl')
    if lead is not None:B=B[B.lead==lead]
    return B.reset_index(drop=True)
OLD=('pts','reb','ast','tpm')
def base(N):
    """Close to the live page: Kalshi's middle 87%, Fanatics 13%; else Fanatics 80% and DraftKings 20%. Points, rebounds, assists, threes only."""
    o=logit(own(N.dec));k=N.kalshi.to_numpy(float);d=N.draftkings.to_numpy(float)
    p=np.where(~np.isnan(k),sig(.87*logit(k)+.13*o),np.where(~np.isnan(d),sig(.8*o+.2*logit(d)),sig(o)));return np.where(N.stat.isin(OLD),p,np.nan)
def tickets(N,chance,entries=5,target=21.,min_legs=3,max_legs=6,lo=1.25,hi=5.,step=.01,used=()):
    """Likeliest ticket at `target` decimal or longer, one leg a game, no player twice. Returns lists of row labels of N."""
    N=N.assign(p=np.asarray(chance,float));N=N[(N.p>.03)&(N.p<.97)&(N.dec>=lo)&(N.dec<=hi)];out=[];W=int(np.ceil(np.log(target)/step));used=set(used)
    for _ in range(entries):
        Q=N[~N.name.isin(used)];best={(0,0):(0.,())}
        for g,G in Q.groupby('game'):
            w=np.floor(np.log(G.dec.to_numpy())/step+1e-9).astype(int);v=np.log(G.p.to_numpy());o={}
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
        s,l=max(c);out.append(list(l));used|=set(N.loc[list(l)].name)
    return out
def closing(N):
    """Judge's chance of a leg: closing middle of Kalshi and Novig; else closing of the other books, else the line's own price without margin."""
    a=np.nanmean(np.stack([N.c_kalshi,N.c_novig]).astype(float),0);b=np.nanmean(np.stack([N.c_pinnacle,N.c_draftkings,N.c_fanduel,N.c_betmgm]).astype(float),0)
    sharp=~np.isnan(a);return np.where(sharp,a,np.where(~np.isnan(b),b,own(N.dec))),sharp|~np.isnan(b)
def rows(date,N,ts,label=''):
    r=[]
    for n,t in enumerate(ts):
        q=N.loc[t];c,ok=closing(q);r.append(dict(label=label,date=date,n=n,legs=len(t),dec=q.dec.prod(),judge=(c*(1-q.void)).prod(),judged=ok.mean(),won=int((q.won==1).all()),hits=int((q.won==1).sum()),exp=float((c*(1-q.void)).sum()),void=int(q.void.max()),new=int((~q.stat.isin(OLD)).sum())))
    return r
def score(r):
    r=pd.DataFrame(r);o=[]
    for l,g in r.groupby('label',sort=False):
        n=g.groupby('date').judge.apply(lambda x:1-(1-x).prod());w=g.groupby('date').won.max()
        o.append(dict(label=l,nights=len(n),tickets=len(g),judge_any=round(100*n.mean(),1),se=round(100*n.std()/max(1,len(n))**.5,1),judge_each=round(100*g.judge.mean(),2),won=int(g.won.sum()),nights_won=int(w.sum()),leg_ratio=round(g.hits.sum()/g.exp.sum(),3),legs=round(g.legs.mean(),1),void=round(100*g.void.mean(),1),judged=round(g.judged.mean(),2),new_legs=int(g.new.sum())))
    return pd.DataFrame(o)
def paired(r,a,b):
    r=pd.DataFrame(r);f=lambda l:r[r.label==l].groupby('date').judge.apply(lambda x:1-(1-x).prod());d=(f(b)-f(a)).dropna();return round(100*d.mean(),2),round(100*d.std()/len(d)**.5,2)
