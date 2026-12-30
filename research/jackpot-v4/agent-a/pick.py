"""Agent A. pick(N): up to five tickets. Leg chance = price, pulled to the player's own ladder of prices, to our projection and to
Fanatics' own price, times the chance he plays. Never looks at value/void/won/*_close; never uses 'projection missing' as a sign."""
import os,json
import numpy as np,pandas as pd
from scipy.stats import nbinom
LADDER,MODEL,OWN=.15,.20,.15                 # pulls in log odds
SIT_REGULAR,SIT_OTHER,SIT_NO_KALSHI,SIT_STALE=.013,.042,.40,.75
STALE_MIN=90;TARGET=21.001;STEP=.01;LO,HI=1.25,5.;MIN_LEGS,MAX_LEGS=3,6
PAR={'pts':(-1.893,1.378),'reb':(1.6501,.6124),'ast':(1.4989,.8954),'tpm':(1.3786,1.6515)}
MU=np.exp(np.linspace(np.log(.25),np.log(42),170));SM=np.array([.35,.6,1.,1.7,3.])
logit=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));sig=lambda x:1/(1+np.exp(-x))
_H=os.path.join(os.path.dirname(os.path.abspath(__file__)),'hist.json')
HIST=json.load(open(_H)) if os.path.exists(_H) else {}   # to Dec 20: share of his team's last 10 played, last projection
_T={}
def _table(s):
    if s not in _T:
        c0,c1=PAR[s];k=np.arange(70);n0=np.exp(c0+c1*np.log(MU));_T[s]=np.stack([logit(nbinom.sf(k[None],(n0*m)[:,None],(n0*m/(n0*m+MU))[:,None])) for m in SM])
    return _T[s]
def ladder(N,y):
    """log odds of each leg on the one curve that best fits all of that player's prices for the stat"""
    over=N.side.eq('Over').to_numpy();v=np.where(over,y,-y);k=np.floor(N.line.to_numpy(float)).astype(int).clip(0,69);out=np.array(y,float);pen=.04*np.log(SM)**2
    for (a,s),ix in N.groupby(['athlete_id','s']).indices.items():
        ks,inv=np.unique(k[ix],return_inverse=True)
        if len(ks)<2:continue
        m=np.bincount(inv,v[ix])/np.bincount(inv);w=4*sig(m)*(1-sig(m));T=_table(s);t=((T[:,:,ks]-m)**2*w).sum(2)+pen[:,None];i=np.unravel_index(t.argmin(),t.shape);out[ix]=T[i[0],i[1],ks][inv]
    return np.where(over,out,-out)
def chances(N,hist=None):
    """(chance if he plays, chance he sits), arrays on N's rows"""
    hist=HIST if hist is None else hist;l=logit(N.chance.to_numpy(float));over=N.side.eq('Over').to_numpy()
    dc=np.clip(ladder(N,l)-l,-1,1)
    mp,ml=N.model_plain.to_numpy(float).copy(),N.model_lean.to_numpy(float).copy()
    for i in np.flatnonzero(~np.isfinite(mp)):
        h=hist.get(str(N.athlete_id.iloc[i]));s=N.s.iloc[i]
        if h is None or h.get(s) is None or not h[s]>0:continue
        c0,c1=PAR[s];n=np.exp(c0+c1*np.log(h[s]));q=nbinom.sf(np.floor(N.line.iloc[i]),n,n/(n+h[s]));mp[i]=q if over[i] else 1-q
    ml=np.where(np.isfinite(ml),ml,mp);dm=np.nan_to_num(np.clip(logit(mp)-l,-1.5,1.5)+logit(ml)-logit(mp))
    own=np.nan_to_num(np.clip(logit(N.own_chance.to_numpy(float))-l,-1,1));p=sig(l+LADDER*dc+MODEL*dm+OWN*own)
    a=N.athlete_id.astype(str);reg=a.map(lambda x:(hist.get(x) or {}).get('play10',0)>=.95).to_numpy()
    sit=np.where(reg,SIT_REGULAR,SIT_OTHER)
    if N.last_quote.max()==0:                # only hour-before snapshots say anything about quotes
        no=(~N.kalshi_mid.notna().groupby(a).transform('any')).to_numpy();old=(N.price_age_min.groupby(a).transform('min')>STALE_MIN).to_numpy()
        if pd.Series(no).groupby(a.to_numpy()).first().mean()>.4:no[:]=False   # Kalshi missing for everyone: no information
        sit=np.where(old,SIT_STALE,np.where(no,SIT_NO_KALSHI,sit));sit=np.where(old&no,.97,sit)
    return p,sit
def search(N,p,entries=5,target=TARGET):
    N=N.assign(p=p);N=N[(N.p>.03)&(N.p<.97)&N.decimal.between(LO,HI)];W=int(np.ceil(np.log(target)/STEP));out=[];used=set()
    for _ in range(entries):
        best={(0,0):(0.,())}
        for g,G in N[~N.athlete_id.isin(used)].groupby('game'):
            o={}
            for a,b,i in zip(np.floor(np.log(G.decimal.to_numpy())/STEP).astype(int),np.log(G.p.to_numpy()),G.index):
                if a not in o or b>o[a][0]:o[a]=(b,i)
            keep=[];top=-9
            for a in sorted(o,reverse=True):
                if o[a][0]>top:keep.append((a,*o[a]));top=o[a][0]
            new=dict(best)
            for (n,x),(s,l) in best.items():
                if n>=MAX_LEGS:continue
                for a,b,i in keep:
                    q=(n+1,min(W,x+a));t=s+b
                    if q not in new or t>new[q][0]:new[q]=(t,l+(i,))
            best=new
        c=[(s,l) for (n,x),(s,l) in best.items() if n>=MIN_LEGS and x>=W]
        if not c:break
        s,l=max(c);out.append(list(l));used|=set(N.loc[list(l)].athlete_id)
    return out
def pick(N,hist=None):
    p,sit=chances(N,hist);return search(N,p*(1-sit))
