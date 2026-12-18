"""Shared pieces copied from research/jackpot-construction/backtest.py: Kalshi calibration, Fanatics price model, exact ticket search."""
import json,math,collections
import numpy as np
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
def amer(p): return -100*p/(1-p) if p>=.5 else 100*(1-p)/p
KCAL=[(-1e9,-1000,.986),(-1000,-500,1.005),(-500,-300,1.0),(-300,-150,.998),(-150,150,1.003),(150,400,.971),(400,1000,.936),(1000,1e9,.82)]
def kfair(price):
    a=int(str(price).replace('+','')); p=imp(price)
    for lo,hi,c in KCAL:
        if lo<=a<hi: return min(.995,p*c)
    return p*.82
FB=[0,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]
def fanatics_model(matched_path):
    M=json.load(open(matched_path)); fan=[]
    for lo,hi in zip(FB,FB[1:]):
        c=[m for m in M if lo<=m['fair']<hi]
        fan.append((lo,hi,math.exp(sum(math.log(m['implied']/m['fair']) for m in c)/len(c)) if len(c)>=10 else None,len(c)))
    def implied(f):
        for lo,hi,r,n in fan:
            if lo<=f<hi and r: return min(.999,f*r)
        return f*[r for *_,r,n in fan if r][-1]
    return implied
T=math.log(21)
DELTA=0.005; BMAX=int(math.ceil(T/DELTA)); KMAX=9
def solve(cands,ok=lambda c:True,special=lambda c:False,kmin=3,kmax=8,fmin=0,fmax=2):
    """Exact best ticket: one leg per game (so distinct players), price rounded down to a 0.005 log grid (never
    overstated), at least kmin and at most kmax legs, between fmin and fmax 'special' legs. Minimizes sum -log(fair)."""
    games=collections.defaultdict(list)
    for c in cands:
        if ok(c): games[c['game']].append(c)
    INF=1e18
    best=np.full((KMAX+1,3,BMAX+1),INF); best[0,0,0]=0
    trail=[]
    for g,legs in games.items():
        new=best.copy(); choice=np.full(best.shape,-1,dtype=np.int32); src=np.zeros(best.shape+(3,),dtype=np.int32)
        for li,c in enumerate(legs):
            sft=int(math.floor(math.log(c['d'])/DELTA)); loss=-math.log(c['f']); fl=1 if special(c) else 0
            if sft<=0: continue
            for k in range(KMAX):
                for f in range(3-fl):
                    row=best[k,f]
                    cand=np.full(BMAX+1,INF); b_src=np.arange(BMAX+1)
                    if sft<BMAX:
                        cand[sft:BMAX]=row[0:BMAX-sft]+loss
                    tail=row[max(0,BMAX-sft):BMAX+1]; j=int(np.argmin(tail)); cand[BMAX]=tail[j]+loss
                    srcb=np.full(BMAX+1,-1); 
                    if sft<BMAX: srcb[sft:BMAX]=np.arange(0,BMAX-sft)
                    srcb[BMAX]=max(0,BMAX-sft)+j
                    tgt=new[k+1,f+fl]; better=cand<tgt-1e-15
                    if better.any():
                        tgt[better]=cand[better]; choice[k+1,f+fl][better]=li
                        src[k+1,f+fl][better]=np.stack([np.full(better.sum(),k),np.full(better.sum(),f),srcb[better]],axis=1)
        trail.append((legs,choice,src)); best=new
    opts=[(best[k,f,BMAX],k,f) for k in range(kmin,min(kmax,KMAX)+1) for f in range(fmin,fmax+1) if best[k,f,BMAX]<INF/2]
    if not opts: return None
    _,k,f=min(opts); b=BMAX; out=[]
    for legs,choice,src in reversed(trail):
        li=choice[k,f,b]
        if li>=0:
            out.append(legs[li]); k,f,b=(int(x) for x in src[k,f,b])
    return out[::-1]
