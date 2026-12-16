"""Paired backtest of promo-entry construction rules on GOING's graded NBA legs (Kalshi Overs, Nov 17 - Dec 15 2026).
Fair chance: Kalshi ask, corrected by the measured calibration of Kalshi asks in its price band (bands.py).
Ticket price: 'fanatics' = modeled from the margin Fanatics charged by fair-chance band on the 2026-12-16 board
(margin.py), or 'draftkings' = the real DraftKings price on the same line. Outcomes are real. Cross-game tickets,
one leg per player, 3+ legs, combined price +2000 or longer."""
import json,math,collections,random,sys
L=[json.loads(l) for l in open('legs.jsonl')]
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
def amer(p): return -100*p/(1-p) if p>=.5 else 100*(1-p)/p
KCAL=[(-1e9,-1000,.986),(-1000,-500,1.005),(-500,-300,1.0),(-300,-150,.998),(-150,150,1.003),(150,400,.971),(400,1000,.936),(1000,1e9,.82)]
def kfair(price):
    a=int(str(price).replace('+','')); p=imp(price)
    for lo,hi,c in KCAL:
        if lo<=a<hi: return min(.995,p*c)
    return p*.82
# Fanatics price model: implied/fair as a function of fair chance, from the 12-16 snapshot (Fanatics vs tight Kalshi mid)
M=json.load(open('snap1/snap-fanatics-matched.json'))
FB=[0,.05,.1,.2,.3,.4,.5,.6,.7,.8,.9,.95,1]
fan=[]
for lo,hi in zip(FB,FB[1:]):
    c=[m for m in M if lo<=m['fair']<hi]
    fan.append((lo,hi,math.exp(sum(math.log(m['implied']/m['fair']) for m in c)/len(c)) if len(c)>=10 else None,len(c)))
print('Fanatics implied/fair by fair chance:',[(lo,hi,round(r,3) if r else None,n) for lo,hi,r,n in fan])
def fan_implied(f):
    for lo,hi,r,n in fan:
        if lo<=f<hi and r: return min(.999,f*r)
    return f*[r for *_,r,n in fan if r][-1]          # above 95%: the 90-95% band's margin
def legs_for(night,book):
    out=[]; dk={}
    if book=='draftkings':
        for r in night:
            if r['provider']=='DraftKings' and r['side']=='Over': dk[(r['game'],r['player'],r['stat'],r['line'])]=r
    seen=set()
    for r in night:
        if r['provider']!='Kalshi' or r['side']!='Over': continue
        key=(r['game'],r['player'],r['stat'],r['line'])
        if key in seen: continue
        seen.add(key); f=kfair(r['price'])
        if book=='fanatics': q=fan_implied(f)
        else:
            d=dk.get(key)
            if not d: continue
            q=imp(d['price'])
        if q>=.99 or f<=0: continue
        out.append({'game':r['game'],'player':r['player'],'f':f,'q':q,'d':1/q,'amer':amer(q),'won':r['result']=='won','name':r['name'],'stat':r['stat'],'line':r['line']})
    return out
T=math.log(21)
import numpy as np
DELTA=0.005; BMAX=int(math.ceil(T/DELTA)); KMAX=9
def solve(cands,ok=lambda c:True,special=lambda c:False,kmin=3,kmax=8,fmin=0,fmax=2):
    """Exact best ticket: one leg per game (so distinct players), price rounded down to a 0.005 log grid (never
    overstated), at least kmin and at most kmax legs, between fmin and fmax 'special' legs. Minimizes sum -log(fair)."""
    games=collections.defaultdict(list)
    for c in cands:
        if ok(c): games[c['game']].append(c)
    INF=1e18
    best=np.full((KMAX+1,3,BMAX+1),INF); best[0,0,0]=0
    trail=[]
    for g,legs in games.items():
        new=best.copy(); choice=np.full(best.shape,-1,dtype=np.int32); src=np.zeros(best.shape+(3,),dtype=np.int32)
        for li,c in enumerate(legs):
            sft=int(math.floor(math.log(c['d'])/DELTA)); loss=-math.log(c['f']); fl=1 if special(c) else 0
            if sft<=0: continue
            for k in range(KMAX):
                for f in range(3-fl):
                    row=best[k,f]
                    cand=np.full(BMAX+1,INF); b_src=np.arange(BMAX+1)
                    if sft<BMAX:
                        cand[sft:BMAX]=row[0:BMAX-sft]+loss
                    tail=row[max(0,BMAX-sft):BMAX+1]; j=int(np.argmin(tail)); cand[BMAX]=tail[j]+loss
                    srcb=np.full(BMAX+1,-1); 
                    if sft<BMAX: srcb[sft:BMAX]=np.arange(0,BMAX-sft)
                    srcb[BMAX]=max(0,BMAX-sft)+j
                    tgt=new[k+1,f+fl]; better=cand<tgt-1e-15
                    if better.any():
                        tgt[better]=cand[better]; choice[k+1,f+fl][better]=li
                        src[k+1,f+fl][better]=np.stack([np.full(better.sum(),k),np.full(better.sum(),f),srcb[better]],axis=1)
        trail.append((legs,choice,src)); best=new
    opts=[(best[k,f,BMAX],k,f) for k in range(kmin,min(kmax,KMAX)+1) for f in range(fmin,fmax+1) if best[k,f,BMAX]<INF/2]
    if not opts: return None
    _,k,f=min(opts); b=BMAX; out=[]
    for legs,choice,src in reversed(trail):
        li=choice[k,f,b]
        if li>=0:
            out.append(legs[li]); k,f,b=(int(x) for x in src[k,f,b])
    return out[::-1]
