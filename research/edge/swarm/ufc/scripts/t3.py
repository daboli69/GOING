import json,math,re,sys,collections
import numpy as np
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/ufc/scripts')
from prep_lib import *
OUT='/home/user/GOING/research/edge/swarm/ufc/'
rng=np.random.default_rng(11)
fights=json.load(open(S+'raw/fights.json'));C=json.load(open(S+'raw/candles-all.json'))
meta={}
for a in json.load(open(S+'raw/markets-meta.json')): meta[a['ticker']]=a
O=json.load(open(S+'raw/outcomes-DONOTREAD.json'))
def settle(t):
    o=O.get(t)
    if not o or o['result'] not in('yes','no'): return None
    sv=o.get('settlement_value_dollars')
    return float(sv) if sv not in (None,'') else (1.0 if o['result']=='yes' else 0.0)
def boot(vals,evs,B=10000):
    vals=np.asarray(vals,float);u,inv=np.unique(evs,return_inverse=True);sums=np.bincount(inv,weights=vals);cnt=np.bincount(inv);k=len(u)
    idx=rng.integers(0,k,size=(B,k));bm=sums[idx].sum(1)/cnt[idx].sum(1)
    return vals.mean(),np.percentile(bm,2.5),np.percentile(bm,97.5),float((bm<=0).mean()),k
results=[]
bysuf={f['event'].split('-',1)[1]:f for f in fights}
byser=collections.defaultdict(dict)
for t,a in meta.items():
    suf=a['event_ticker'].split('-',1)[1]
    if suf in bysuf: byser[suf].setdefault(a['series'],{})[t]=a
def mid(q): return (q[0]+q[1])/2
def devig(q): return q[1]/(q[1]+1-q[0])
games=[]
for suf,f in bysuf.items():
    ser=byser[suf]
    if 'KXUFCMOV' not in ser or 'KXUFCDISTANCE' not in ser: continue
    T=ts(f['start'])
    # fighters: winner markets keyed by name
    win={}
    for k,t in f['markets'].items(): win[norm(k)]=t
    legs=collections.defaultdict(dict)
    for t,a in ser['KXUFCMOV'].items():
        ys=a['yes_sub_title']
        m=re.match(r'(.*) by (Submission|KO/TKO/DQ|KO/TKO|Decision)$',ys)
        if not m: continue
        legs[norm(m.group(1))][m.group(2)[:3]]=t
    dist=list(ser['KXUFCDISTANCE'])[0]
    games.append({'suf':suf,'T':T,'event':f['card'],'win':win,'legs':legs,'dist':dist})
print('games with MOV+distance',len(games))
# descriptive gaps at T-6h, and T3a executable arb scan
gapW=[];gapD=[];arb=[];n_arb_checked=0;ncomplete=0
import os
MAXAGE=int(os.environ.get('MAXAGE','900'))
def q(t,tt,maxage=None):
    maxage=MAXAGE if maxage is None else maxage
    r=quote_at(C.get(t,[]),tt)
    if r is None or tt-r[2]>maxage+60: return None
    return r
for g in games:
    T=g['T']
    names=[n for n in g['legs'] if len(g['legs'][n])==3]
    if len(names)!=2: continue
    ncomplete+=1
    # winner ticker per leg name
    wt={}
    for n in names:
        for wn,t in g['win'].items():
            if wn==n or wn in n or n in wn: wt[n]=t
    if len(wt)!=2: continue
    # descriptive at T-6h
    tt=T-6*3600
    sums={};ok=True
    for n in names:
        ms=[q(t,tt) for t in g['legs'][n].values()];w=q(wt[n],tt)
        if w is None or any(m is None for m in ms): ok=False;break
        sums[n]=(sum(mid(m) for m in ms),mid(w),sum(mid(m) for m in ms if True))
    if ok:
        for n in names: gapW.append((sums[n][0]-sums[n][1],g['event']))
        dec=[q(g['legs'][n]['Dec'],tt) for n in names];d=q(g['dist'],tt)
        if d is not None and all(dec): gapD.append((sum(mid(x) for x in dec)-mid(d),g['event']))
    # T3a scan: every 5 min in last 6h, best (max profit) per fighter per type
    for n in names:
        bestA=None;bestB=None;checked=False
        for k in range(0,73):
            t_=T-6*3600+k*300
            lg=[q(t,t_) for t in g['legs'][n].values()];w=q(wt[n],t_)
            if w is None or any(x is None for x in lg): continue
            checked=True
            costA=sum(x[1]+fee(x[1]) for x in lg)+(1-w[0])+fee(1-w[0]);pA=1-costA
            costB=w[1]+fee(w[1])+sum((1-x[0])+fee(1-x[0]) for x in lg);pB=3-costB
            if bestA is None or pA>bestA: bestA=pA
            if bestB is None or pB>bestB: bestB=pB
        if checked: n_arb_checked+=1;arb.append((bestA,bestB,g['event'],n))
