# Analysis for PREREG.md. Run: python3 -I analyze.py <scratch dir> <out dir>
import json,sys,math,bisect,re,random,datetime as dt
S,OUT=sys.argv[1],sys.argv[2]
PROBIT=len(sys.argv)>3
SUF=' [probit]' if PROBIT else ''
from statistics import NormalDist
Z=NormalDist().inv_cdf
SER=['KXNBAGAME','KXNBASPREAD','KXNBATOTAL','KXNBATEAMTOTAL','KXNBA1HSPREAD','KXNBA1HTOTAL','KXNBA1QSPREAD','KXNBA1QTOTAL']
fee=lambda P: math.ceil(0.07*P*(1-P)*100-1e-9)/100
def ts(s): return dt.datetime.fromisoformat(s.replace('Z','+00:00')).replace(tzinfo=dt.timezone.utc).timestamp() if 'T' in s else None
games=json.load(open(S+'/games.json'))
G={g['ev']:g for g in games}
for g in games:
    s=g['tip'];s=s if s.count(':')>1 else s.replace('Z',':00Z');g['T']=dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
    g['D']=dt.datetime.strptime(g['date'],'%y%b%d').date() if False else dt.datetime.strptime(g['date'].title(),'%y%b%d').date()
meta={};res={}
for s in SER:
    for m in json.load(open(f'{S}/meta/meta-{s}.json')): meta[m['t']]=m
    for t,r in json.load(open(f'{S}/res/res-{s}.json')): res[t]=r
cand={}
for s in SER:
    for t,v in json.load(open(f'{S}/cand/c-{s}.json')).items():
        if v: cand[t]=([c[0] for c in v],v)
byev={}
for t,m in meta.items():
    if t not in cand: continue
    s=t.split('-')[0];ev=t.split('-')[1];byev.setdefault((s,ev),[]).append(t)

def quote(t,when,maxage=45*60):
    if t not in cand: return None
    T_,v=cand[t];i=bisect.bisect_right(T_,when)-1
    while i>=0 and when-T_[i]<=maxage:
        c=v[i]
        if c[1] is not None and c[2] is not None and c[2]>0 and c[1]>=0: return (c[1],c[2],T_[i])
        i-=1
    return None
def mid_ok(q): return q is not None and q[1]-q[0]<=0.10+1e-9 and q[0]>=0.01 and q[1]<=0.99
def closeprob(t,g):
    q=quote(t,g['T'],3600)
    return (q[0]+q[1])/2 if mid_ok(q) else None
def lastvol_minutes(t,when):
    T_,v=cand[t];i=bisect.bisect_right(T_,when)-1
    while i>=0 and not (v[i][3] or 0)>0: i-=1
    return None if i<0 else (when-T_[i])/60

def bet(t,buy_yes,when,g):
    """returns dict or None: entry at ask (yes) or 1-bid (no); CLV vs close mid of the same ticker."""
    q=quote(t,when)
    if q is None or q[0]<0.01 and not buy_yes or q[1]>0.99 and buy_yes: return None
    cp=closeprob(t,g)
    if cp is None: return None
    price=q[1] if buy_yes else 1-q[0]
    if not 0<price<1: return None
    f=fee(price);side=cp if buy_yes else 1-cp
    out=res.get(t);won=None if out not in('yes','no') else int((out=='yes')==buy_yes)
    return dict(clv=100*(side-price-f),price=price,fee=f,won=won,pnl=None if won is None else 100*(won-price-f),t=t)

# ---------- ladders
def team_of(t): m=re.match(r'^([A-Z]+)\d+$',t.split('-')[2]);return m.group(1) if m else None
def ladder(series,ev,when,kind,g,team=None):
    pts=[]
    for t in byev.get((series,ev),[]):
        m=meta[t]
        if m['strike'] is None: continue
        tm=team_of(t)
        if team and tm!=team: continue
        q=quote(t,when)
        if not mid_ok(q): continue
        mid=(q[0]+q[1])/2;k=m['strike']
        if kind=='margin':
            if tm==g['h']: pts.append((k,mid,t,+1))
            elif tm==g['a']: pts.append((-k,1-mid,t,-1))
        else: pts.append((k,mid,t,+1))
    pts.sort()
    out=[];prev=1.0
    for x,y,t,s in pts: prev=min(prev,y);out.append((x,prev,t,s))
    return out
