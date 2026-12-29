# Grades the four searches once (PREREG.md). python3 judge.py CANDIDATES.csv LINES.json A.csv B.csv C.csv D.csv
import sys,json,math,numpy as np,pandas as pd
from scipy.stats import norm
K=['date','athlete_id','game_id'];P=pd.read_csv(sys.argv[1],dtype={'athlete_id':str,'game_id':str});LN=json.load(open(sys.argv[2]));N='ABCD'
P['res']=P.pra-P.proj;P['late']=P.season>=2025
for n,f in zip(N,sys.argv[3:7]):
    x=pd.read_csv(f,dtype={'athlete_id':str,'game_id':str}).drop_duplicates(K);x['why']=x.why.fillna('');P=P.merge(x[K+['edge','lead','why']].rename(columns={'edge':'e'+n,'lead':'l'+n,'why':'w'+n}),on=K,how='left')
    miss=P[(P.proj>=25)]['e'+n].isna().mean();P[['e'+n,'l'+n]]=P[['e'+n,'l'+n]].fillna(0);P['w'+n]=P['w'+n].fillna('');print(n,'missing rows',round(miss,4))
Q=P[P.proj>=25].copy()
def cl(d,u):return math.sqrt((u.groupby(d.date).sum()**2).sum())
def slope(d,c,y='res'):
    x=d[c]-d[c].mean();r=d[y]-d[y].mean();s=(x*x).sum();b=(x*r).sum()/s if s else 0;return b,b*s/max(1e-9,cl(d,x*(r-b*x)))
def gap(d,m,y='res'):
    a,b=d[m],d[~m]
    if len(a)<20:return 0,0,len(a)
    u=pd.concat([(a[y]-a[y].mean())/len(a),-(b[y]-b[y].mean())/len(b)]);g=a[y].mean()-b[y].mean();return g,g/cl(d.loc[u.index],u),len(a)
def lead(D,c,w=1.):
    L0=[];L1=[]
    for _,d in D[D.games_tonight>=3].groupby('date'):
        if len(d)<40 or not d.led.sum():continue
        p=d.chance.clip(1e-6).values;q=p*np.exp(w*d[c].values);q*=1/q.sum();p=p/p.sum();y=d.led.values/d.led.sum();L0.append(-(y*np.log(p)).sum());L1.append(-(y*np.log(q)).sum())
    a=np.array(L0)-np.array(L1);return np.mean(L0),np.mean(L1),a.mean()/(a.std(ddof=1)/math.sqrt(len(a))) if a.std()>0 else 0,len(a)
def show(n,e,l):
    out=None
    for lab,L in(('older',False),('HELD BACK',True)):
        d=Q[Q.late==L];s=slope(d,e);o=Q.loc[~Q.late,e];hi,lo=o[o!=0].quantile(.8),o[o!=0].quantile(.2);t=d[d.place<=10];a,b,c_=gap(d,d[e]>=hi),gap(d,d[e]<=lo),gap(t,t[e]>=hi);f=gap(t,t[e]<=lo);z=lead(P[P.late==L],l)
        print(f"{n:4} {lab:9} slope {s[0]:+.2f} t {s[1]:+.2f} | top fifth {a[0]:+.2f} (t {a[1]:+.1f}, {a[2]}) low fifth {b[0]:+.2f} (t {b[1]:+.1f}, {b[2]}) | top ten: high {c_[0]:+.2f} (t {c_[1]:+.1f}, {c_[2]}) low {f[0]:+.2f} (t {f[1]:+.1f}, {f[2]}) | leading {z[0]:.4f} -> {z[1]:.4f} t {z[2]:+.2f} of {z[3]}")
        if L:out=s[1]
        if L:print('      by season',{y:tuple(round(v,2) for v in slope(d[d.season==y],e)) for y in(2025,2026,2027)},'led in top fifth',int(d[d[e]>=hi].led.sum()),'expected',round(d[d[e]>=hi].chance.sum(),1),'low fifth',int(d[d[e]<=lo].led.sum()),round(d[d[e]<=lo].chance.sum(),1))
    return out
T={n:show(n,'e'+n,'l'+n) for n in N}
o=sorted((norm.sf(t),n) for n,t in T.items());run=0;ok=[]
for i,(p,n) in enumerate(o):
    run=max(run,min(1,p*(4-i)));print(n,'Holm p',round(run,4));ok+=[n] if run<=.05 else []
print('passed',ok);h=Q.late
if ok:
    for w,c in(('e','eALL'),('l','lALL')):
        P[c]=sum(P[w+n]/max(1e-9,P.loc[(~P.late)&(P[w+n]!=0),w+n].std()) for n in ok)/len(ok)
        if w=='l':P[c]*=np.mean([P.loc[(~P.late)&(P[w+n]!=0),w+n].std() for n in ok])
    P['lALL1']=sum(P['l'+n] for n in ok);Q=P[P.proj>=25].copy();show('ALL','eALL','lALL');z=lead(P[P.late],'lALL1');print('sum of leads',[round(v,4) for v in z])
    print('edges correlate\n',Q.loc[Q.late,['e'+n for n in N]].corr().round(2).to_string())
q=[]
for r in Q[Q.season==2027].itertuples():
    l=LN.get(r.date+'|'+r.athlete_id)
    if l and all(l.get(k) is not None for k in('Points','Rebounds','Assists')):q.append((r.Index,r.pra-l['Points']-l['Rebounds']-l['Assists']))
d=Q.loc[[i for i,_ in q]].copy();d['vs']=[v for _,v in q]
for c in['e'+n for n in N]+(['eALL'] if ok else []):s=slope(d,c,'vs');print('against the line',c,f'{s[0]:+.2f} t {s[1]:+.2f} n {len(d)}')
rows=[]
for n in N:
    for w in sorted(set(Q['w'+n])-{''}):
        r=[gap(Q[Q.late==L],Q.loc[Q.late==L,'w'+n]==w) for L in(False,True)];x=Q[Q.late&(Q.place<=10)];rows.append((n,w,*r,gap(x,x['w'+n]==w)))
rows.sort(key=lambda r:-abs(r[3][1]))
print('labels (extra PRA against everyone else)');[print(f"  {n} {w[:60]:60} older {a[0]:+.2f} t {a[1]:+.1f} n {a[2]} | held back {b[0]:+.2f} t {b[1]:+.1f} n {b[2]} | top ten {c[0]:+.2f} t {c[1]:+.1f} n {c[2]}") for n,w,a,b,c in rows]
