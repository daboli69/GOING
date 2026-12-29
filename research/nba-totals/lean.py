# The combined lean with a cutoff set on the older games only. python3 lean.py GAMES.csv A.csv B.csv C.csv
import sys,json,numpy as np,pandas as pd
from scipy.stats import binomtest,norm
g=pd.read_csv(sys.argv[1],dtype={'game_id':str}).set_index('game_id');g['dev']=g.home_score+g.away_score-g.total_close;old=g.season<2025;sd={}
for n,f in zip('ABC',sys.argv[2:5]):
    e=pd.read_csv(f,dtype={'game_id':str}).set_index('game_id').edge.reindex(g.index);sd[n]=e[old&(e!=0)].std();g[n]=e/sd[n]
g['all']=g[['A','B','C']].mean(axis=1);print('spreads',{k:round(v,4) for k,v in sd.items()})
f=lambda d:(lambda w,n:f"{w}-{n-w} {100*w/max(n,1):.1f}% [{100*binomtest(w,n).proportion_ci().low:.0f}-{100*binomtest(w,n).proportion_ci().high:.0f}] units at -110 {w*100/110-(n-w):+.1f}" if n else '-')(int((np.sign(d.dev)==np.sign(d['all'])).sum()-0),int((d.dev!=0).sum()))
for q in(.5,.6,.7,.8,.9,.95):
    c=g.loc[old&(g['all']!=0),'all'].abs().quantile(q);d=g[(g['all'].abs()>=c)]
    print(f'strongest {100-100*q:.0f}% (cut {c:.3f}) older',f(d[d.season<2025]),'| HELD',f(d[d.season>=2025]),'|',{y:f(d[d.season==y])[:13] for y in(2025,2026,2027)},'| overs',f(d[(d.season>=2025)&(d['all']>0)]),'unders',f(d[(d.season>=2025)&(d['all']<0)]))
h=g[~old];c=g.loc[old&(g['all']!=0),'all'].abs().quantile(.8);top=h['all'].abs()>=c
print('all held-back overs',(h.dev>0).mean().round(3));print('by month',h[top].groupby(h.date.str[5:7]).apply(f).to_dict());print('spread under 10:',f(h[top&(h.home_spread_close.abs()<10)]),'10+:',f(h[top&(h.home_spread_close.abs()>=10)]))
for w in(('A','B'),('A','C'),('B','C'),('A',),('B',),('C',)):
    x=g[list(w)].mean(axis=1);q=x[old&(x!=0)].abs().quantile(.8);t=h.assign(all=x[~old]);print('without the rest',w,f(t[t['all'].abs()>=q]))