def interp(l,target=0.5,at_x=None):
    if PROBIT and at_x is None:
        l=[(x,Z(min(.98,max(.02,y))),*r) for x,y,*r in l if .02<y<.98 or True]
        target=0.0
    if at_x is None:
        for (x0,y0,*_),(x1,y1,*_) in zip(l,l[1:]):
            if y0>=target>y1: return x0+(x1-x0)*(y0-target)/(y0-y1) if y0>y1 else x0
        return None
    for (x0,y0,*_),(x1,y1,*_) in zip(l,l[1:]):
        if x0<=at_x<=x1: return y0+(y1-y0)*(at_x-x0)/(x1-x0) if x1>x0 else y0
    return None
def nearest(l):
    return min(l,key=lambda p:abs(p[1]-0.5)) if l else None

# ---------- stats
rnd=random.Random(11)
def boot(vals,B=10000):
    n=len(vals)
    if n<2: return None
    m=sum(vals)/n;ms=[]
    for _ in range(B):
        s=0
        for _ in range(n): s+=vals[rnd.randrange(n)]
        ms.append(s/n)
    ms.sort();return m,ms[int(.025*B)],ms[int(.975*B)],sum(1 for x in ms if x<=0)/B
results=[];lines=[]
def record(name,rows,pre=True,note=''):
    name+=SUF;pre=pre and not PROBIT
    """rows: list of bet dicts (one per game)"""
    clv=[r['clv'] for r in rows]
    b=boot(clv)
    if b is None: lines.append(f'{name}: n={len(rows)} (too few) {note}');results.append(dict(test=name,n_games=len(rows),net_clv_pts=None,ci_lo=None,ci_hi=None,p_value=None,preregistered=pre));return
    pn=[r['pnl'] for r in rows if r['pnl'] is not None]
    pm=sum(pn)/len(pn) if pn else float('nan')
    sd=(sum((x-b[0])**2 for x in clv)/(len(clv)-1))**.5
    hit=sum(r['won'] for r in rows if r['won'] is not None)/max(1,len(pn))
    lines.append(f'{name}: n={len(rows)} netCLV={b[0]:.2f} [{b[1]:.2f},{b[2]:.2f}] p={b[3]:.3f} sd={sd:.2f} realized_pnl={pm:.2f} hit={hit:.3f} avg_price={sum(r["price"] for r in rows)/len(rows):.3f} {note}')
    results.append(dict(test=name,n_games=len(rows),net_clv_pts=round(b[0],3),ci_lo=round(b[1],3),ci_hi=round(b[2],3),p_value=round(b[3],4),preregistered=pre,realized_pnl_pts=None if pm!=pm else round(pm,3)))

# ================= Test A
mapk={'GS':'GSW','NO':'NOP','NY':'NYK','SA':'SAS','UTAH':'UTA','WSH':'WAS'};k=lambda x:mapk.get(x,x)
going=json.load(open(S+'/going.json'))
byespn={g['espn']:g for g in games}
A={n:[] for n in['A1','A1b','A2','A3']};ll=[];nomatch=0
for r in going:
    g=byespn.get(r['gid'])
    if not g: nomatch+=1;continue
    lean=k(r['side']);opp=g['h'] if lean==g['a'] else g['a']
    tl=f"KXNBAGAME-{g['ev']}-{lean}";to=f"KXNBAGAME-{g['ev']}-{opp}"
    if tl not in cand or to not in cand: continue
    at=ts(r['at']);Tg=g['T']
    def pair_close():
        a,b=closeprob(tl,g),closeprob(to,g)
        return None if a is None or b is None else a/(a+b)
    pc=pair_close()
    if pc is None: continue
    for key,when in(('A1',at),('A1b',Tg-3600)):
        q=quote(tl,when)
        if q is None: continue
        price=q[1];f=fee(price);o=res.get(tl)
        won=None if o not in('yes','no') else int(o=='yes')
        row=dict(clv=100*(pc-price-f),price=price,won=won,pnl=None if won is None else 100*(won-price-f))
        A[key].append(row)
        if key=='A1':
            mid=(q[0]+q[1])/2
            if r['prob']-mid>=0.05: A['A2'].append(row)
            qo=quote(to,when)
            if qo is not None and r['prob']-mid>=0.05:
                po=qo[1];fo=fee(po);oo=res.get(to);wo=None if oo not in('yes','no') else int(oo=='yes')
                A['A3'].append(dict(clv=100*((1-pc)-po-fo),price=po,won=wo,pnl=None if wo is None else 100*(wo-po-fo)))
    # log loss, home prob
    ph=r['prob'] if lean==g['h'] else 1-r['prob'];pm_=pc if lean==g['h'] else 1-pc
    o=res.get(f"KXNBAGAME-{g['ev']}-{g['h']}")
    if o in('yes','no'):
        y=1 if o=='yes' else 0;L=lambda p:-(y*math.log(p)+(1-y)*math.log(1-p))
        ll.append((L(ph),L(pm_),L(min(.97,max(.03,ph))) ))
