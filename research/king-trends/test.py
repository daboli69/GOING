# Trend tests, multiple-testing control and the combined model. python3 test.py DATA conditions.json OUT
import json,math,sys,numpy as np
from scipy.optimize import minimize
from scipy.stats import norm
D,CF,OUT=sys.argv[1:4];C=json.load(open(CF));S=[x for y in range(2019,2028) for x in json.load(open(f'{D}/slates-{y}.json'))]
def load(k):
    out=[]
    for s in S:
        b=s['b'][k];R=[r for r in b['rows']]
        if not any(r[0] in b['ids'] for r in R):continue
        p=np.array([max(r[2],1e-4) for r in R]);y=np.array([1.0 if r[0] in b['ids'] else 0 for r in R]);y/=y.sum()
        X=np.array([[int(c) for c in r[5]] for r in R],float);out.append((s['season'],s['date'],np.log(p),X,y,R))
    return out
soft=lambda z:(lambda e:e/e.sum())(np.exp(z-z.max()))
def fit(T,idx,lam):
    n=1+len(idx)
    def f(w):
        L=0;g=np.zeros(n)
        for _,_,lp,X,y,_ in T:
            A=np.column_stack([lp,X[:,idx]]);q=soft(A@w);L-=(y*np.log(np.maximum(q,1e-12))).sum();g-=A.T@(y-q)
        return L+lam*(w[1:]**2).sum()/2,g+np.r_[0,lam*w[1:]]
    w0=np.zeros(n);w0[0]=.8;return minimize(f,w0,jac=True,method='L-BFGS-B').x
def score(T,w,idx):return np.array([-(y*np.log(np.maximum(soft(np.column_stack([lp,X[:,idx]])@w),1e-12))).sum() for _,_,lp,X,y,_ in T])
def lift(T,a,j):
    A=E=N=0;d=[];top=[]
    for _,_,lp,X,y,_ in T:
        q=soft(a*lp);x=X[:,j];act=(y*x).sum();ex=(q*x).sum();A+=act;E+=ex;d.append(act-ex)
    d=np.array(d);return A,E,(d.sum()/math.sqrt((d**2).sum()) if (d**2).sum()>0 else 0),len(T)
res={}
for k in ('pra','pts','reb','ast'):
    T=load(k);tr=[t for t in T if t[0]<2025];te=[t for t in T if t[0]>=2025];a=fit(tr,[],0)[0]
    rows=[]
    for j,c in enumerate(C):
        A,E,t,n=lift(tr,a,j);A2,E2,t2,n2=lift(te,a,j);rows.append(dict(id=c['id'],label=c['label'],group=c['group'],a=A,e=E,t=t,n=n,a2=A2,e2=E2,t2=t2,n2=n2,p=2*norm.sf(abs(t))))
    m=len(rows);cut=0
    for i,r in enumerate(sorted(rows,key=lambda r:r['p']),1):
        if r['p']<=.05*i/m:cut=i
    for i,r in enumerate(sorted(rows,key=lambda r:r['p']),1):r['fdr']=i<=cut;r['ok']=bool(i<=cut and r['t']*r['t2']>0 and norm.sf(abs(r['t2']))<.05)
    # Combined model: penalty chosen by leaving one training season out.
    idx=list(range(len(C)));yrs=sorted({t[0] for t in tr});cv={}
    for lam in (3,10,30,100):cv[lam]=np.mean(np.concatenate([score([t for t in tr if t[0]==y],fit([t for t in tr if t[0]!=y],idx,lam),idx) for y in yrs]))
    lam=min(cv,key=cv.get);w=fit(tr,idx,lam);raw=score(te,[1.0],[]);b=score(te,[a],[]);q=score(te,w,idx);d=b-q
    print(f"\n== {k}: slates {len(tr)}/{len(te)} power {a:.2f} | later slates: raw {raw.mean():.3f} corrected {b.mean():.3f} with trends {q.mean():.3f} gain t {d.mean()/(d.std(ddof=1)/math.sqrt(len(d))):.2f} pen {lam} cv {[round(x,3) for x in cv.values()]} base cv {score(tr,[a],[]).mean():.3f}")
    win=[0,0,0,0];sn=[0,0.,0.,0];
    for s in te:
        z0=soft(a*s[2]);z1=soft(np.column_stack([s[2],s[3]])@w);win[0]+=s[4][z0.argmax()]>0;win[1]+=s[4][z1.argmax()]>0;win[2]+=z1.max()
        o=np.argsort(-z0)
        for i in o[5:]:
            if z1[i]>=.03 and z1[i]>=1.25*z0[i]:sn[0]+=1;sn[1]+=s[4][i];sn[2]+=z1[i];sn[3]+=z0[i]
    print('  top pick wins: baseline',win[0],'with trends',win[1],'exp',round(win[2],1),'| sneaky n',sn[0],'led',round(sn[1],1),'model exp',round(sn[2],1),'baseline exp',round(sn[3],1))
    for r in sorted(rows,key=lambda r:-abs(r['t'])):
        if r['ok'] or r['fdr'] or abs(r['t'])>2.2 or (k=='pra' and r['group']=='Game'):print(f"  {'OK ' if r['ok'] else 'fdr' if r['fdr'] else '   '} {r['label'][:60]:60} {r['a']:.0f}/{r['e']:.0f} x{r['a']/r['e']:.2f} t{r['t']:.1f} | {r['a2']:.0f}/{r['e2']:.0f} x{r['a2']/max(.1,r['e2']):.2f} t{r['t2']:.1f}")
    res[k]=dict(power=a,rows=rows,weights=w.tolist(),lam=lam,later=dict(nights=len(te),base=int(win[0]),top=int(win[1]),sneaky=sn[0],led=round(float(sn[1]),1),expected=round(float(sn[3]),1),model=round(float(sn[2]),1)))
json.dump(res,open(OUT,'w'))