print('complete MOV games',ncomplete,'fighter-games scanned',n_arb_checked)
gw=np.array([x[0] for x in gapW])*100;gd=np.array([x[0] for x in gapD])*100
print('gap method-sum minus winner mid (pts): n',len(gw),'mean',gw.mean(),'sd',gw.std(),'pcts',np.percentile(gw,[5,25,50,75,95]))
print('gap decision-sum minus distance mid (pts): n',len(gd),'mean',gd.mean(),'sd',gd.std(),'pcts',np.percentile(gd,[5,25,50,75,95]))
A=np.array([x[0] for x in arb])*100;B=np.array([x[1] for x in arb])*100
print('T3a best locked profit type A (pts): max',A.max(),'n>0',(A>0).sum(),'median',np.median(A));print('type B: max',B.max(),'n>0',(B>0).sum(),'median',np.median(B))
res3a={'fighter_games':len(arb),'typeA_positive':int((A>0).sum()),'typeB_positive':int((B>0).sum()),'typeA_max_pts':round(float(A.max()),2),'typeB_max_pts':round(float(B.max()),2),'typeA_median_pts':round(float(np.median(A)),2),'typeB_median_pts':round(float(np.median(B)),2)}
results.append({'test':'T3a executable arbitrage winner vs 3 method legs (best of 73 five-minute scans, T-6h to T)','n_games':len(arb),'net_clv_pts':res3a['typeA_max_pts'],'ci_lo':None,'ci_hi':None,'p_value':None,'preregistered':True,**res3a,'note':'net_clv_pts column holds max locked profit; no statistics needed'})
# T3b/T3c directional CLV
def clv_rows(kind,th=0.02):
    out=[]
    for g in games:
        T=g['T'];tt=T-6*3600
        names=[n for n in g['legs'] if len(g['legs'][n])==3]
        if len(names)!=2: continue
        wt={}
        for n in names:
            for wn,t in g['win'].items():
                if wn==n or wn in n or n in wn: wt[n]=t
        if len(wt)!=2: continue
        if kind=='dist':
            dec=[q(g['legs'][n]['Dec'],tt) for n in names];d=q(g['dist'],tt);dc=quote_at(C.get(g['dist'],[]),T)
            if d is None or dc is None or any(x is None for x in dec) or dc[1]-dc[0]>0.10: continue
            fair=sum(mid(x) for x in dec);close=devig(dc)
            if d[1]+fee(d[1])<=fair-th: out.append((100*(close-(d[1]+fee(d[1]))),g['event'],'buyYES'))
            no=1-d[0]
            if no+fee(no)<=(1-fair)-th: out.append((100*((1-close)-(no+fee(no))),g['event'],'buyNO'))
        else:
            ms={};ws={};wc={}
            for n in names:
                a=[q(t,tt) for t in g['legs'][n].values()];w=q(wt[n],tt);c=quote_at(C.get(wt[n],[]),T)
                if w is None or c is None or any(x is None for x in a) or c[1]-c[0]>0.10: break
                ms[n]=sum(mid(x) for x in a);ws[n]=w;wc[n]=devig(c)
            else:
                tot=sum(ms.values())
                for n in names:
                    fair=ms[n]/tot;w=ws[n]
                    if w[1]+fee(w[1])<=fair-th: out.append((100*(wc[n]-(w[1]+fee(w[1]))),g['event'],n))
    return out
for kind,label in (('dist','T3b distance vs decision legs, gap>=2pts after fee'),('win','T3c winner vs method-implied, gap>=2pts after fee')):
    r=clv_rows(kind)
    if not r: print(label,'no trades');results.append({'test':label,'n_games':0,'net_clv_pts':None,'ci_lo':None,'ci_hi':None,'p_value':None,'preregistered':True});continue
    v=[x[0] for x in r];ev=[x[1] for x in r];m,lo,hi,p,k=boot(v,ev)
    print(f"{label}: n={len(v)} events={k} mean={m:.2f} CI[{lo:.2f},{hi:.2f}] p={p:.3f}")
    results.append({'test':label,'n_games':len(v),'n_events':int(k),'net_clv_pts':round(m,3),'ci_lo':round(float(lo),3),'ci_hi':round(float(hi),3),'p_value':round(p,4),'preregistered':True})
results.append({'test':'T3 gap descriptive: method-sum minus winner mid, pts (mean, sd)','n_games':len(gw),'mean':round(float(gw.mean()),2),'sd':round(float(gw.std()),2),'p5':round(float(np.percentile(gw,5)),2),'p95':round(float(np.percentile(gw,95)),2),'preregistered':True})
results.append({'test':'T3 gap descriptive: decision-sum minus distance mid, pts (mean, sd)','n_games':len(gd),'mean':round(float(gd.mean()),2),'sd':round(float(gd.std()),2),'p5':round(float(np.percentile(gd,5)),2),'p95':round(float(np.percentile(gd,95)),2),'preregistered':True})
json.dump(results,open(S+'results-t3-'+str(MAXAGE)+'.json','w'),indent=1)