print('GOING rows',len(going),'no game match',nomatch)
for kname,desc in(('A1','A1 buy GOING lean at capture'),('A1b','A1b buy GOING lean at T-60'),('A2','A2 lean only if GOING-mid>=5pts'),('A3','A3 fade when GOING-mid>=5pts')): record(desc,A[kname])
if ll:
    d=[a-b for a,b,_ in ll];b=boot(d)
    lines.append(f'A4 log loss GOING {sum(a for a,_,_ in ll)/len(ll):.4f} market close {sum(b_ for _,b_,_ in ll)/len(ll):.4f} diff(GOING-market) {b[0]:.4f} [{b[1]:.4f},{b[2]:.4f}] p(GOING better)={1-b[3]:.3f} n={len(ll)}')
    results.append(dict(test='A4 log loss diff GOING minus market (x100 in pts column)',n_games=len(ll),net_clv_pts=round(-100*b[0],3),ci_lo=round(-100*b[2],3),ci_hi=round(-100*b[1],3),p_value=round(1-b[3],4),preregistered=True))

# ================= Test B / C
def med_game(ev,when,series_t,series_s):
    return interp(ladder(series_t,ev,when,'total',G[ev])),interp(ladder(series_s,ev,when,'margin',G[ev]))
def ols(xs,ys):
    n=len(xs);mx=sum(xs)/n;my=sum(ys)/n;sxx=sum((x-mx)**2 for x in xs)
    if sxx<=0: return None
    b=sum((x-mx)*(y-my) for x,y in zip(xs,ys))/sxx;return my-b*mx,b
def features(ev,when,fam):
    g=G[ev]
    if fam in('1HT','1QT','B5a','B5b','1HS','1QS'):pass
    Gt=interp(ladder('KXNBATOTAL',ev,when,'total',g));Gm=interp(ladder('KXNBASPREAD',ev,when,'margin',g))
    out={}
    if fam=='1HT': out=dict(x=Gt,y=interp(ladder('KXNBA1HTOTAL',ev,when,'total',g)))
    if fam=='1QT': out=dict(x=Gt,y=interp(ladder('KXNBA1QTOTAL',ev,when,'total',g)))
    if fam=='1HS': out=dict(x=Gm,y=interp(ladder('KXNBA1HSPREAD',ev,when,'margin',g)))
    if fam=='1QS': out=dict(x=Gm,y=interp(ladder('KXNBA1QSPREAD',ev,when,'margin',g)))
    if fam=='5a':
        h=interp(ladder('KXNBATEAMTOTAL',ev,when,'total',g,team=g['h']));a=interp(ladder('KXNBATEAMTOTAL',ev,when,'total',g,team=g['a']))
        out=dict(x=None if h is None or a is None else h+a,y=Gt)
    if fam=='5b':
        h=interp(ladder('KXNBATEAMTOTAL',ev,when,'total',g,team=g['h']));a=interp(ladder('KXNBATEAMTOTAL',ev,when,'total',g,team=g['a']))
        out=dict(xh=None if Gt is None or Gm is None else (Gt+Gm)/2,yh=h,xa=None if Gt is None or Gm is None else (Gt-Gm)/2,ya=a)
    return out
