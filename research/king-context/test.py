# python3 -I test.py FACTS_DIR BOARD   (tests of PREREG.md for one board)
import json,math,sys,numpy as np
from scipy.optimize import minimize
from scipy.stats import norm
from collections import defaultdict
D,K=sys.argv[1:3];TM=json.load(open(D+'/teams.json'));MIN=dict(pra=25,pts=18,reb=8,ast=5)[K]
S=[(y,*x) for y in range(2019,2028) for x in json.load(open(f'{D}/facts-{y}.json'))]
med={y:np.median([r[8] for s in S if s[0]==y for r in s[4] if r[8]]) for y in range(2019,2028)}
TEAM={}
for side,who in((3,'His team'),(4,'Opponent')):
    a='t' if side==3 else 'o'
    TEAM.update({a+'over':(f'{who}: 7+ of last 10 over',side,lambda t:t.get('over',0)>=7),a+'under':(f'{who}: 7+ of last 10 under',side,lambda t:t.get('under',0)>=7),
     a+'cov':(f'{who}: covered 7+ of last 10',side,lambda t:t.get('cov',0)>=7),a+'miss':(f'{who}: missed 7+ of last 10 spreads',side,lambda t:t.get('miss',0)>=7),
     a+'hi':(f'{who}: last 10 average 6+ above the total',side,lambda t:t.get('dev',0)>=6),a+'lo':(f'{who}: last 10 average 6+ below the total',side,lambda t:t.get('dev',0)<=-6),
     a+'s3':(f'{who}: three straight overs',side,lambda t:t.get('s3')==1),a+'u3':(f'{who}: three straight unders',side,lambda t:t.get('s3')==-1),
     a+'rh':(f'{who}: season over rate 58%+',side,lambda t:t.get('rate',.5)>=.58),a+'rl':(f'{who}: season over rate 42% or less',side,lambda t:t.get('rate',.5)<=.42)})
SP=['close','favorite 5+','underdog 5+'];TT=['high total','middle total','low total'];DF=['soft defense','average defense','hard defense']
cells=[(a,b,c) for a in range(3) for b in range(3) for c in range(3)]
two=[(a,b,None) for a in range(3) for b in range(3)]+[(a,None,c) for a in range(3) for c in range(3)]+[(None,b,c) for b in range(3) for c in range(3)]
LAB=[v[0] for v in TEAM.values()]+['Both teams 6+ of last 10 over','Both teams 6+ of last 10 under','Trends page points to the Over','Trends page points to the Under']+[' + '.join(n[i] for n,i in zip((SP,TT,DF),c) if i is not None) for c in cells+two]+['Beats projection in similar games','Falls short in similar games']
GRP=['team']*(len(TEAM)+4)+['combo']*54+['similar']*2
hist=defaultdict(list);NIGHT=[];PL=[]
for y,date,n,best,rows in S:
    add=[];R=[]
    for r in rows:
        pid,name,g,t,o,home,spot,sp,tot,over,st=r;pj,ch,ease,v,cs=st[K];a=TM.get(g+'|'+t,{});b=TM.get(g+'|'+o,{});rel=tot-med[y] if tot else None
        x=[f(a if side==3 else b) for _,side,f in TEAM.values()];x+=[a.get('over',0)>=6 and b.get('over',0)>=6,a.get('under',0)>=6 and b.get('under',0)>=6]
        ms=[m for m in(a.get('mine'),b.get('mine')) if m];m=max(ms,key=lambda m:m[1])[0] if ms else 0;x+=[m==1,m==-1]
        c=(None if sp is None else 1 if sp<=-5 else 2 if sp>=5 else 0,None if over is None else 0 if over>=4 else 2 if over<=-4 else 1,0 if ease>=1.04 else 2 if ease<=.96 else 1)
        x+=[all(q is None or q==p for p,q in zip(c,d)) for d in cells+two]
        H=[h for h in hist[pid] if h[0]>=y-3];sim=[h[4] for h in H if sp is not None and rel is not None and h[1] is not None and h[2] is not None and abs(h[1]-sp)<=4 and abs(h[2]-rel)<=6 and abs(h[3]-ease)<=.05]
        al=[h[4] for h in H];s=sum(sim)/(len(sim)+10);w=sum(al)/(len(al)+10);ms_=np.mean(sim) if sim else 0;rest=(sum(al)-sum(sim))/max(1,len(al)-len(sim))
        x+=[len(sim)>=4 and ms_>=.1 and ms_-rest>.05,len(sim)>=4 and ms_<=-.1 and ms_-rest<-.05]
        rec=dict(y=y,date=date,x=np.array(x,float),old=np.array([int(q) for q in cs],float),pj=pj,ch=ch,v=v,s=s,w=w,n=len(sim),id=pid,g=g,name=name);R.append(rec)
        if pj>=MIN:PL.append(rec)
        if pj>=MIN*.5:add.append((pid,(y,sp,rel,ease,(v-pj)/pj)))
    for p,h in add:hist[p].append(h)
    if n>=3 and len(R)>=40:
        F=[r for r in R if r['ch']>.0005 or r['v']==best[K]];yv=np.array([1. if r['v']==best[K] else 0 for r in F])
        if yv.sum():NIGHT.append((y,date,np.log([max(r['ch'],1e-4) for r in F]),np.array([r['old'] for r in F]),np.array([np.r_[r['x'],r['s'],r['w']] for r in F]),yv/yv.sum(),[r['id'] for r in F]))
