from frozen import *
g,r,q,qro=load();rng=np.random.default_rng(1);a,b,c=A(g),B(g,r,q,qro,2024),C(g)
for s,wk in((2024,6),(2025,1),(2026,10)):
    W=(s-FIRST)*30+wk;h=g.copy();m=(h.w>=W).values;h['result']=h.result.astype(float);h['spread_line']=h.spread_line.astype(float)
    h.loc[m,'result']=rng.normal(0,14,m.sum()).round();h.loc[m,'spread_line']=rng.normal(0,6,m.sum())
    q2=q.copy();f=((q2.season-FIRST)*30+q2.week>=W).values
    for k in('passing_epa','attempts'):q2.loc[f,k]=rng.permutation(q2.loc[f,k].values)
    r2=r[r.w<=W];hh=h[h.w<=W]
    e=[np.abs(x-y)[(h.w==W).values[:len(x)]].max() for x,y in((A(h),a),(C(h),c))];t=np.flatnonzero((hh.w==W).values);bb=B(hh.reset_index(drop=True),r2,q2,qro,s)
    print(s,wk,'largest change in points A,C,B',np.round(e,9),np.nanmax(np.abs(bb[t]-b[t])).round(9))
