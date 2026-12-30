"""Agent C. pick(N): up to five tickets for one night, as lists of N's row index.
Leg chance = price, moved 3/4 of the way to a fitted correction (projection gap + prop lean), times the chance he plays.
Uses only: game, athlete_id, team, date, s, side, line, decimal, chance, base_*, lean, rest, model_plain. Never results or closing prices."""
import os
import numpy as np,pandas as pd
from scipy.stats import nbinom
def best(dc,p,grp,target=21.0,lo=3,hi=6,step=.004):
    """likeliest set of lo..hi legs, one per group, product of dc >= target. returns row positions"""
    W=int(np.ceil(np.log(target)/step-1e-9));w=np.minimum(W,np.floor(np.log(dc)/step+1e-9).astype(int));v=np.log(p);NEG=-1e9
    F=np.full((hi+1,W+1),NEG);F[0,0]=0;back=[]
    for g in np.unique(grp):
        ix=np.where(grp==g)[0];o=ix[np.lexsort((-v[ix],-w[ix]))];keep=[];top=NEG
        for i in o:
            if v[i]>top:keep.append(i);top=v[i]
        G=F.copy();C=np.full((hi+1,W+1),-1,np.int32);Pq=np.zeros((hi+1,W+1),np.int32)
        for i in keep:
            a=w[i];H=F[:-1]+v[i]                       # H[n,x] -> n+1, min(W,x+a)
            if a<W:
                T=H[:,:W-a];S=G[1:,a:W];m=T>S
                if m.any():S[m]=T[m];C[1:,a:W][m]=i;Pq[1:,a:W][m]=np.broadcast_to(np.arange(W-a),m.shape)[m]
            z=H[:,W-a:];j=z.argmax(1);t=z[np.arange(hi),j]
            for n in range(hi):
                if t[n]>G[n+1,W]:G[n+1,W]=t[n];C[n+1,W]=i;Pq[n+1,W]=W-a+j[n]
        F=G;back.append((C,Pq))
    n=lo+int(F[lo:,W].argmax())
    if F[n,W]<NEG/2:return None
    x=W;out=[]
    for C,Pq in reversed(back):
        if C[n,x]>=0:i=C[n,x];x=Pq[n,x];out.append(int(i));n-=1
    return out
def many(dc,p,grp,who,entries=5,reuse=0.,reuse_max=2,**k):
    """reuse=0: a player is used once a night. otherwise chance of a used player's legs is multiplied by reuse"""
    out=[];cnt={}
    for _ in range(entries):
        c=np.array([cnt.get(a,0) for a in who]);ok=c==0 if not reuse else c<reuse_max
        ix=np.where(ok)[0]
        if len(ix)<3:break
        q=p[ix]*np.where(c[ix]>0,reuse,1.) if reuse else p[ix]
        t=best(dc[ix],q,grp[ix],**k)
        if t is None:break
        t=[int(ix[i]) for i in t]
        if any(set(t)==set(o) for o in out):break
        out.append(t)
        for i in t:cnt[who[i]]=cnt.get(who[i],0)+1
    return out
H=os.path.dirname(os.path.abspath(__file__));S=['pts','reb','ast','tpm']
C={'pts':(-1.893,1.378),'reb':(1.6501,.6124),'ast':(1.4989,.8954),'tpm':(1.3786,1.6515)}
B0,BU,BL,ADJ=-.0207,.2613,.9436,.75            # fitted on Nov 13 - Dec 20, then shrunk by ADJ
V0,VB,VM=-3.4354,1.2411,1.5082                 # he sits: base, team played yesterday, he missed his team's last game
TARGET,THIN_TARGET,LO,HI=21.0,23.0,1.25,8.0
LAST=pd.read_csv(os.path.join(H,'last_proj.csv'),dtype={'athlete_id':str}).set_index('athlete_id')
GAME=pd.read_csv(os.path.join(H,'last_game.csv'),dtype={'athlete_id':str}).set_index('athlete_id')
logit=lambda p:np.log(np.clip(p,.005,.995)/(1-np.clip(p,.005,.995)));sig=lambda x:1/(1+np.exp(-x))
def chances(N,missed=None):
    """chance that each leg pays (he plays AND it hits)"""
    a=N.athlete_id.astype(str).to_numpy();s=N.s.to_numpy();over=(N.side=='Over').to_numpy();l=logit(N.chance.to_numpy(float));u=N.model_plain.to_numpy(float).copy();ln=N.lean.to_numpy(float).copy()
    # no projection in the file = he may be sitting. Never use the gap itself: fall back to his last known projection and lean
    for i in np.where(np.isnan(u)|np.isnan(ln))[0]:
        if a[i] in LAST.index and s[i] in C:
            r=LAST.loc[a[i]]
            if np.isnan(u[i]) and r['base_'+s[i]]==r['base_'+s[i]]:
                m=max(r['base_'+s[i]],.02);k=np.exp(C[s[i]][0]+C[s[i]][1]*np.log(m));q=nbinom.sf(np.floor(N.line.iloc[i]),k,k/(k+m));u[i]=min(.99,max(.01,q if over[i] else 1-q))
            if np.isnan(ln[i]):ln[i]=r['lean_'+s[i]]
    gap=np.where(np.isnan(u),0,logit(np.where(np.isnan(u),.5,u))-l);ln=np.nan_to_num(ln)*np.where(over,1,-1)
    p=sig(l+B0+ADJ*(BU*gap+BL*ln))
    rest=N.groupby('team').rest.transform('min').to_numpy(float);b2b=(rest==1)*1.
    if missed is None:                        # only known when the frozen table still covers his team's last game
        missed=np.zeros(len(N));d=pd.to_datetime(N.date).to_numpy()
        for i in range(len(N)):
            if a[i] in GAME.index and rest[i]==rest[i]:
                g=GAME.loc[a[i]]
                if g.team_abbreviation==N.team.iloc[i] and (d[i]-np.datetime64(g['last']))/np.timedelta64(1,'D')==rest[i]:missed[i]=g.m1
    return p*(1-sig(V0+VB*b2b+VM*np.asarray(missed,float)))
def pick(N,missed=None):
    p=chances(N,missed);d=N.decimal.to_numpy(float);ok=np.where((d>=LO)&(d<=HI)&(p>.03)&(p<.97))[0]
    if not len(ok):return []
    who=N.athlete_id.astype(str).to_numpy()[ok];g=pd.factorize(N.game.to_numpy()[ok])[0];thin=len(np.unique(g))<3
    t=many(d[ok],p[ok],pd.factorize(who)[0] if thin else g,who,target=THIN_TARGET if thin else TARGET)
    return [[N.index[ok[i]] for i in x] for x in t]
