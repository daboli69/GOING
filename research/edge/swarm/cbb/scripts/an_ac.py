import sys;sys.path.insert(0,'/home/user/GOING/research/edge/swarm/cbb/scripts')
from lib import *
import collections,statistics as st
rows,C1,CH=load()
OUT=json.load(open(S+'raw/OUTCOMES_DO_NOT_OPEN_BEFORE_PREREG.json'))
gm=json.load(open(S+'gamemap.json'))
mk={}
for f in ['KXNCAAMBGAME']:
    for m in json.load(open(S+'raw/markets-%s.json'%f)): mk[m['t']]=m
res=[];results={}
def settle(tk,yes):
    r=OUT.get(tk,[None])[0]
    if r not in('yes','no'): return None
    return 1.0 if (r=='yes')==yes else 0.0
for r in rows:
    x=clv_row(r,C1,CH)
    if not x: continue
    x.update(r);x['y']=settle(r['ticker'],r['yes'])
    if r['market']=='Winner':
        x['vol']=mk[r['ticker']]['vol']+mk[r['other']]['vol']
        # home-team prob views for (c)
        q=get_quote(r['ticker'],ts(r['at']),C1,CH,3*3600)
    res.append(x)
W=[x for x in res if x['market']=='Winner'];SPR=[x for x in res if x['market']=='Spread'];TOT=[x for x in res if x['market']=='Game total']
print('n',len(W),len(SPR),len(TOT),'settle none',sum(1 for x in res if x['y'] is None))
vs=sorted(x['vol'] for x in W);t1,t2=vs[len(vs)//3],vs[2*len(vs)//3];print('vol terciles',t1,t2)
for x in W: x['tier']='low' if x['vol']<=t1 else 'mid' if x['vol']<=t2 else 'high'
for x in W: x['pg']=x['prob'];x['gap']=x['prob']-x['pmid_cap']
def roi(xs):
    v=[(x['y']-x['ask']-x['fee'])/(x['ask']+x['fee']) for x in xs if x['y'] is not None];g=[x['game'] for x in xs if x['y'] is not None]
    return boot_mean(v,g) if v else None
tests=[]
def T(name,xs,pre=True):
    if len(xs)<5: print(name,'n',len(xs));return
    m,lo,hi,p=boot_mean([x['clv'] for x in xs],[x['game'] for x in xs])
    r=roi(xs)
    print(f"{name}: n={len(xs)} netCLV={m:.2f} [{lo:.2f},{hi:.2f}] p={p:.4f} gross={st.mean(x['gross'] for x in xs):.2f} ROI={r[0]*100:.1f}% [{r[1]*100:.1f},{r[2]*100:.1f}] fee={st.mean(x['fee'] for x in xs)*100:.2f} spr={st.mean(x['spread_cap'] for x in xs)*100:.2f}")
    tests.append(dict(test=name,n_games=len(xs),net_clv_pts=m,ci_lo=lo,ci_hi=hi,p_value=p,preregistered=pre,roi=r[0],roi_lo=r[1],roi_hi=r[2],gross=st.mean(x['gross'] for x in xs)))
T('T1 Winner all',W)
T('T2 Winner model-gap>=3pts',[x for x in W if x['gap']>=.03])
T('T3 Spread exact strike',SPR)
T('T4 Total exact strike',TOT)
for i,t in enumerate(['low','mid','high']): T(f'T{5+i} Winner tier {t}',[x for x in W if x['tier']==t])
T('T8 Winner capture spread>=2c',[x for x in W if x['spread_cap']>=.0199])
T('T13 low tier gap>=3pts',[x for x in W if x['tier']=='low' and x['gap']>=.03])
# extra exploratory (not prereg)
T('X Winner capture spread<=1c',[x for x in W if x['spread_cap']<=.0101],False)
T('X Winner gap>=5pts',[x for x in W if x['gap']>=.05],False)
T('X Winner gap<=-3pts (model disagrees)',[x for x in W if x['gap']<=-.03],False)
# GOING pick home vs away
T('X Winner picks home side',[x for x in W if x['side']=='home'],False)
T('X Winner picks away side',[x for x in W if x['side']=='away'],False)
# gross close-vs-capture drift by tier
for t in ['low','mid','high']:
    xs=[x for x in W if x['tier']==t];print(t,'n',len(xs),'median vol',st.median(x['vol'] for x in xs),'median capspread',st.median(x['spread_cap'] for x in xs)*100,'median quote age min',st.median(x['age'] for x in xs)/60,'abs(close-mid) pts',st.mean(abs(x['pclose']-x['pmid_cap']) for x in xs)*100)
# T14-16 slope: use picked side probs: dm = pclose - pmid_cap (picked side), gap = pg - pmid_cap
def slope(xs):
    d=np.array([x['gap'] for x in xs]);y=np.array([x['pclose']-x['pmid_cap'] for x in xs]);g=np.array([x['game'] for x in xs])
    u,inv=np.unique(g,return_inverse=True);rng=np.random.default_rng(3);k=len(u)
    def b(ix):
        dd=d[ix];yy=y[ix];dd=dd-dd.mean();return (dd*(yy-yy.mean())).sum()/(dd*dd).sum()
    est=b(np.arange(len(d)));bs=[]
    idx=[np.where(inv==i)[0] for i in range(k)]
    for _ in range(2000):
        s=rng.integers(0,k,k);bs.append(b(np.concatenate([idx[i] for i in s])))
    bs=np.array(bs);return est,np.percentile(bs,2.5),np.percentile(bs,97.5),max(float(((bs-est)>=est).mean()),1/2000)
for name,xs in [('T14 slope low',[x for x in W if x['tier']=='low']),('T15 slope mid+high',[x for x in W if x['tier']!='low'])]:
    e,lo,hi,p=slope(xs);print(f'{name}: n={len(xs)} slope={e:.3f} [{lo:.3f},{hi:.3f}] p={p:.4f}')
    tests.append(dict(test=name,n_games=len(xs),net_clv_pts=None,slope=e,ci_lo=lo,ci_hi=hi,p_value=p,preregistered=True))
json.dump(dict(tests=tests,W=[{k:v for k,v in x.items() if k in('game','date','clv','y','gap','tier','pclose','pmid_cap','pg','ask','fee','at','start','side','ticker','other','vol','spread_cap')} for x in W]),open(S+'an_ac.json','w'))
# DK vs Kalshi close descriptive
import math
for xs,name in [(SPR,'Spread'),(TOT,'Total')]:
    d=[]
    for x in xs:
        o=x['odds'];
        if o is None: continue
        imp=100/(o+100) if o>0 else -o/(-o+100)
        d.append(100*(x['pclose']-imp))  # kalshi fair close prob minus DK posted implied (incl vig)
    print(name,'DK-implied vs Kalshi close fair: mean',round(st.mean(d),2),'n',len(d),'(positive = DK price better than Kalshi fair)')
