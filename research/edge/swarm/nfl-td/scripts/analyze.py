import json,math,bisect,collections,sys
import numpy as np
R='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-td/';RW=R+'raw/'
OUT='/home/user/GOING/research/edge/swarm/nfl-td/'
rng=np.random.default_rng(7);B=5000
fee=lambda P: math.ceil(0.07*P*(1-P)*100-1e-9)/100
rows=json.load(open(R+'table.json'));G=json.load(open(R+'games.json'))
C=json.load(open(RW+'candles2.json'))
results=[];log=[]
def lg(p): p=np.clip(p,1e-4,1-1e-4);return np.log(p/(1-p))
def sg(x): return 1/(1+np.exp(-x))
def boot_mean(vals,games,B=B,side='le'):
    """game-clustered bootstrap of the mean of vals (ratio of sums over bets). returns mean,lo,hi,p(one-sided mean<=0)"""
    vals=np.asarray(vals,float);games=np.asarray(games)
    u,inv=np.unique(games,return_inverse=True);k=len(u)
    s=np.bincount(inv,weights=vals,minlength=k);n=np.bincount(inv,minlength=k).astype(float)
    idx=rng.integers(0,k,(B,k));ms=s[idx].sum(1)/np.maximum(n[idx].sum(1),1)
    m=vals.mean();lo,hi=np.percentile(ms,[2.5,97.5]);p=(np.sum(ms<=0)+1)/(B+1)
    return m,lo,hi,p,k
def power_fields(vals,games,zz=3.79):
    vals=np.asarray(vals,float);games=np.asarray(games);u,inv=np.unique(games,return_inverse=True)
    gm=np.bincount(inv,weights=vals)/np.bincount(inv);sdg=float(gm.std(ddof=1)) if len(u)>1 else float('nan')
    return dict(sd_game_mean=round(sdg,4),mde_80pct_power=round(zz*sdg/math.sqrt(len(u)),4),games_for_1_unit=int(math.ceil((zz*sdg)**2)) if sdg==sdg else None)
def rec(test,vals,games,pre=True,note=''):
    if len(vals)==0: print(test,'NO DATA');results.append(dict(test=test,n_games=0,n_bets=0,net_clv_pts=None,ci_lo=None,ci_hi=None,p_value=None,preregistered=pre,note='no data'));return
    m,lo,hi,p,k=boot_mean(vals,games)
    d=dict(test=test,n_games=int(k),n_bets=int(len(vals)),net_clv_pts=round(float(m),3),ci_lo=round(float(lo),3),ci_hi=round(float(hi),3),p_value=round(float(p),4),preregistered=pre,note=note)
    d.update(power_fields(vals,games));results.append(d);print(d);return d
def roi(cost,win,games):
    cost=np.asarray(cost);win=np.asarray(win);u,inv=np.unique(games,return_inverse=True);k=len(u)
    sc=np.bincount(inv,weights=cost,minlength=k);sw=np.bincount(inv,weights=win,minlength=k)
    idx=rng.integers(0,k,(2000,k));r=(sw[idx].sum(1)-sc[idx].sum(1))/sc[idx].sum(1)
    return float((win.sum()-cost.sum())/cost.sum()),float(np.percentile(r,2.5)),float(np.percentile(r,97.5))
def mid(a,b): return (a+b)/2
A=[r for r in rows if r['series']=='KXNFLTD' and r['lad']=='1']
F=[r for r in rows if r['series']=='KXNFLFIRSTTD']
T2=[r for r in rows if r['series']=='KXNFLTD' and r['lad']=='2']
for r in rows:
    r['m60']=mid(r['b60'],r['a60']) if r['a60'] else None
    r['mc']=mid(r['bc'],r['ac']) if r['ac'] else None
