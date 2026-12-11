import json,math,sys,random
import numpy as np
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/ufc/'
OUT='/home/user/GOING/research/edge/swarm/ufc/'
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
rows=json.load(open(S+'raw/table.json'))
rng=np.random.default_rng(7)
def devig(q):  # q=(bid,ask,end): prob of yes, proportional, a/(a+(1-bid))
    b,a,_=q; return a/(a+1-b)
def boot(vals,evs,B=10000):
    vals=np.asarray(vals,float);evs=np.asarray(evs)
    u,inv=np.unique(evs,return_inverse=True)
    sums=np.bincount(inv,weights=vals);cnt=np.bincount(inv)
    k=len(u);m=sums.sum()/cnt.sum()
    idx=rng.integers(0,k,size=(B,k))
    bm=sums[idx].sum(1)/cnt[idx].sum(1)
    lo,hi=np.percentile(bm,[2.5,97.5])
    p=float((bm<=0).mean())  # one-sided: share of bootstrap means <=0
    return m,lo,hi,p,k
results=[]
def rec(test,vals,evs,pre=True,note=''):
    if len(vals)==0:
        results.append({'test':test,'n_games':0,'net_clv_pts':None,'ci_lo':None,'ci_hi':None,'p_value':None,'preregistered':pre,'note':note});print(test,'n=0');return
    m,lo,hi,p,k=boot(vals,evs)
    results.append({'test':test,'n_games':len(vals),'n_events':int(k),'net_clv_pts':round(m,3),'ci_lo':round(lo,3),'ci_hi':round(hi,3),'p_value':round(p,4),'preregistered':pre,'note':note})
    print(f"{test}: n={len(vals)} events={k} mean={m:.2f} CI[{lo:.2f},{hi:.2f}] p={p:.3f} {note}")
    return m
# Build side-level records for winner market
sides=[]
for r in rows:
    for i in (0,1):
        for lab in ('e6','e24'):
            pass
    cq=r['c']
    if cq[0] is None or cq[1] is None: continue
    if cq[0][1]-cq[0][0]>0.10 or cq[1][1]-cq[1][0]>0.10: continue
    for i in (0,1):
        q=cq[i]
        for lab in ('e6','e24'):
            e=r[lab][i]
            if e is None: continue
        s={'event':r['event'],'T':r['T'],'i':i,'res':r['res'][i],'close':devig(cq[i]),'model':r.get('model',[None,None])[i],'elo':r.get('elo',[None,None])[i]}
        for lab in ('e6','e24'):
            e=r[lab][i]
            s[lab]=e[1] if e else None
            s[lab+'bid']=e[0] if e else None
            s[lab+'dv']=devig(e) if e else None
        sides.append(s)