soft=lambda z:(lambda e:e/e.sum())(np.exp(z-z.max()))
def fit(T,M,pen):
    n=len(pen);w0=np.zeros(n);w0[0]=.8
    def f(w):
        L=0;g=np.zeros(n)
        for t,A in zip(T,M):q=soft(A@w);L-=(t[5]*np.log(np.maximum(q,1e-12))).sum();g-=A.T@(t[5]-q)
        return L+(pen*w*w).sum()/2,g+pen*w
    return minimize(f,w0,jac=True,method='L-BFGS-B').x
sc=lambda T,M,w:np.array([-(t[5]*np.log(np.maximum(soft(A@w),1e-12))).sum() for t,A in zip(T,M)])
tr=[t for t in NIGHT if t[0]<2025];te=[t for t in NIGHT if t[0]>=2025];nx=len(LAB)
tt=lambda d:d.mean()/(d.std(ddof=1)/math.sqrt(len(d)))
def judge(rows):
    o=sorted(rows,key=lambda r:r['p']);cut=max([i for i,r in enumerate(o,1) if r['p']<=.05*i/len(o)],default=0)
    for i,r in enumerate(o,1):r['fdr']=i<=cut;r['ok']=bool(i<=cut and r['t']*r['t2']>0 and norm.sf(abs(r['t2']))<.05)
    return rows
OUT={}
a=fit(tr,[t[2][:,None] for t in tr],np.zeros(1))[0]
def lift(T,j):
    A=E=0;d=[]
    for t in T:q=soft(a*t[2]);x=t[4][:,j];p=(t[5]*x).sum();e=(q*x).sum();A+=p;E+=e;d.append(p-e)
    d=np.array(d);return A,E,d.sum()/math.sqrt((d**2).sum()) if (d**2).sum() else 0
rows=[]
for j in range(nx):
    A,E,t=lift(tr,j);A2,E2,t2=lift(te,j);rows.append(dict(label=LAB[j],group=GRP[j],a=A,e=E,t=t,a2=A2,e2=E2,t2=t2,p=2*norm.sf(abs(t))))
judge(rows);OUT['leaders']=rows
print(f'##### {K}: nights {len(tr)}/{len(te)}');fm=lambda r:f"  {'OK ' if r['ok'] else 'fdr' if r['fdr'] else '   '} {r['label'][:52]:52} {r['a']:.0f}/{r['e']:.0f} x{r['a']/max(r['e'],.1):.2f} t{r['t']:.1f} | {r['a2']:.0f}/{r['e2']:.0f} x{r['a2']/max(r['e2'],.1):.2f} t{r['t2']:.1f}"
for r in sorted(rows,key=lambda r:-abs(r['t']))[:9]:print(fm(r))
print('  passed:',[r['label'] for r in rows if r['ok']])
# 2. result minus projection, each season centered, clustered by night
yr=np.array([r['y'] for r in PL]);res=np.array([r['v']-r['pj'] for r in PL],float);pj=np.array([r['pj'] for r in PL])
for y in set(yr):res[yr==y]-=res[yr==y].mean()
X=np.array([r['x'] for r in PL]);dt=np.array([r['date'] for r in PL]);di=np.unique(dt,return_inverse=True)[1];late=yr>=2025
def cl(x,m):
    x=x-x[m].mean();b=(x[m]*res[m]).sum()/(x[m]**2).sum() if (x[m]**2).sum() else 0;u=np.bincount(di[m],x[m]*(res[m]-b*x[m]));return b,b*(x[m]**2).sum()/max(1e-9,math.sqrt((u**2).sum()))