Aq=[r for r in A if r['m60'] is not None and r['mc'] is not None]
Fq=[r for r in F if r['m60'] is not None and r['mc'] is not None]
print('anytime markets',len(A),'with T60+close quote',len(Aq),'first',len(F),len(Fq),'games',len(set(r['game'] for r in Aq)))
# ---------- T1
def logit_fit(x,y,ridge=0.0,offset=None,intercept=True):
    X=np.column_stack([np.ones(len(x)),x]) if intercept else x.reshape(-1,1)
    w=np.zeros(X.shape[1]);
    if intercept: w[1]=1.0
    off=0 if offset is None else offset
    for _ in range(50):
        z=X@w+off;p=sg(z);g=X.T@(p-y)+ridge*np.r_[0,w[1:]-(1 if intercept else 0)] if False else X.T@(p-y)
        Hs=(X*(p*(1-p))[:,None]).T@X
        w=w-np.linalg.solve(Hs+1e-9*np.eye(len(w)),g)
    return w
def slope_boot(sub,label):
    y=np.array([r['y'] for r in sub],float);x=lg(np.array([r['m60'] for r in sub]));gm=np.array([r['game'] for r in sub])
    u,inv=np.unique(gm,return_inverse=True);k=len(u)
    members=[np.where(inv==i)[0] for i in range(k)]
    w=logit_fit(x,y);bs=[]
    for _ in range(1000):
        ii=np.concatenate([members[j] for j in rng.integers(0,k,k)])
        try: bs.append(logit_fit(x[ii],y[ii])[1])
        except Exception: pass
    bs=np.array(bs);lo,hi=np.percentile(bs,[2.5,97.5]);se=bs.std()
    p=2*(1-0.5*(1+math.erf(abs(w[1]-1)/se/math.sqrt(2)))) if se>0 else None
    d=dict(test='T1 slope '+label,n_games=int(k),n_bets=len(sub),net_clv_pts=round(float(w[1]),3),ci_lo=round(float(lo),3),ci_hi=round(float(hi),3),p_value=round(float(p),4),preregistered=True,note='logit slope of outcome on logit(T60 mid); 1 = calibrated; net_clv_pts field holds the slope')
    results.append(d);print(d);return d
T1={}
for pos in ['QB','RB','WR','TE',None]:
    sub=[r for r in Aq if (pos is None or r['pos']==pos)]
    T1[pos or 'pooled']=slope_boot(sub,pos or 'pooled')
print('calibration (anytime, T60 mid)')
bins=[0,.05,.10,.20,.30,.45,1.01];cal=[]
for pos in [None,'QB','RB','WR','TE']:
    for lo,hi in zip(bins[:-1],bins[1:]):
        s=[r for r in Aq if (pos is None or r['pos']==pos) and lo<=r['m60']<hi]
        if s: cal.append((pos or 'all',lo,hi,len(s),round(np.mean([r['m60'] for r in s]),3),round(np.mean([r['y'] for r in s]),3),round(np.mean([r['a60']-r['b60'] for r in s])*100,2)))
for c in cal: print(c)
# overround analogue
byg=collections.defaultdict(list)
for r in Aq: byg[r['game']].append(r)
ratio=[(sum(r['m60'] for r in v),sum(r['y'] for r in v)) for v in byg.values()]
print('anytime: sum of mids per game',np.mean([a for a,b in ratio]),'realized TD scorers listed',np.mean([b for a,b in ratio]))
sp=np.mean([r['a60']-r['b60'] for r in Aq])*100;print('mean round trip spread pts',sp)
# ---------- bets rules
def kbet_yes(r,entry='a60',close='mc'):
    ask=r[entry];c=ask+fee(ask);return 100*(r[close]-c),c,(1 if r['y'] else 0)
def kbet_no(r,entry='b60',close='mc'):
    cost=1-r[entry];c=cost+fee(cost);return 100*((1-r[close])-c),c,(1-r['y'])
def run_rule(name,sub,fn,pre=True,note=''):
    if not sub: return rec(name,[],[],pre)
    v=[fn(r) for r in sub];clv=[x[0] for x in v];d=rec(name,clv,[r['game'] for r in sub],pre,note)
    cost=[x[1] for x in v];win=[x[2] for x in v];ro=roi(cost,win,np.array([r['game'] for r in sub]))
    d['roi']=round(ro[0],4);d['roi_lo']=round(ro[1],4);d['roi_hi']=round(ro[2],4);print('   ROI',d['roi'],d['roi_lo'],d['roi_hi'],'mean cost',round(np.mean(cost),3),'hit',round(np.mean(win),3))
    return d