print('sides with close',len(sides),'fights',len(sides)//2)
def netclv(s,lab): return 100*(s['close']-(s[lab]+fee(s[lab])))
def roi(s,lab):
    c=s[lab]+fee(s[lab]);return 100*(s['res']-c)/c
settled=[s for s in sides if s['res'] is not None]
print('settled sides',len(settled))
# fights without outcomes dropped from ROI only
def sub(f,lab='e6'): return [s for s in sides if s[lab] is not None and f(s)]
def run_rule(name,f,lab='e6',pre=True):
    ss=sub(f,lab)
    if not ss: rec(name,[],[],pre);return None
    ev=[s['event'] for s in ss]
    m=rec(name,[netclv(s,lab) for s in ss],ev,pre)
    sr=[s for s in ss if s['res'] is not None]
    mr,lo,hi,p,k=boot([roi(s,lab) for s in sr],[s['event'] for s in sr])
    wr=np.mean([s['res'] for s in sr])
    # halves
    ts_=sorted(s['T'] for s in ss);mid=ts_[len(ts_)//2]
    h1=[netclv(s,lab) for s in ss if s['T']<mid];h2=[netclv(s,lab) for s in ss if s['T']>=mid]
    print(f"    ROI {mr:.1f}% CI[{lo:.1f},{hi:.1f}] win rate {wr:.3f} (n {len(sr)}); halves net CLV {np.mean(h1):.2f} / {np.mean(h2):.2f}")
    results[-1].update({'roi_pct':round(mr,2),'roi_lo':round(lo,2),'roi_hi':round(hi,2),'win_rate':round(float(wr),4),'half1':round(float(np.mean(h1)),2),'half2':round(float(np.mean(h2)),2),'n_settled':len(sr)})
    return m
print('--- T1')
run_rule('T1a longshots ask<=0.35 at T-6h',lambda s:s['e6']<=0.35)
run_rule('T1b favorites ask>=0.65 at T-6h',lambda s:s['e6']>=0.65)
run_rule('T1a-24h longshots ask<=0.35 at T-24h (secondary entry)',lambda s:s['e24']<=0.35,'e24',False)
run_rule('T1b-24h favorites ask>=0.65 at T-24h (secondary entry)',lambda s:s['e24']>=0.65,'e24',False)
# buckets
print('bucket table (entry T-6h)')
bk=[0,.2,.35,.5,.65,.8,1.01];tab=[]
for lo,hi in zip(bk[:-1],bk[1:]):
    ss=[s for s in sub(lambda s:lo<=s['e6']<hi) ]
    sr=[s for s in ss if s['res'] is not None]
    if not sr: continue
    row={'bucket':f'{lo:.2f}-{min(hi,1):.2f}','n':len(ss),'n_settled':len(sr),'mean_ask':round(float(np.mean([s['e6'] for s in sr])),3),'mean_close_devig':round(float(np.mean([s['close'] for s in sr])),3),'win_rate':round(float(np.mean([s['res'] for s in sr])),3),'roi_pct':round(float(np.mean([roi(s,'e6') for s in sr])),2),'net_clv':round(float(np.mean([netclv(s,'e6') for s in ss])),2)}
    tab.append(row);print(row)
# calibration slope on close probability (one row per side, logistic via IRLS, event cluster bootstrap not needed)
def logit(p): return math.log(p/(1-p))
def fit(x,y):
    X=np.c_[np.ones(len(x)),x];b=np.zeros(2)
    for _ in range(50):
        p=1/(1+np.exp(-X@b));W=p*(1-p);H=X.T@(X*W[:,None])+1e-9*np.eye(2);g=X.T@(y-p);b+=np.linalg.solve(H,g)
    return b
sr=[s for s in sides if s['res'] is not None and s['res'] in (0.0,1.0) and 0.02<s['close']<0.98]
x=np.array([logit(s['close']) for s in sr]);y=np.array([s['res'] for s in sr])
b=fit(x,y);
# cluster bootstrap for slope
evs=np.array([s['event'] for s in sr]);ue=np.unique(evs);sl=[]
for _ in range(1000):
    pick=rng.choice(ue,len(ue));ix=np.concatenate([np.where(evs==e)[0] for e in pick]);sl.append(fit(x[ix],y[ix])[1])
calib={'n_sides':len(sr),'intercept':round(float(b[0]),3),'slope':round(float(b[1]),3),'slope_ci':[round(float(np.percentile(sl,2.5)),3),round(float(np.percentile(sl,97.5)),3)]}
print('calibration on close',calib)
json.dump({'buckets':tab,'calibration':calib},open(OUT+'t1-detail.json','w'),indent=1)
# also calibration of T-6h devig
print('--- T2')
def modelside(s): return s['model']
def run2(name,f,pre=True,lab='e6'):
    ss=[s for s in sides if s[lab] is not None and s['model'] is not None and f(s)]
    if not ss: rec(name,[],[],pre);return
    ev=[s['event'] for s in ss]
    rec(name,[netclv(s,lab) for s in ss],ev,pre)
    sr=[s for s in ss if s['res'] is not None]
    mr,lo,hi,p,k=boot([roi(s,lab) for s in sr],[s['event'] for s in sr])
    print(f"    ROI {mr:.1f}% CI[{lo:.1f},{hi:.1f}] win rate {np.mean([s['res'] for s in sr]):.3f} avg model {np.mean([s['model'] for s in ss]):.3f} avg ask {np.mean([s[lab] for s in ss]):.3f} n={len(sr)}")
    results[-1].update({'roi_pct':round(mr,2),'roi_lo':round(lo,2),'roi_hi':round(hi,2),'n_settled':len(sr),'avg_model':round(float(np.mean([s['model'] for s in ss])),3),'avg_ask':round(float(np.mean([s[lab] for s in ss])),3)})
for th in (0.03,):
    run2('T2a ensemble edge>=3pts after fee, T-6h',lambda s:s['model']-(s['e6']+fee(s['e6']))>=th)
run2('T2b ensemble favorite side every fight, T-6h',lambda s:s['model']>0.5)
# exploratory variants
run2('X ensemble edge>=6pts after fee (exploratory)',lambda s:s['model']-(s['e6']+fee(s['e6']))>=0.06,False)
run2('X ensemble edge>=0 after fee (exploratory)',lambda s:s['model']-(s['e6']+fee(s['e6']))>=0,False)
run2('X ensemble underdog side where model>ask+fee (exploratory)',lambda s:s['e6']<0.5 and s['model']>s['e6']+fee(s['e6']),False)
# T2c log loss (fight level: use side 0 outcome)
fl=[]
seen=set()
for s in sides:
    if s['i']!=0 or s['model'] is None or s['res'] not in (0.0,1.0): continue
    fl.append(s)
def ll(p,y): p=min(max(p,1e-4),1-1e-4);return -(y*math.log(p)+(1-y)*math.log(1-p))
d=[ll(s['model'],s['res'])-ll(s['close'],s['res']) for s in fl]
dm=[ll(s['elo'],s['res'])-ll(s['close'],s['res']) for s in fl]
d6=[ll(s['model'],s['res'])-ll(s['e6dv'],s['res']) for s in fl if s['e6dv'] is not None]
ev=[s['event'] for s in fl]
m,lo,hi,p,k=boot(d,ev)
# one-sided p that model is better => diff<0 : share of bootstrap means >=0
def boot_p_better(vals,evs,B=10000):
    vals=np.asarray(vals);u,inv=np.unique(evs,return_inverse=True);sums=np.bincount(inv,weights=vals);cnt=np.bincount(inv);k=len(u)
    idx=rng.integers(0,k,size=(B,k));bm=sums[idx].sum(1)/cnt[idx].sum(1);return float((bm>=0).mean())
pb=boot_p_better(d,ev)
mll_m=np.mean([ll(s['model'],s['res']) for s in fl]);mll_k=np.mean([ll(s['close'],s['res']) for s in fl]);mll_e=np.mean([ll(s['elo'],s['res']) for s in fl])
print(f"T2c n={len(fl)} model LL {mll_m:.4f} Kalshi close LL {mll_k:.4f} elo LL {mll_e:.4f}; diff {m:.4f} CI[{lo:.4f},{hi:.4f}] p(model better)={pb:.3f}; elo-kalshi {np.mean(dm):.4f}")
results.append({'test':'T2c log loss stats-only ensemble minus Kalshi close (nats, not CLV points)','n_games':len(fl),'net_clv_pts':None,'ci_lo':round(lo,4),'ci_hi':round(hi,4),'p_value':round(pb,4),'preregistered':True,'ll_model':round(float(mll_m),4),'ll_kalshi':round(float(mll_k),4),'ll_elo':round(float(mll_e),4),'diff':round(float(m),4)})
# model prob vs close: blend regression
y=np.array([s['res'] for s in fl]);xm=np.array([logit(min(max(s['model'],.01),.99)) for s in fl]);xk=np.array([logit(min(max(s['close'],.01),.99)) for s in fl])
def fit3(X,y):
    b=np.zeros(X.shape[1])
    for _ in range(50):
        p=1/(1+np.exp(-X@b));W=p*(1-p);H=X.T@(X*W[:,None])+1e-9*np.eye(X.shape[1]);b+=np.linalg.solve(H,X.T@(y-p))
    return b
b3=fit3(np.c_[xk,xm],y);print('logit(outcome) ~ close*b1 + model*b2 (descriptive):',b3)
results.append({'test':'descriptive blend slopes close,model','coef_close':round(float(b3[0]),3),'coef_model':round(float(b3[1]),3),'preregistered':False})
json.dump(results,open(S+'results-partial.json','w'),indent=1)