THR={'1HT':1.5,'1QT':0.75,'1HS':1.0,'1QS':0.6,'5a':1.5,'5b':1.5}
SERIES={'1HT':('KXNBA1HTOTAL','total'),'1QT':('KXNBA1QTOTAL','total'),'1HS':('KXNBA1HSPREAD','margin'),'1QS':('KXNBA1QSPREAD','margin'),'5a':('KXNBATOTAL','total'),'5b':('KXNBATEAMTOTAL','total')}
order=sorted(G,key=lambda e:G[e]['D'])
tests_B={}
def pick_bet(series,kind,ev,when,g,d,team=None):
    l=ladder(series,ev,when,kind,g,team=team)
    n=nearest(l)
    if n is None: return None
    x,y,t,s=n
    bet_high=d<0   # period too low -> bet high
    buy_yes=bet_high if s==+1 else (not bet_high)
    return bet(t,buy_yes,when,g)
stale={}
for off,lab in((3600,'T-60'),(10800,'T-180'),(1800,'T-30')):
    for fam in THR:
        feats={ev:features(ev,G[ev]['T']-off,fam) for ev in order}
        rows=[];skipped=0;deltas=[];gaps=[]
        for ev in order:
            g=G[ev];D=g['D'];f=feats[ev]
            if fam=='5b':
                pairs=[]
                for sfx in('h','a'):
                    tr=[(feats[e2]['x'+sfx],feats[e2]['y'+sfx]) for e2 in order if (D-G[e2]['D']).days>=2 and feats[e2].get('x'+sfx) is not None and feats[e2].get('y'+sfx) is not None]
                    pairs+=tr
                if len(pairs)<40: continue
                fit=ols([p[0] for p in pairs],[p[1] for p in pairs])
                if not fit: continue
                cs=[]
                for sfx,tm in(('h',g['h']),('a',g['a'])):
                    if f.get('x'+sfx) is None or f.get('y'+sfx) is None: continue
                    cs.append((f['y'+sfx]-(fit[0]+fit[1]*f['x'+sfx]),tm))
                if not cs: skipped+=1;continue
                d,tm=max(cs,key=lambda c:abs(c[0]))
                gaps.append(abs(d))
                if abs(d)<THR[fam]: continue
                b=pick_bet('KXNBATEAMTOTAL','total',ev,G[ev]['T']-off,g,d,team=tm)
            else:
                tr=[(feats[e2]['x'],feats[e2]['y']) for e2 in order if (D-G[e2]['D']).days>=2 and feats[e2].get('x') is not None and feats[e2].get('y') is not None]
                if len(tr)<40: continue
                if f.get('x') is None or f.get('y') is None: skipped+=1;continue
                fit=ols([p[0] for p in tr],[p[1] for p in tr])
                if not fit: continue
                d=f['y']-(fit[0]+fit[1]*f['x'])
                if fam in('1HT','1QT','1HS','1QS','5a'):
                    pass
                gaps.append(abs(d))
                if abs(d)<THR[fam]: continue
                ser,kind=SERIES[fam]
                b=pick_bet(ser,kind,ev,G[ev]['T']-off,g,d)
            if b: rows.append(b)
            else: skipped+=1
        gq=sorted(gaps);gs=(' |gap| q25/50/75/90=%s'%[round(gq[int(len(gq)*q)],2) for q in(.25,.5,.75,.9)]) if gq else ''
        record(f'B {fam} at {lab} thr{THR[fam]}',rows,pre=True,note=f'skipped={skipped} tested={len(gaps)}'+gs)
# B6
for off,lab in((3600,'T-60'),(10800,'T-180'),(1800,'T-30')):
    rows=[];gaps6=[]
    for ev in order:
        g=G[ev];when=g['T']-off
        l=ladder('KXNBASPREAD',ev,when,'margin',g);p=interp(l,at_x=0.5)
        th,ta=f"KXNBAGAME-{ev}-{g['h']}",f"KXNBAGAME-{ev}-{g['a']}"
        qh,qa=quote(th,when),quote(ta,when)
        if p is None or not mid_ok(qh) or not mid_ok(qa): continue
        mh=(qh[0]+qh[1])/2;ma=(qa[0]+qa[1])/2;mh=mh/(mh+ma)
        d=p-mh
        gaps6.append(abs(d))
        if abs(d)<0.03: continue
        b=bet(th if d>0 else ta,True,when,g)
        if b: rows.append(b)
    gq=sorted(gaps6);lines.append(f'B6 {lab} n_games={len(gq)} |gap| q50/90/max={[round(gq[int(len(gq)*q)],3) for q in(.5,.9)]+[round(gq[-1],3)] if gq else None}')
    record(f'B B6 winner vs spread-ladder at {lab} thr0.03',rows)
