import json,math,bisect,random
from datetime import datetime
import numpy as np
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/cbb/'
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
def ts(iso): return datetime.fromisoformat(iso.replace('Z','+00:00')).timestamp()
def prop(a,c): return a/(a+c)
def quote_at(cs,t,maxage):
    """last two-sided quote with candle end <= t+60 and end >= t-maxage: (bid,ask,end)"""
    ends=[c[0] for c in cs]
    i=bisect.bisect_right(ends,t+60)-1
    while i>=0:
        e,b,a=cs[i][0],cs[i][1],cs[i][2]
        if e<t-maxage: return None
        if b is not None and a is not None and 0<b<a<1: return b,a,e
        i-=1
    return None
def cum_vol(cs,t):
    return sum((c[3] or 0) for c in cs if c[0]<=t+60)
def load():
    C1=json.load(open(S+'candles1m.json'));CH=json.load(open(S+'candles1h.json'))
    rows=json.load(open(S+'pickrows.json'));return rows,C1,CH
def get_quote(tk,t,C1,CH,maxage):
    q=quote_at(C1.get(tk,[]),t,maxage)
    if q is None: q=quote_at(CH.get(tk,[]),t,maxage)
    return q
def side_px(q,yes):
    b,a,e=q
    return (a,prop(a,1-b)) if yes else (1-b,1-prop(a,1-b))   # (entry ask, fair devig prob of this side)
def clv_row(r,C1,CH,capage=3*3600,closeage=2*3600):
    tc=ts(r['at']);t0=ts(r['start'])
    q=get_quote(r['ticker'],tc,C1,CH,capage);c=quote_at(C1.get(r['ticker'],[]),t0-60,closeage)
    if q is None or c is None or c[2]<=q[2]-0: pass
    if q is None or c is None: return None
    ask,pm=side_px(q,r['yes']);_,pc=side_px(c,r['yes'])
    f=fee(ask)
    return dict(ask=ask,fee=f,pmid_cap=pm,pclose=pc,clv=100*(pc-(ask+f)),gross=100*(pc-ask),spread_cap=q[1]-q[0],age=tc-q[2],close_spread=c[1]-c[0],qb=q[0],qa=q[1])
def boot_mean(vals,groups,B=4000,seed=1):
    """game-clustered bootstrap: mean, 95% pct CI, one-sided p for H0 mean<=0"""
    v=np.asarray(vals,float);g=np.asarray(groups)
    u,inv=np.unique(g,return_inverse=True)
    sums=np.bincount(inv,weights=v);cnt=np.bincount(inv).astype(float)
    rng=np.random.default_rng(seed);k=len(u)
    ix=rng.integers(0,k,(B,k))
    ms=sums[ix].sum(1)/cnt[ix].sum(1)
    m=v.mean()
    p=float(((ms-m)>=m).mean())
    return float(m),float(np.percentile(ms,2.5)),float(np.percentile(ms,97.5)),max(p,1/B)