B=lambda c: c['amer']<=-300
RULES={
 'Best by true chance (any prices)':lambda C:solve(C),
 'Exactly 3 legs':lambda C:solve(C,kmax=3),
 'Exactly 4 legs':lambda C:solve(C,kmin=4,kmax=4),
 'Every leg -400 to +400 (page today)':lambda C:solve(C,ok=lambda c:-400<=c['amer']<=400),
 'Builder-heavy (all but one leg -300 or shorter)':lambda C:solve(C,special=lambda c:not B(c),fmax=1,kmax=9),
 'One longshot (+400 to +1500), rest -400 to +400':lambda C:solve(C,ok=lambda c:-400<=c['amer']<=1500,special=lambda c:c['amer']>400,fmin=1,fmax=1),
 '5 or more legs':lambda C:solve(C,kmin=5,kmax=9),
}
book=sys.argv[1] if len(sys.argv)>1 else 'fanatics'
nights=collections.defaultdict(list)
for r in L: nights[r['date']].append(r)
res=collections.defaultdict(dict)
for d in sorted(nights):
    cands=legs_for(nights[d],book)
    if len({c['game'] for c in cands})<3: continue
    for name,rule in RULES.items():
        t=rule([dict(c) for c in cands])
        if not t: continue
        ch=math.prod(c['f'] for c in t); price=math.prod(c['d'] for c in t)
        res[name][d]={'chance':ch,'price':price,'legs':len(t),'won':all(c['won'] for c in t),
                      'detail':[(c['name'],c['stat'],c['line'],round(c['amer']),round(c['f'],3),c['won']) for c in t]}
base='Best by true chance (any prices)'
rnd=random.Random(3)
print(f'\nBook: {book}. Nights with a ticket under every rule are compared pairwise.')
common=set.intersection(*[set(v) for v in res.values()]) if res else set()
print('paired nights:',len(common))
summary={}
for name in RULES:
    r=res[name]; ds=sorted(common)
    if not ds: continue
    ch=[r[d]['chance'] for d in ds]; b=[res[base][d]['chance'] for d in ds]
    rel=[]
    for _ in range(1000):
        s=[rnd.randrange(len(ds)) for _ in ds]; rel.append(sum(ch[i] for i in s)/sum(b[i] for i in s))
    rel.sort()
    wins=sum(r[d]['won'] for d in ds); exp=sum(ch)
    summary[name]={'nights':len(ds),'mean_chance':sum(ch)/len(ds),'vs_best':sum(ch)/sum(b),'ci':[rel[25],rel[974]],
                   'mean_legs':sum(r[d]['legs'] for d in ds)/len(ds),'mean_price':sum(r[d]['price'] for d in ds)/len(ds),'wins':wins,'expected_wins':exp}
    print(f"{name:50s} chance {100*sum(ch)/len(ds):.2f}%  vs best {sum(ch)/sum(b):.3f} [{rel[25]:.3f},{rel[974]:.3f}]  legs {summary[name]['mean_legs']:.1f}  price {summary[name]['mean_price']:.1f}  won {wins} of {len(ds)} (expected {exp:.2f})")
json.dump({'book':book,'summary':summary,'tickets':res},open(f'backtest-{book}.json','w'),indent=1,default=str)