run_rule('T2 buy NO anytime mid<=0.12',[r for r in Aq if r['m60']<=0.12],kbet_no)
run_rule('T3 buy YES anytime mid>=0.40',[r for r in Aq if r['m60']>=0.40],kbet_yes)
# halves
dates=sorted(set(r['ko'] for r in Aq));med=np.median([r['ko'] for r in Aq])
for nm,f in [('T2 first half',lambda r:r['m60']<=.12 and r['ko']<=med),('T2 second half',lambda r:r['m60']<=.12 and r['ko']>med),('T3 first half',lambda r:r['m60']>=.4 and r['ko']<=med),('T3 second half',lambda r:r['m60']>=.4 and r['ko']>med)]:
    s=[r for r in Aq if f(r)];fn=kbet_no if nm.startswith('T2') else kbet_yes
    run_rule(nm+' (descriptive)',s,fn,pre=False)
# T4 first-TD field
byf=collections.defaultdict(list)
for r in Fq: byf[r['game']].append(r)
fs=[sum(r['m60'] for r in v) for v in byf.values()]
print('first-TD field sum of asks',np.mean([sum(r['a60'] for r in v) for v in byf.values()]),'bids',np.mean([sum(r['b60'] for r in v) for v in byf.values()]),'spread pts',np.mean([(r['a60']-r['b60'])*100 for r in Fq]))
print('first-TD field sum of T60 mids per game: mean',np.mean(fs),'median',np.median(fs),'n',len(fs),'listed per game',np.mean([len(v) for v in byf.values()]))
for pos in ['QB','RB','WR','TE',None]:
    sub=[r for r in Fq if (pos is None or r['pos']==pos)]
    d=slope_boot(sub,'FIRST '+(pos or 'pooled'));d['test']='T4b first-TD '+d['test'][3:]
# 2+ descriptive
T2q=[r for r in T2 if r['m60'] is not None]
am={(r['game'],r['pid']):r for r in Aq if r['pid']}
pairs=[(r,am[(r['game'],r['pid'])]) for r in T2q if r['pid'] and (r['game'],r['pid']) in am]
if pairs:
    q=[-math.log(1-a['m60']) for r,a in pairs];imp=[1-math.exp(-x)*(1+x) for x in q]
    print('2+ pairs',len(pairs),'mean 2+ mid',np.mean([r['m60'] for r,a in pairs]),'poisson-implied',np.mean(imp),'realized',np.mean([r['y'] for r,a in pairs]),'anytime mean',np.mean([a['m60'] for r,a in pairs]))
    for pos in ['QB','RB','WR','TE']:
        s=[(r,a,i) for (r,a),i in zip(pairs,imp) if a['pos']==pos]
        if s: print('  2+',pos,len(s),'mid',round(np.mean([r['m60'] for r,a,i in s]),4),'pois',round(np.mean([i for r,a,i in s]),4),'real',round(np.mean([r['y'] for r,a,i in s]),4))
# ---------- picks
picks=[]
for f in ['picks-2026-11','picks-2026-12']:
    for x in json.load(open(R+f+'.json')):
        if x['sport']=='nfl' and x['kind']=='prop' and x['market'] in('Anytime TD','First TD') and x['side']=='Over': picks.append(x)
tk={}
for r in rows:
    if r['pid']: tk[(r['game'],r['pid'],'A' if r['series']=='KXNFLTD' and r['lad']=='1' else 'F' if r['series']=='KXNFLFIRSTTD' else 'X')]=r
def am2p(o):
    o=float(o.replace('+',''));return 100/(o+100) if o>0 else -o/(-o+100)
def cquote(t,tsec):
    cs=C.get(t) or [];ends=[c[0] for c in cs];i=bisect.bisect_right(ends,tsec)-1
    while i>=0:
        e,b,a=cs[i][0],cs[i][1],cs[i][2]
        if b is not None and a is not None and 0<b<a<1: return b,a,e
        i-=1
