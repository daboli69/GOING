"""TRAVEL_PREREG test 3: blend of Kalshi fair chance + model with vs without the travel terms, points and assists.
Usage: python3 -I travel_vs_price.py PROJ.pkl EFFECTS.json SIZES.json TRAVEL_DIR LEGS.jsonl"""
import sys,json,math,random,collections
import numpy as np,pandas as pd
from scipy.stats import nbinom
from sklearn.linear_model import LogisticRegression
proj,effects,sizes,tdir,legs=sys.argv[1:6]
E=json.load(open(effects));SZ=json.load(open(sizes));TR=json.load(open(tdir+'/travel.json'))
P=pd.read_pickle(proj).merge(pd.read_pickle(tdir+'/travel_features.pkl'),on=['gid','pid','team','date','season'],how='left')
P=P[P.season==2027];key={(str(r.gid),str(r.pid)):r for r in P.itertuples()}
T=['travel_1000km','tz_east','tz_west','b2b_HA','b2b_AH','b2b_AA','altitude_away','three_in_four']
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
KCAL=[(-1e9,-1000,.986),(-1000,-500,1.005),(-500,-300,1.0),(-300,-150,.998),(-150,150,1.003),(150,400,.971),(400,1000,.936),(1000,1e9,.82)]
def fair(p):
    a=int(str(p).replace('+',''))
    for lo,hi,c in KCAL:
        if lo<=a<hi: return min(.995,imp(p)*c)
lg=lambda p:math.log(p/(1-p))
for stat,s in (('Points','pts'),('Assists','ast')):
    rows=[]
    for l in open(legs):
        x=json.loads(l)
        if x['provider']!='Kalshi' or x['side']!='Over' or x['stat']!=stat: continue
        r=key.get((str(x['game']),str(x['player'])))
        if r is None or r.n_season<5 or not r.played: continue
        e=E[f'{s} both']['effects'];miss=r.miss_pts if s=='pts' else r.miss_ast
        mu=getattr(r,'c1_'+s)*e['const']*e['b2b']**r.b2b*e['rest3']**r.rest3*e['home']**r.home*e['miss_min_s']**(r.miss_min/48)*e['miss_stat_s']**(miss/10)
        m=TR[s]['multipliers'];mt=mu*m['const']*np.prod([m[c]**(getattr(r,c) or 0) for c in T])
        p=lambda u:min(.995,max(.005,float(nbinom.sf(math.floor(x['line']),SZ[s],SZ[s]/(SZ[s]+u)))))
        rows.append((x['date'],fair(x['price']),p(mu),p(mt),x['result']=='won'))
    fitR=[r for r in rows if r[0]<'2026-12-01'];te=[r for r in rows if r[0]>='2026-12-01']
    y=np.array([r[4] for r in te]);ll=lambda q:-(y*np.log(q)+(1-y)*np.log(1-q))
    out={}
    for k,lab in ((2,'without travel'),(3,'with travel')):
        X=lambda R:np.array([[lg(r[1]),lg(r[k])] for r in R])
        m=LogisticRegression(C=1e6).fit(X(fitR),[r[4] for r in fitR]);out[lab]=ll(m.predict_proba(X(te))[:,1])
    d=out['with travel']-out['without travel'];byd=collections.defaultdict(list)
    for i,r in enumerate(te):byd[r[0]].append(i)
    ds=list(byd);rnd=random.Random(3);bs=sorted(d[[i for dd in (rnd.choice(ds) for _ in ds) for i in byd[dd]]].mean() for _ in range(1000))
    print(f"{stat}: {len(te)} Dec legs, blend with travel minus without: {d.mean():+.5f} [{bs[25]:+.5f},{bs[974]:+.5f}]")
