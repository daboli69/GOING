import json,math,bisect,re,random
import numpy as np
from datetime import datetime
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-games-yards/'
AL={'WAS':'WSH','LA':'LAR','JAC':'JAX'}
n_=lambda t:AL.get(t,t)
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
def ts(iso): return datetime.fromisoformat(iso.replace('Z','+00:00')).timestamp()
def devig(bid,ask): return ask/(ask+1-bid)
def quote_at(c,t,stale=None):
    """last two-sided candle with end <= t+60 (like common.py); optional max staleness seconds"""
    ends=[x[0] for x in c]; i=bisect.bisect_right(ends,t+60)-1
    while i>=0:
        e,b,a=c[i][0],c[i][1],c[i][2]
        if stale is not None and t-e>stale: return None
        if b is not None and a is not None and 0<b<a<1: return b,a,e
        i-=1
    return None
def boot(vals,games,B=10000,seed=1):
    """game-clustered bootstrap of the pooled mean. returns mean,lo,hi,p(one-sided mean<=0),n_games"""
    vals=np.asarray(vals,float); g=np.asarray(games)
    ug,inv=np.unique(g,return_inverse=True); k=len(ug)
    if k==0: return None
    s=np.bincount(inv,weights=vals,minlength=k); c=np.bincount(inv,minlength=k).astype(float)
    rng=np.random.default_rng(seed); idx=rng.integers(0,k,size=(B,k))
    m=s[idx].sum(1)/c[idx].sum(1)
    return dict(mean=float(vals.mean()),lo=float(np.percentile(m,2.5)),hi=float(np.percentile(m,97.5)),p=float((m<=0).mean()),n_games=int(k),n_bets=int(len(vals)),sd=float(vals.std(ddof=1)) if len(vals)>1 else None)