from datetime import datetime
def tsx(i): return datetime.fromisoformat(i.replace('Z','+00:00')).timestamp()
prow=[];miss=collections.Counter()
for p in picks:
    key=(p['game'],p['id'],'A' if p['market']=='Anytime TD' else 'F');r=tk.get(key)
    if not r: miss['unmapped/unsettled']+=1;continue
    if r['mc'] is None: miss['noclose']+=1;continue
    ent=am2p(p['odds']);at=tsx(p['at']);cq=cquote(r['t'],at+60)
    prow.append(dict(game=p['game'],mk=key[2],entry=ent,candle_ask=cq[1] if cq else None,mc=r['mc'],y=r['y'],at=at,ko=r['ko'],pos=r['pos'],pid=p['id'],t=r['t'],mins=(r['ko']-at)/60,week=r['week'],dep=p['date']))
print('picks',len(picks),'mapped',len(prow),miss)
print('median minutes before kickoff',np.median([x['mins'] for x in prow]))
d=[x['candle_ask']-x['entry'] for x in prow if x['candle_ask']]
print('candle ask minus quoted odds prob: mean',np.mean(d)*100,'abs',np.mean(np.abs(d))*100,'n',len(d))
def pickclv(sub,entry_key):
    out=[]
    for x in sub:
        e=x[entry_key] if x[entry_key] is not None else x['entry'];c=e+fee(e);out.append(100*(x['mc']-c))
    return out
for mk,name in [('A','T5 GOING Anytime TD picks'),('F','T6 GOING First TD picks')]:
    sub=[x for x in prow if x['mk']==mk]
    if not sub: continue
    clv=pickclv(sub,'entry');d=rec(name,clv,[x['game'] for x in sub],True,'entry = quoted pick odds as ask, fee added, close = close mid')
    cost=[x['entry']+fee(x['entry']) for x in sub];win=[x['y'] for x in sub];ro=roi(cost,win,np.array([x['game'] for x in sub]))
    d['roi']=round(ro[0],4);d['roi_lo']=round(ro[1],4);d['roi_hi']=round(ro[2],4);print('   ROI',d['roi'],d['roi_lo'],d['roi_hi'],'hit',np.mean(win),'mean cost',np.mean(cost))
    clv2=pickclv(sub,'candle_ask');rec(name+' (sensitivity: candle ask at capture)',clv2,[x['game'] for x in sub],False)
    # unique-game collapsed (many picks per game); bets per game
    print('   bets',len(sub),'games',len(set(x['game'] for x in sub)),'bets/game',len(sub)/len(set(x['game'] for x in sub)))
# gross CLV
for mk in 'AF':
    sub=[x for x in prow if x['mk']==mk];print(mk,'gross CLV pts',np.mean([100*(x['mc']-x['entry']) for x in sub]),'mean entry',np.mean([x['entry'] for x in sub]),'mean close',np.mean([x['mc'] for x in sub]))
# picks by position
for pos in ['QB','RB','WR','TE']:
    sub=[x for x in prow if x['mk']=='A' and x['pos']==pos]
    if len(sub)>20: print('anytime picks',pos,len(sub),np.mean(pickclv(sub,'entry')))
json.dump(dict(cal=cal),open(R+'cal.json','w'))
# ---------- model information
def model_prob(game,pid,live_only):
    g=G[game];pl=g['live_players']
    if pl and pid in pl: return pl[pid][4],pl[pid][5],'live'
    if live_only: return None,None,None
    pl=g['bt_players']
    if pl and pid in pl: return pl[pid][4],pl[pid][5],'bt'
    return None,None,None
def fit_b(m,d,y,ridge=1.0):
    b=0.0
    for _ in range(50):
        p=sg(m+b*d);g=d@(p-y)+ridge*b;h=(d*d*p*(1-p)).sum()+ridge;b-=g/h
    return b
def walk(sample,min_train=2,gap=1):
    """sample: dict with week, m,d,y arrays etc. returns per-row adjusted prob for test rows"""
    weeks=sorted(set(s['week'] for s in sample));out=[]
    for w in weeks:
        tr=[s for s in sample if s['week']<=w-1-gap]
        if len(set(s['week'] for s in tr))<min_train: continue
        te=[s for s in sample if s['week']==w]
        m=np.array([s['m'] for s in tr]);d=np.array([s['d'] for s in tr]);y=np.array([s['y'] for s in tr],float)
        b=fit_b(m,d,y)
        for s in te: out.append(s|dict(b=b,padj=float(sg(s['m']+b*s['d']))))
    return out
