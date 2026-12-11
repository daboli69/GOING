import sys;sys.path.insert(0,'/home/user/GOING/research/edge/swarm/cbb/scripts')
from lib import *
import collections,statistics as st
from datetime import date
rows,C1,CH=load();CL=json.load(open(S+'candles_ladder.json'))
OUT=json.load(open(S+'raw/OUTCOMES_DO_NOT_OPEN_BEFORE_PREREG.json'));gm=json.load(open(S+'gamemap.json'))
lg=lambda p:math.log(p/(1-p))
sg=lambda z:1/(1+math.exp(-z))
def fit(X,off,y,iters=30):
    X=np.column_stack([np.ones(len(X)),X]);w=np.zeros(X.shape[1])
    for _ in range(iters):
        z=X@w+off;p=1/(1+np.exp(-z));g=X.T@(p-y)+1e-6*w;H=(X*(p*(1-p))[:,None]).T@X+1e-6*np.eye(len(w))
        w-=np.linalg.solve(H,g)
    return w
def walk(items,minTrain=200,gap=2):
    """items: dicts date,pm,x,y,game. returns list with padj for test items"""
    ds=sorted({i['date'] for i in items});out=[]
    D=lambda s:date.fromisoformat(s).toordinal()
    for d in ds:
        tr=[i for i in items if D(d)-D(i['date'])>=gap]
        if len(tr)<minTrain: continue
        w=fit(np.array([[i['x']] for i in tr]),np.array([lg(i['pm']) for i in tr]),np.array([i['y'] for i in tr]))
        for i in [i for i in items if i['date']==d]:
            z=lg(i['pm'])+w[0]+w[1]*i['x'];out.append({**i,'padj':sg(z),'w':w})
    return out
LL=lambda p,y:-(y*math.log(p)+(1-y)*math.log(1-p))
def llboot(t,label,tests):
    d=[LL(i['padj'],i['y'])-LL(i['pm'],i['y']) for i in t]
    m,lo,hi,p=boot_mean(d,[i['game'] for i in t]);  # p for H0 mean>=0 : flip sign
    m2,lo2,hi2,p2=boot_mean([-x for x in d],[i['game'] for i in t])
    wb=np.array([i['w'][1] for i in t]).mean()
    print(f'{label}: n={len(t)} LL diff (model-mkt)={m:.5f} [{lo:.5f},{hi:.5f}] p(improve)={p2:.4f} mean b={wb:.3f}  mkt LL={st.mean(LL(i["pm"],i["y"]) for i in t):.4f}')
    tests.append(dict(test=label,n_games=len(t),net_clv_pts=None,ll_diff=m,ci_lo=lo,ci_hi=hi,p_value=p2,preregistered=True))
tests=[]
# ---- T9 / T10 winner
A=json.load(open(S+'an_ac.json'))['W']
items=[]
for x in A:
    if x['y'] is None: continue
    items.append(dict(game=x['game'],date=x['start'][:10],pm=min(max(x['pmid_cap'],.01),.99),x=lg(min(max(x['pg'],.01),.99))-lg(min(max(x['pmid_cap'],.01),.99)),y=x['y'],row=x))
t=walk(items);llboot(t,'T9 Winner walk-forward logloss',tests)
# T10 bet rule
bets=[]
for i in t:
    x=i['row'];
    q_o=get_quote(x['other'],ts(x['at']),C1,CH,3*3600)
    if q_o is None: continue
    ask_p=x['ask'];f_p=fee(ask_p);ask_o,pm_o=side_px(q_o,True);f_o=fee(ask_o)
    e_p=i['padj']-ask_p-f_p;e_o=(1-i['padj'])-ask_o-f_o
    if max(e_p,e_o)<0.02: continue
    if e_p>=e_o: bets.append(dict(game=i['game'],clv=x['clv'],y=x['y'],ask=ask_p,fee=f_p,side='pick'))
    else:
        c=quote_at(C1.get(x['other'],[]),ts(x['start'])-60,7200)
        if c is None: continue
        _,pc=side_px(c,True);yo=1-x['y']
        bets.append(dict(game=i['game'],clv=100*(pc-(ask_o+f_o)),y=yo,ask=ask_o,fee=f_o,side='other'))