rows=[]
for j in range(nx):
    b,t=cl(X[:,j],~late);b2,t2=cl(X[:,j],late);rows.append(dict(label=LAB[j],group=GRP[j],b=b,t=t,b2=b2,t2=t2,n=int(X[~late,j].sum()),n2=int(X[late,j].sum()),p=2*norm.sf(abs(t))))
judge(rows);OUT['result']=rows;print(f'-- result minus projection, players {(~late).sum()}/{late.sum()}, usual miss {np.abs(res).mean():.2f}')
for r in sorted(rows,key=lambda r:-abs(r['t']))[:9]:print(f"  {'OK ' if r['ok'] else 'fdr' if r['fdr'] else '   '} {r['label'][:52]:52} {r['b']:+.2f} t{r['t']:.1f} n{r['n']} | {r['b2']:+.2f} t{r['t2']:.1f} n{r['n2']}")
print('  passed:',[r['label'] for r in rows if r['ok']])
s=np.array([r['s'] for r in PL])*pj;w=np.array([r['w'] for r in PL])*pj;OUT['similar']={}
for nm,m in(('find',~late),('check',late)):
    Z=np.column_stack([s-s[m].mean(),w-w[m].mean()])[m];b=np.linalg.lstsq(Z,res[m],rcond=None)[0];e=res[m]-Z@b;u=np.array([np.bincount(di[m],Z[:,i]*e) for i in(0,1)]);B=np.linalg.inv(Z.T@Z);se=np.sqrt(np.diag(B@(u@u.T)@B))
    alone=cl(s,m);print(f'  similar games ({nm}): alone {alone[0]:+.2f} t{alone[1]:.1f}; next to all his games {b[0]:+.2f} t{b[0]/se[0]:.1f}; all his games {b[1]:+.2f} t{b[1]/se[1]:.1f}');OUT['similar'][nm]=dict(alone=alone,both=b.tolist(),t=(b/se).tolist())
# 3. models
no=tr[0][3].shape[1];parts={'today':[],'+team':[j for j,g in enumerate(GRP) if g=='team'],'+combos':[j for j,g in enumerate(GRP) if g=='combo'],'+similar':[j for j,g in enumerate(GRP) if g=='similar']+[nx,nx+1],'+all':list(range(nx+2))}
yrs=sorted({t[0] for t in tr});base=None;OUT['models']={};KEEP={}
def mats(T,c):return [np.column_stack([t[2],t[3],t[4][:,c]]) for t in T]
for nm,c in parts.items():
    bestl=None
    for lam in((10,30,100) if nm=='today' else (30,100,300)):
        pen=np.r_[0,np.full(no,OUT['lam'] if nm!='today' else lam),np.full(len(c),lam)];cv=np.mean(np.concatenate([sc([t for t in tr if t[0]==y],mats([t for t in tr if t[0]==y],c),fit([t for t in tr if t[0]!=y],mats([t for t in tr if t[0]!=y],c),pen)) for y in yrs]))
        if bestl is None or cv<bestl[0]:bestl=(cv,lam,pen)
    if nm=='today':OUT['lam']=bestl[1]
    w=fit(tr,mats(tr,c),bestl[2]);q=sc(te,mats(te,c),w);base=q if base is None else base;top=sum(t[5][(A@w).argmax()]>0 for t,A in zip(te,mats(te,c)))
    d=base-q;KEEP[nm]=(w,c);OUT['models'][nm]=dict(cv=bestl[0],lam=bestl[1],later=q.mean(),t=float(tt(d)) if nm!='today' else 0,top=int(top));print(f"  model {nm:9} cv {bestl[0]:.4f} later {q.mean():.4f} gain {d.mean():+.4f} t {tt(d) if nm!='today' else 0:+.2f} top pick {top} pen {bestl[1]}")
json.dump(OUT,open(f'{D}/res-{K}.json','w'),default=float)