def model_tests(live_only,tag):
    samp=[]
    for r in Aq:
        if not r['pid']: continue
        pa,pf,src=model_prob(r['game'],r['pid'],live_only)
        if pa is None: continue
        pa=min(max(pa,0.005),0.995);m=float(lg(np.array([r['m60']]))[0]);samp.append(dict(week=r['week'],game=r['game'],m=m,d=float(lg(np.array([pa]))[0])-m,y=r['y'],pa=pa,mid=r['m60'],ask=r['a60'],mc=r['mc'],src=src,pos=r['pos']))
    print(tag,'sample',len(samp),'weeks',sorted(set(s['week'] for s in samp)),'games',len(set(s['game'] for s in samp)))
    raw_diff=np.mean([ (s['pa']-s['y'])**2-(s['mid']-s['y'])**2 for s in samp]) if samp else None
    print(tag,'raw model Brier minus market Brier (no fitting)',raw_diff,'raw model mean',np.mean([s['pa'] for s in samp]),'market mean',np.mean([s['mid'] for s in samp]),'realized',np.mean([s['y'] for s in samp]))
    tst=walk(samp)
    if not tst: print(tag,'no walk-forward test rows');results.append(dict(test=tag+' T model log-loss',n_games=0,note='no test rows',preregistered=True));return
    y=np.array([s['y'] for s in tst],float);pm=np.array([s['mid'] for s in tst]);pad=np.array([s['padj'] for s in tst])
    ll=lambda p:-(y*np.log(p)+(1-y)*np.log(1-p))
    dl=ll(pad)-ll(pm);gm=[s['game'] for s in tst]
    m,lo,hi,p,k=boot_mean(dl,gm)
    p2=2*min(p,1-p+1/(B+1))
    d=dict(test=tag+' log-loss adjusted minus market (x1)',n_games=int(k),n_bets=len(tst),net_clv_pts=round(float(m),5),ci_lo=round(float(lo),5),ci_hi=round(float(hi),5),p_value=round(float(min(p2,1)),4),preregistered=True,note='negative = model adds information; value is log loss difference, not points; mean b=%.3f'%np.mean([s['b'] for s in tst]))
    d.update(power_fields(dl,gm));results.append(d);print(d)
    rawd=-(y*np.log(np.clip(np.array([s['pa'] for s in tst]),1e-4,1))+(1-y)*np.log(np.clip(1-np.array([s['pa'] for s in tst]),1e-4,1)))-ll(pm)
    mm,lo2,hi2,pp,kk=boot_mean(rawd,gm);print(tag,'raw (unadjusted) model log loss minus market on test rows',mm,lo2,hi2,'p',2*min(pp,1-pp))
    results.append(dict(test=tag+' raw model log loss minus market (no fitting)',n_games=int(kk),n_bets=len(tst),net_clv_pts=round(float(mm),5),ci_lo=round(float(lo2),5),ci_hi=round(float(hi2),5),p_value=round(float(2*min(pp,1-pp)),4),preregistered=False,note='log loss difference, positive = model worse than market'))
    sel=[s for s in tst if s['padj']>=s['ask']+fee(s['ask'])+0.02]
    if sel:
        clv=[100*(s['mc']-(s['ask']+fee(s['ask']))) for s in sel]
        dd=rec(tag.replace('T7','T8').replace('T9','T10')+' model bets (adj >= ask+fee+2pts)',clv,[s['game'] for s in sel],True)
        cost=[s['ask']+fee(s['ask']) for s in sel];win=[s['y'] for s in sel];ro=roi(cost,win,np.array([s['game'] for s in sel]));dd['roi']=round(ro[0],4);dd['roi_lo']=round(ro[1],4);dd['roi_hi']=round(ro[2],4);print('   ROI',dd['roi'],dd['roi_lo'],dd['roi_hi'])
    else:
        print(tag,'no bets selected');results.append(dict(test=tag.replace('T7','T8').replace('T9','T10')+' model bets',n_games=0,n_bets=0,note='no bets selected',preregistered=True))
    return tst