print('T10 bets',len(bets),'of',len(t),collections.Counter(b['side'] for b in bets))
if len(bets)>=5:
    m,lo,hi,p=boot_mean([b['clv'] for b in bets],[b['game'] for b in bets])
    r=boot_mean([(b['y']-b['ask']-b['fee'])/(b['ask']+b['fee']) for b in bets],[b['game'] for b in bets])
    print(f'T10 net CLV {m:.2f} [{lo:.2f},{hi:.2f}] p={p:.4f} ROI {r[0]*100:.1f}% [{r[1]*100:.1f},{r[2]*100:.1f}]')
    tests.append(dict(test='T10 Winner adjusted-prob bet rule',n_games=len(bets),net_clv_pts=m,ci_lo=lo,ci_hi=hi,p_value=p,preregistered=True,roi=r[0]))
# ---- T11/T12 ladders
pk={}
for m in ['picks-2026-11','picks-2026-12']:
    for r in json.load(open(S+m+'.json')):
        if r['sport']=='cbb' and r['market'] in('Spread','Game total'): pk[r['k']]=r
SP={};TO={}
for m in json.load(open(S+'raw/markets-KXNCAAMBSPREAD.json')): SP.setdefault(m['e'],[]).append(m)
for m in json.load(open(S+'raw/markets-KXNCAAMBTOTAL.json')): TO.setdefault(m['e'],[]).append(m)
sim=__import__('difflib')
def interp(pts,x):
    pts=sorted(pts)
    lo=[p for p in pts if p[0]<=x];hi=[p for p in pts if p[0]>=x]
    if not lo or not hi: return None
    a,b=lo[-1],hi[0]
    if a[0]==b[0]: return a[1]
    return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])
ladder_items={'Spread':[],'Game total':[]};drop=collections.Counter()
for k,r in pk.items():
    g=gm.get(r['game'])
    if not g or r.get('result') not in('won','lost'): drop['nomap/result']+=1;continue
    tc=ts(r['at']);suf=g['event'].split('-')[1]
    if r['market']=='Spread':
        hs=g.get('hsub');as_=g.get('asub')
        # hsub assigned in build_tickers only for rows built; recompute
        subs=list(g['markets']);import re
        norm=lambda s:re.sub(r'[^a-z]','',s.lower().replace('state','st').replace('saint','st').replace('appalachian','app'))
        f=lambda x,y:max(sim.SequenceMatcher(None,norm(x),norm(y)).ratio(),1.0 if norm(y).startswith(norm(x)) or norm(x).startswith(norm(y)) else 0)
        s0,s1=subs
        hs,as_=(s0,s1) if f(s0,g['h'])+f(s1,g['a'])>=f(s1,g['h'])+f(s0,g['a']) else (s1,s0)
        pts=[]
        for m in SP.get('KXNCAAMBSPREAD-'+suf,[]):
            q=quote_at(CL.get(m['t'],[]),tc,3*3600)
            if q is None: continue
            p=prop(q[1],1-q[0]);kk=abs(m['strike'])
            if m['sub'].startswith(hs+' wins'): pts.append((kk,p))
            elif m['sub'].startswith(as_+' wins'): pts.append((-kk,1-p))
        thr=-r['line'] if r['side']=='home' else r['line']   # P(Hmargin>thr)
        F=interp(pts,thr)
        if F is None: drop['unbracketed']+=1;continue
        pm=F if r['side']=='home' else 1-F
    else:
        pts=[]
        for m in TO.get('KXNCAAMBTOTAL-'+suf,[]):
            q=quote_at(CL.get(m['t'],[]),tc,3*3600)
            if q is None: continue
            pts.append((m['strike'],prop(q[1],1-q[0])))
        F=interp(pts,r['line'])
        if F is None: drop['unbracketed']+=1;continue
        pm=F if r['side']=='Over' else 1-F
    e=(r['tools'][list(r['tools'])[0]]['edge'])
    ladder_items[r['market']].append(dict(game=r['game'],date=r['start'][:10],pm=min(max(pm,.02),.98),x=e,y=1.0 if r['result']=='won' else 0.0,k=k))
print('ladder drops',drop,{k:len(v) for k,v in ladder_items.items()})
for mk,lab in [('Spread','T11 Spread walk-forward logloss'),('Game total','T12 Total walk-forward logloss')]:
    it=ladder_items[mk]
    print(mk,'mean market p',st.mean(i['pm'] for i in it),'cover rate',st.mean(i['y'] for i in it),'mean edge',st.mean(i['x'] for i in it))
    t=walk(it,minTrain=100)
    if len(t)>20: llboot(t,lab,tests)
    # pooled in-sample slope for info
    w=fit(np.array([[i['x']] for i in it]),np.array([lg(i['pm']) for i in it]),np.array([i['y'] for i in it]));print(' in-sample a,b',w)
json.dump(tests,open(S+'an_b.json','w'))
