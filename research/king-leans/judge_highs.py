# Grades the season-high searches (HIGHS-PREREG.md). python3 judge_highs.py CANDIDATES.csv A=A.csv B=B.csv C=C.csv JOINT=J.csv [--older]   (--older: only the seasons to 2023-24)
import sys,math,numpy as np,pandas as pd
from scipy.stats import norm
K=['date','athlete_id','game_id'];D={'athlete_id':str,'game_id':str};older='--older' in sys.argv;F=[a.split('=',1) for a in sys.argv[2:] if '=' in a];P=pd.read_csv(sys.argv[1],dtype=D);P['late']=P.season>=2025
sig=lambda z:1/(1+np.exp(-z));N=[n for n,_ in F]
for n,f in F:
    x=pd.read_csv(f,dtype=D).drop_duplicates(K);x['why']=x.why.fillna('') if 'why' in x else '';P=P.merge(x[K+['boost','lead','why']].rename(columns={'boost':'b'+n,'lead':'l'+n,'why':'w'+n}),on=K,how='left')
    print(n,'missing',round(P.loc[(P.proj>=20)&(P.gp>=10),'b'+n].isna().mean(),4));P[['b'+n,'l'+n]]=P[['b'+n,'l'+n]].fillna(0);P['w'+n]=P['w'+n].fillna('')
Q=P[(P.proj>=20)&(P.gp>=10)].copy();Q['z']=np.log(Q.base/(1-Q.base))
def tt(u):return u.mean()/(u.std(ddof=1)/math.sqrt(len(u))) if len(u)>2 and u.std()>0 else 0
def ratio(d,w,e):   # result against what was expected, z by night
    if not len(d):return 'none'
    s=(d[w]-d[e]).groupby(d.date).sum();return f"{int(d[w].sum())} vs {d[e].sum():.1f} expected of {len(d)} ({d[w].sum()/max(1e-9,d[e].sum()):.2f}x, z {s.sum()/math.sqrt((s**2).sum()):+.1f})"
def nights(d,c,w=1.):
    a=[];b=[]
    for _,x in d.groupby('date'):
        if not x.led.sum():continue
        y=x.led.to_numpy()/x.led.sum();p=x.final.clip(1e-7).to_numpy();q=p*np.exp(w*x[c].to_numpy());a.append(-(y*np.log(p/p.sum())).sum());b.append(-(y*np.log(q/q.sum())).sum())
    a,b=np.array(a),np.array(b);return a.mean(),b.mean(),tt(a-b)
T={}
for n in N:
    for lab,L in([('older',False)] if older else [('older',False),('HELD BACK',True)]):
        d=Q[Q.late==L];r=sig(d.z+d['b'+n]);y=d.new_high;l0=-(y*np.log(d.base)+(1-y)*np.log(1-d.base));l1=-(y*np.log(r)+(1-y)*np.log(1-r));t=tt((l0-l1).groupby(d.date).sum());o=Q.loc[~Q.late,'b'+n];hi,lo=o.quantile(.8),o.quantile(.2)
        print(f"\n{n} {lab}: log loss {l0.mean():.5f} -> {l1.mean():.5f}, t {t:+.2f}; said {r.sum():.0f}, was {y.sum()}, base {d.base.sum():.0f}");print('   strongest fifth',ratio(d[d['b'+n]>=hi],'new_high','base'));print('   weakest fifth  ',ratio(d[d['b'+n]<=lo],'new_high','base'))
        for g,m in(('top targets and worth a look',d.final>=.04),('long shots',d.final.between(.002,.04))):print(f'   {g}: new highs, strongest fifth',ratio(d[m&(d["b"+n]>=hi)],'new_high','base'),'| won the night',ratio(d[m&(d['b'+n]>=hi)],'led','final'),'| the rest won',ratio(d[m&(d['b'+n]<hi)],'led','final'))
        e=P[P.late==L];z=nights(e,'l'+n);print(f"   winning with lead: {z[0]:.4f} -> {z[1]:.4f} t {z[2]:+.2f}")
        if L:T[n]=t;print('   by season',{int(s):round(float(tt((l0-l1)[d.season==s].groupby(d.date[d.season==s]).sum())),2) for s in(2025,2026,2027)})
print('\nboosts correlate\n',Q[['b'+n for n in N]].corr().round(2).to_string())
if T:
    run=0;print('\nHolm');[print(' ',n,round(run:=max(run,min(1,norm.sf(t)*(len(T)-i))),4)) for i,(n,t) in enumerate(sorted(T.items(),key=lambda x:-x[1]))]
print('\nlabels');
for n in N:
    for w in sorted(set(Q['w'+n])-{''}):print(f"  {n} {w[:50]:50}",*[('| older ' if not L else '| HELD BACK ')+ratio(Q[(Q.late==L)&(Q['w'+n]==w)],'new_high','base') for L in([False] if older else [False,True])])