model_tests(True,'T7 live')
model_tests(False,'T9 live+backtest')
# ---------- first vs anytime
Fm={(r['game'],r['pid']):r for r in Fq if r['pid']}
byg2=collections.defaultdict(list)
for r in Aq:
    if r['pid'] and (r['game'],r['pid']) in Fm: byg2[r['game']].append(r)
samp=[]
for g,v in byg2.items():
    # intensities over all anytime-quoted players in the game (also those without first quote)
    allp=[r for r in Aq if r['game']==g];Q=sum(-math.log(1-min(r['m60'],.999)) for r in allp)
    for r in v:
        q=-math.log(1-min(r['m60'],.999));f=q/Q*(1-math.exp(-Q));fr=Fm[(g,r['pid'])]
        samp.append(dict(game=g,week=r['week'],f=f,fm=fr['m60'],fb=fr['b60'],fa=fr['a60'],fc=fr['mc'],y=fr['y'],pos=r['pos']))
print('first/anytime pairs',len(samp),'games',len(set(s['game'] for s in samp)))
print('mean implied f',np.mean([s['f'] for s in samp]),'mean first mid',np.mean([s['fm'] for s in samp]),'realized',np.mean([s['y'] for s in samp]))
print('corr log(f/fm) vs y',np.corrcoef([math.log(s['f']/s['fm']) for s in samp],[s['y'] for s in samp])[0,1])
weeks=sorted(set(s['week'] for s in samp));tst=[]
for w in weeks:
    tr=[s for s in samp if s['week']<=w-2]
    if len(set(s['week'] for s in tr))<2: continue
    k=sum(s['y'] for s in tr)/sum(s['f'] for s in tr)
    tst+= [s|dict(k=k) for s in samp if s['week']==w]
print('T11 test rows',len(tst),'weeks',sorted(set(s['week'] for s in tst)),'k values',sorted(set(round(s['k'],3) for s in tst)))
L=[s for s in tst if s['f']*s['k']>=s['fa']+fee(s['fa'])+0.005]
Sx=[s for s in tst if (1-s['f']*s['k'])>=(1-s['fb'])+fee(1-s['fb'])+0.005]
def frule(name,sub,yes):
    if not sub: results.append(dict(test=name,n_games=0,n_bets=0,note='no bets selected',preregistered=True));print(name,'no bets');return
    if yes: clv=[100*(s['fc']-(s['fa']+fee(s['fa']))) for s in sub];cost=[s['fa']+fee(s['fa']) for s in sub];win=[s['y'] for s in sub]
    else: clv=[100*((1-s['fc'])-((1-s['fb'])+fee(1-s['fb']))) for s in sub];cost=[(1-s['fb'])+fee(1-s['fb']) for s in sub];win=[1-s['y'] for s in sub]
    d=rec(name,clv,[s['game'] for s in sub],True);ro=roi(cost,win,np.array([s['game'] for s in sub]));d['roi']=round(ro[0],4);d['roi_lo']=round(ro[1],4);d['roi_hi']=round(ro[2],4);print('   ROI',d['roi'],d['roi_lo'],d['roi_hi'],'hit',np.mean(win),'cost',np.mean(cost))
frule('T11 first-TD buy YES where implied > ask+fee+0.5pt',L,True)
frule('T12 first-TD buy NO where implied low',Sx,False)
# ungated info check: does implied (calibrated) beat first mid in log loss?
if tst:
    y=np.array([s['y'] for s in tst],float);pf=np.clip(np.array([s['f']*s['k'] for s in tst]),1e-4,.99);pm=np.array([s['fm'] for s in tst])
    ll=lambda p:-(y*np.log(p)+(1-y)*np.log(1-p))
    m,lo,hi,p,k=boot_mean(ll(pf)-ll(pm),[s['game'] for s in tst]);print('first-TD implied(calibrated) minus market log loss',m,lo,hi,'games',k)
    results.append(dict(test='T11b first-TD implied-from-anytime log loss minus market',n_games=int(k),n_bets=len(tst),net_clv_pts=round(float(m),5),ci_lo=round(float(lo),5),ci_hi=round(float(hi),5),p_value=round(float(2*min(p,1-p)),4),preregistered=False,note='log loss difference, negative = implied beats market'))
json.dump(results,open(OUT+'results.json','w'),indent=1)