# ---------- C staleness slopes
def slope_boot(pairs,B=5000):
    def sl(p): 
        sxx=sum(d*d for d,_ in p);return sum(d*e for d,e in p)/sxx if sxx>0 else 0
    n=len(pairs)
    if n<5: return None
    m=sl(pairs);ms=sorted(sl([pairs[rnd.randrange(n)] for _ in range(n)]) for _ in range(B))
    return m,ms[int(.025*B)],ms[int(.975*B)],sum(1 for x in ms if x>=0)/B
for fam in('1HT','1QT','1HS','1QS','5a'):
    ser,kind=SERIES[fam]
    f60={ev:features(ev,G[ev]['T']-3600,fam) for ev in order}
    allp=[];thrp=[]
    for ev in order:
        g=G[ev];D=g['D'];f=f60[ev]
        tr=[(f60[e2]['x'],f60[e2]['y']) for e2 in order if (D-G[e2]['D']).days>=2 and f60[e2].get('x') is not None and f60[e2].get('y') is not None]
        if len(tr)<40 or f.get('x') is None or f.get('y') is None: continue
        fit=ols([p[0] for p in tr],[p[1] for p in tr]);d=f['y']-(fit[0]+fit[1]*f['x'])
        late=features(ev,g['T']-300,fam)
        if late.get('y') is None or late.get('x') is None: continue
        # move of the bet-market median, net of the anchor's own move (so we measure catch-up to the anchor)
        dlate=late['y']-(fit[0]+fit[1]*late['x'])
        e=dlate-d   # change in the gap
        allp.append((d,e))
        if abs(d)>=THR[fam]: thrp.append((d,e))
    for nm,p,pre in((f'C {fam} gap-closure slope, |gap|>=thr'+SUF,thrp,not PROBIT),(f'C {fam} gap-closure slope, all games'+SUF,allp,False)):
        r=slope_boot(p)
        if r is None: lines.append(f'{nm}: n={len(p)} too few');continue
        lines.append(f'{nm}: n={len(p)} slope={r[0]:.3f} [{r[1]:.3f},{r[2]:.3f}] p(slope<0)={r[3]:.3f}')
        results.append(dict(test=nm,n_games=len(p),net_clv_pts=None,slope=round(r[0],4),ci_lo=round(r[1],4),ci_hi=round(r[2],4),p_value=round(r[3],4),preregistered=pre))
# C descriptive: trading activity
for ser,lab in(('KXNBAGAME','winner'),('KXNBASPREAD','spread'),('KXNBATOTAL','total'),('KXNBATEAMTOTAL','team total'),('KXNBA1HSPREAD','1H spread'),('KXNBA1HTOTAL','1H total'),('KXNBA1QSPREAD','1Q spread'),('KXNBA1QTOTAL','1Q total')):
    ages=[];share=[]
    for ev in order:
        g=G[ev];kind='margin' if 'SPREAD' in ser else 'total'
        l=ladder(ser,ev,g['T']-3600,'margin' if 'SPREAD' in ser else 'total',g) if ser!='KXNBAGAME' else []
        n=nearest(l) if l else None
        t=n[2] if n else (f"KXNBAGAME-{ev}-{g['h']}" if ser=='KXNBAGAME' else None)
        if t is None or t not in cand: continue
        a=lastvol_minutes(t,g['T']-3600);
        if a is not None: ages.append(a)
        T_,v=cand[t];w=[c for c in v if g['T']-3600<c[0]<=g['T']]
        share.append(sum(1 for c in w if (c[3] or 0)>0)/60)
    ages.sort()
    lines.append(f'activity {lab}: median min since last trade at T-60 = {ages[len(ages)//2]:.1f}, mean share of last-60 minutes with a trade = {sum(share)/len(share):.2f}, n={len(share)}')
open(OUT+'/results_raw.txt','w').write('\n'.join(lines))
json.dump(results,open(OUT+'/results.json','w'),indent=1)
print('\n'.join(lines))
