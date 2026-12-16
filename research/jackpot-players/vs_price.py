"""Tests 3 and 4 (PREREG.md) on GOING's graded Kalshi Overs. Usage: python3 -I vs_price.py PROJ.pkl EFFECTS.json SIZES.json LEGS.jsonl OUT.json"""
import sys, json, math, random, collections
import numpy as np, pandas as pd
from scipy.stats import nbinom
proj,effects,sizes,legs,outp=sys.argv[1:6]
E=json.load(open(effects)); SZ=json.load(open(sizes))
d=pd.read_pickle(proj); d=d[d.season==2027]
STAT={'Points':'pts','Rebounds':'reb','Assists':'ast','Threes':'tpm'}
key={(str(r.gid),str(r.pid)):r for r in d.itertuples()}
# studs: top 2 per team-game by usage minutes proxy (projected points + 1.5 x projected assists) among 5+ games, or 24+ projected points
d['use']=d.c1_pts+1.5*d.c1_ast
d['rk']=d[d.n_season>=5].groupby(['team','gid']).use.rank(ascending=False,method='first')
stud={(str(r.gid),str(r.pid)) for r in d.itertuples() if (r.rk<=2 if r.rk==r.rk else False) or (r.c1_pts>=24)}
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
KCAL=[(-1e9,-1000,.986),(-1000,-500,1.005),(-500,-300,1.0),(-300,-150,.998),(-150,150,1.003),(150,400,.971),(400,1000,.936),(1000,1e9,.82)]
def fair(p):
    a=int(str(p).replace('+',''))
    for lo,hi,c in KCAL:
        if lo<=a<hi: return min(.995,imp(p)*c)
def adj(r,s):
    e=E[f'{s} both']['effects']; miss={'pts':r.miss_pts,'reb':r.miss_reb,'ast':r.miss_ast,'tpm':r.miss_pts}[s]
    m=getattr(r,'c1_'+s)*e['const']*e['b2b']**r.b2b*e['rest3']**r.rest3*e['home']**r.home*e['miss_min_s']**(r.miss_min/48)*e['miss_stat_s']**(miss/10)
    return m
def crit(r,s):
    m=r.m_proj
    if s=='pts': return m>=30 and r.c1_pts>=0 and (r.c1_pts/ max(m,1))*m>=0 and getattr(r,'shots',99)>=15
    return False
rows=[]
for l in open(legs):
    x=json.loads(l)
    if x.get('provider')!='Kalshi' or x.get('side')!='Over' or x['stat'] not in STAT: continue
    r=key.get((str(x['game']),str(x['player'])))
    if r is None or r.n_season<5 or not r.played: continue   # graded legs: player played (voids excluded by the tracker)
    s=STAT[x['stat']]; mu=adj(r,s); mu0=getattr(r,'c1_'+s); size=SZ[s]
    p_model=float(nbinom.sf(math.floor(x['line']),size,size/(size+mu))); p0=float(nbinom.sf(math.floor(x['line']),size,size/(size+mu0)))
    m=r.m_proj; per36=lambda v: v/max(m,1)*36
    q={'pts':m>=30 and r.c1_pts>=18,'reb':m>=26 and per36(r.c1_reb)>=9,'ast':m>=28 and per36(r.c1_ast)>=6,'tpm':m>=26 and r.c1_tpm>=2.2}[s]
    rows.append({'date':x['date'],'f':fair(x['price']),'won':x['result']=='won','pm':min(.995,max(.005,p_model)),'p0':min(.995,max(.005,p0)),
                 'qual':bool(q),'stud':(str(x['game']),str(x['player'])) in stud,'stat':s})
print(len(rows),'graded Kalshi Overs matched to pregame projections')
rnd=random.Random(9)
def ratio(R): return sum(r['won'] for r in R)/sum(r['f'] for r in R)
def cmp(R,a,b):
    byd=collections.defaultdict(list)
    for r in R: byd[r['date']].append(r)
    ds=list(byd); bs=[]
    for _ in range(1000):
        S=[r for dd in (rnd.choice(ds) for _ in ds) for r in byd[dd]]
        A=[r for r in S if a(r)]; B=[r for r in S if b(r)]
        if A and B: bs.append(ratio(A)-ratio(B))
    bs.sort(); n=len(bs); p=2*min(sum(v<=0 for v in bs),sum(v>=0 for v in bs))/n
    A=[r for r in R if a(r)]; B=[r for r in R if b(r)]
    return {'a_n':len(A),'a':ratio(A),'b_n':len(B),'b':ratio(B),'diff':ratio(A)-ratio(B),'ci':[bs[int(.025*n)],bs[int(.975*n)]],'p':min(1,p)}
out={'test3':{},'test4':{}}
halves={'discovery':[r for r in rows if r['date']<'2026-12-01'],'confirmation':[r for r in rows if r['date']>='2026-12-01']}
for name,a,b in (('meets data criteria vs not',lambda r:r['qual'],lambda r:not r['qual']),('studs vs others',lambda r:r['stud'],lambda r:not r['stud'])):
    out['test3'][name]={h:cmp(R,a,b) for h,R in halves.items()}
    for h in halves:
        c=out['test3'][name][h]; print(f"{name:28s} {h:12s} {c['a']:.3f} (n={c['a_n']}) vs {c['b']:.3f} (n={c['b_n']}) diff {c['diff']:+.3f} [{c['ci'][0]:+.3f},{c['ci'][1]:+.3f}] p={c['p']:.3f}")
# Test 4: blend on logits
from sklearn.linear_model import LogisticRegression
lg=lambda p: math.log(p/(1-p))
def X(R,which): return np.array([[lg(r['f']),lg(r[which])] for r in R])
fitR,testR=halves['discovery'],halves['confirmation']
ytr=np.array([r['won'] for r in fitR]); yte=np.array([r['won'] for r in testR])
def ll(y,p): p=np.clip(p,1e-4,1-1e-4); return -(y*np.log(p)+(1-y)*np.log(1-p))
for which,label in (('p0','C1-D alone'),('pm','C1-D with teammate and schedule effects')):
    m=LogisticRegression(C=1e6).fit(X(fitR,which),ytr)
    pt=m.predict_proba(X(testR,which))[:,1]; base=np.array([r['f'] for r in testR])
    diff=ll(yte,pt)-ll(yte,base)
    byd=collections.defaultdict(list)
    for i,r in enumerate(testR): byd[r['date']].append(i)
    ds=list(byd); bs=[]
    for _ in range(1000):
        ii=[i for dd in (rnd.choice(ds) for _ in ds) for i in byd[dd]]; bs.append(diff[ii].mean())
    bs.sort()
    model_alone=ll(yte,np.array([r[which] for r in testR])).mean()-ll(yte,base).mean()
    out['test4'][label]={'weights':{'price':float(m.coef_[0][0]),'model':float(m.coef_[0][1]),'intercept':float(m.intercept_[0])},
        'logloss_change_vs_price':float(diff.mean()),'ci':[bs[25],bs[974]],'model_alone_vs_price':float(model_alone),'n_test':len(testR)}
    print(f"{label}: weights price {m.coef_[0][0]:.3f} model {m.coef_[0][1]:.3f}; blend vs price on Dec {diff.mean():+.5f} [{bs[25]:+.5f},{bs[974]:+.5f}]; model alone vs price {model_alone:+.5f}")
json.dump(out,open(outp,'w'),indent=1)
