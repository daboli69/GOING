# Usage: python3 -I analysis.py RAW OUT_DIR   (RAW has markets/schedule/outcomes/box/candles; picks via tracker dumps in RAW)
import json,sys,math,random,collections,datetime,re,unicodedata
sys.path.insert(0,'/home/user/GOING/research/edge/scripts')
import common
from common import fee
RAW,OUT=sys.argv[1],sys.argv[2]
mk=json.load(open(RAW+'markets.json')); e2g=json.load(open(RAW+'ev2g.json'))
schl=json.load(open(RAW+'schedule.json')); sch={g['id']:g for g in schl}
oc=json.load(open(RAW+'outcomes.json')); box=json.load(open(RAW+'box.json'))
cg=json.load(open(RAW+'c-game.json')); cens=json.load(open(RAW+'c-ens.json')); ct=json.load(open(RAW+'c-total.json')); cf=json.load(open(RAW+'c-fg.json'))
AL={'SJS':'SJ','NJD':'NJ','TBL':'TB','LAK':'LA'}; al=lambda x:AL.get(x,x)
ts=lambda iso:datetime.datetime.fromisoformat(iso.replace('Z','+00:00')).timestamp()
DEV_END=ts('2026-11-15T00:00:00Z'); TEST_START=ts('2026-11-16T00:00:00Z')
RESULTS=[]
def boot(vals,runs=2000,seed=7):
    """vals: list of (game_id, value). cluster bootstrap; returns n_games,n,mean,lo,hi,p(mean<=0)"""
    by=collections.defaultdict(list)
    for g,v in vals: by[g].append(v)
    G=list(by.values()); n=sum(len(x) for x in G)
    if not G: return dict(n_games=0,n=0,mean=None,lo=None,hi=None,p=None)
    mean=sum(sum(x) for x in G)/n; rnd=random.Random(seed); d=[]
    S=[sum(x) for x in G]; C=[len(x) for x in G]
    for _ in range(runs):
        s=c=0
        for _ in G:
            j=rnd.randrange(len(G)); s+=S[j]; c+=C[j]
        d.append(s/c)
    d.sort()
    return dict(n_games=len(G),n=n,mean=mean,lo=d[int(runs*.025)],hi=d[int(runs*.975)-1],p=sum(1 for x in d if x<=0)/runs)
def rec(test,vals,pre=True,scale=100,note=''):
    r=boot([(g,v*scale) for g,v in vals]); r['test']=test; r['pre']=pre; r['note']=note
    RESULTS.append(r)
    print(f"{test}: games={r['n_games']} n={r['n']} mean={r['mean'] if r['mean'] is None else round(r['mean'],3)} CI=({r['lo'] if r['lo'] is None else round(r['lo'],3)},{r['hi'] if r['hi'] is None else round(r['hi'],3)}) p={r['p']} {note}")
    return r
def devig(b,a): return a/(a+(1-b))
def quote_at(c,t): return common.quote_at(c,t)
def first_q(c,t):
    for x in c:
        if x[0]>=t and x[1] is not None and x[2] is not None and 0<x[1]<x[2]<1: return x
    return None
# ---------- games
games={}
for m in mk:
    if m['series']!='KXNHLGAME' or m['status']!='finalized': continue
    g=sch[e2g[m['event_ticker']]]; side=m['ticker'].rsplit('-',1)[1]
    gm=games.setdefault(g['id'],{'id':g['id'],'start':ts(g['start']),'a':g['a'],'h':g['h'],'mk':{}})
    t='h' if side==al(g['h']) else 'a' if side==al(g['a']) else None
    if t: gm['mk'][t]=m['ticker']
games={k:v for k,v in games.items() if set(v['mk'])=={'a','h'} and all(oc.get(v['mk'][t]) in('yes','no') for t in 'ah')}
for g in games.values(): g['win']=1 if oc[g['mk']['h']]=='yes' else 0  # home win
print('games with moneyline result',len(games))
def ml(g,team,t):
    """entry quote for team's market at time t -> (bid,ask) or None; close prob"""
    c=cg.get(g['mk'][team],[]); e=quote_at(c,t); cl=quote_at(c,g['start']-60)
    return e,cl
def netclv(g,team,t):
    e,cl=ml(g,team,t)
    if not e or not cl: return None
    b,a,_=e; cb,ca,_=cl
    return devig(cb,ca)-(a+fee(a))
def is_test(g): return g['start']>=TEST_START
def is_dev(g): return g['start']<DEV_END
# ---------- D1 baseline
for T,lab in [(3600,'T-60m'),(6*3600,'T-6h')]:
    fav=[];dog=[];allv=[]
    for g in games.values():
        mids={}
        for t in 'ah':
            e,_=ml(g,t,g['start']-T)
            if e: mids[t]=(e[0]+e[1])/2
        if len(mids)<2: continue
        f=max(mids,key=mids.get); d='a' if f=='h' else 'h'
        v=netclv(g,f,g['start']-T); w=netclv(g,d,g['start']-T)
        if v is not None: fav.append((g['id'],v))
        if w is not None: dog.append((g['id'],w))
    rec(f'D1 moneyline favorite @{lab}',fav); rec(f'D1 moneyline underdog @{lab}',dog)
# ---------- A: ensemble
ens=json.load(open(RAW+'nhl-ensemble.json'))['games']
A1=[];A2=[];ll={'ens':[], 'kal':[], 'book':[]}
for gid,e in ens.items():
    g=games.get(int(gid))
    if not g: continue
    p=e['ensemble']; team='h' if p>.5 else 'a'
    t=min(ts(e['first']['at']),g['start']-60)
    for tt in 'ah': cg[g['mk'][tt]]=cens.get(g['mk'][tt],cg[g['mk'][tt]])
    v=netclv(g,team,t)
    if v is not None: A1.append((g['id'],v))
    en,_=ml(g,'h',t)
    if en:
        mid=(en[0]+en[1])/2
        side_p=p if team=='h' else 1-p; side_m=mid if team=='h' else 1-mid
        if side_p-side_m>=.03 and v is not None: A2.append((g['id'],v))
    _,cl=ml(g,'h',g['start']-60)
    if cl:
        pk=devig(cl[0],cl[1]); y=g['win']
        L=lambda pp:-math.log(max(1e-6,pp if y else 1-pp))
        ll['ens'].append(L(p)); ll['kal'].append(L(pk)); ll['book'].append(L(e['first']['market']))
rec('A1 ensemble favored side net CLV (first capture)',A1)
rec('A2 ensemble side with edge>=3pts net CLV',A2)
for k in ll: print('A3 logloss',k,len(ll[k]),sum(ll[k])/max(1,len(ll[k])))
A3={k:(len(v),sum(v)/max(1,len(v))) for k,v in ll.items()}
# ---------- backups / B2B
date_et=lambda g:(datetime.datetime.fromtimestamp(ts(g['start']),datetime.timezone.utc)-datetime.timedelta(hours=5)).date()
teamdates=collections.defaultdict(set)
for g in schl:
    d=date_et({'start':g['start']})
    teamdates[g['a']].add(d); teamdates[g['h']].add(d)
def b2b(team,g):
    d=date_et({'start':datetime.datetime.fromtimestamp(g['start'],datetime.timezone.utc).isoformat()})
    return (d-datetime.timedelta(days=1)) in teamdates[team]
starts=collections.defaultdict(collections.Counter); tgames=collections.Counter()
backup={}  # gid -> {'a':bool|None,'h':..}
for g in sorted(schl,key=lambda x:x['start']):
    b=box.get(str(g['id']))
    if not b: continue
    cur={}
    for side,t,team in (('awayTeam','a',g['a']),('homeTeam','h',g['h'])):
        gl=[x for x in b[side] if x.get('starter')]
        if not gl: gl=sorted(b[side],key=lambda x:x.get('toi') or '')[:0]
        if not gl: cur[t]=None; continue
        sid=gl[0]['id']; prior=starts[team]
        if tgames[team]<5 or not prior: cur[t]=None
        else: cur[t]=(prior[sid]<max(prior.values()))
        starts[team][sid]+=1; tgames[team]+=1
    backup[g['id']]=cur
print('games with backup labels',sum(1 for v in backup.values() if v.get('a') is not None and v.get('h') is not None))
# B4
cnt=collections.Counter()
for g in games.values():
    for t in 'ah':
        team=g[t] ; bk=backup.get(g['id'],{}).get(t)
        if bk is None: continue
        cnt[('b2b' if b2b(g[t],g) else 'rest',bk)]+=1
print('B4 backup freq',dict(cnt))
B4={f"{k[0]}_{'backup' if k[1] else 'starter'}":v for k,v in cnt.items()}
# ---------- B1 moneyline event study
def prob_at(c,t,first=False):
    r=first_q(c,t) if first else quote_at(c,t)
    return devig(r[1],r[2]) if first and r else (devig(r[0],r[1]) if r and not first else None)
mv=[];prog={3:[],1:[]};tot=[]
for g in games.values():
    bk=backup.get(g['id'])
    if not bk or bk.get('a') is None or bk.get('h') is None or bk['a']==bk['h']: continue
    bt='a' if bk['a'] else 'h'
    c=cg[g['mk'][bt]]; p0=prob_at(c,g['start']-8*3600,True); cl=quote_at(c,g['start']-60)
    if p0 is None or not cl: continue
    p1=devig(cl[0],cl[1]); mv.append((g['id'],p1-p0))
    for h in (3,1):
        r=quote_at(c,g['start']-h*3600)
        if r: prog[h].append((p1-p0,devig(r[0],r[1])-p0))
rec('B1 backup team win prob move T-8h to close (pts)',mv,note='expect negative')
share={}
for h in (3,1):
    num=sum(x[1] for x in prog[h]);den=sum(x[0] for x in prog[h]); share[h]=num/den if den else None
print('B1 share of move done by T-3h/T-1h',share)
# B1 totals
def nearest50(g,t,first=False):
    best=None
    for m in tickers_tot.get(g['id'],[]):
        c=ct.get(m,[]); r=first_q(c,t) if first else quote_at(c,t)
        if not r: continue
        mid=(r[1]+r[2])/2 if first else (r[0]+r[1])/2
        if best is None or abs(mid-.5)<best[0]: best=(abs(mid-.5),m,r)
    return best
tickers_tot=collections.defaultdict(list)
for m in mk:
    if m['series']=='KXNHLTOTAL' and m['status']=='finalized' and oc.get(m['ticker']): tickers_tot[e2g[m['event_ticker']]].append(m['ticker'])
tb=[];tn=[]
for g in games.values():
    bk=backup.get(g['id'])
    if not bk or bk.get('a') is None or bk.get('h') is None: continue
    n=nearest50(g,g['start']-8*3600,True)
    if not n: continue
    c=ct[n[1]]; cl=quote_at(c,g['start']-60)
    if not cl: continue
    mvv=devig(cl[0],cl[1])-devig(n[2][1],n[2][2])
    (tb if (bk['a'] or bk['h']) else tn).append((g['id'],mvv))
rb=rec('B1 Over move T-8h to close, >=1 backup start',tb); rn=rec('B1 Over move T-8h to close, no backup',tn)
# difference
def bdiff(x,y,runs=2000):
    rnd=random.Random(3);gx=collections.defaultdict(list);gy=collections.defaultdict(list)
    for g,v in x: gx[g].append(v)
    for g,v in y: gy[g].append(v)
    X=list(gx.values());Y=list(gy.values());d=[]
    for _ in range(runs):
        a=[rnd.choice(X)[0] for _ in X];b=[rnd.choice(Y)[0] for _ in Y]
        d.append(sum(a)/len(a)-sum(b)/len(b))
    d.sort();m=sum(v for _,v in x)/len(x)-sum(v for _,v in y)/len(y)
    return m,d[int(runs*.025)],d[int(runs*.975)-1],2*min(sum(1 for z in d if z<=0),sum(1 for z in d if z>=0))/runs
dm=bdiff(tb,tn); print('B1 total move diff (backup minus none, pts)',[round(100*z,3) for z in dm[:3]],dm[3])
RESULTS.append(dict(test='B1 Over move difference backup-vs-none (pts)',n_games=len(tb)+len(tn),n=len(tb)+len(tn),mean=100*dm[0],lo=100*dm[1],hi=100*dm[2],p=dm[3],pre=True,note='two-sided p'))
# ---------- B2/B3
oneside=[]
for g in games.values():
    ba,bh=b2b(g['a'],g),b2b(g['h'],g)
    if ba!=bh: oneside.append((g,'h' if ba else 'a','a' if ba else 'h'))  # (game, rested team side, tired side)
print('one-sided b2b games',len(oneside),'dev',sum(is_dev(x[0]) for x in oneside),'test',sum(is_test(x[0]) for x in oneside))
ENT={'T-6h':6*3600,'T-3h':3*3600,'T-1h':3600}
def b2_val(g,rested,T): return netclv(g,rested,g['start']-T)
def b3_val(g,T):
    n=nearest50(g,g['start']-T)
    if not n: return None
    c=ct[n[1]]; cl=quote_at(c,g['start']-60)
    if not cl: return None
    b,a,_=n[2]; return devig(cl[0],cl[1])-(a+fee(a))
chosen={}
for name,fn in (('B2',lambda g,r,T:b2_val(g,r,T)),('B3',lambda g,r,T:b3_val(g,T))):
    best=None
    for lab,T in ENT.items():
        v=[fn(g,r,T) for g,r,_ in oneside if is_dev(g)]; v=[x for x in v if x is not None]
        mean=sum(v)/len(v) if v else -9
        print(name,'dev',lab,len(v),round(100*mean,3))
        if best is None or mean>=best[0]: best=(mean,lab,T)
    chosen[name]=best[1]; T=best[2]
    for part,flt in (('dev',is_dev),('test',is_test)):
        vals=[(g['id'],fn(g,r,T)) for g,r,_ in oneside if flt(g)]
        vals=[(a,b) for a,b in vals if b is not None]
        rec(f'{name} b2b-opponent rule {part} entry {chosen[name]}',vals)
# ROI B2 test
roi=[]
for g,r,_ in oneside:
    if not is_test(g): continue
    e,_c=ml(g,r,g['start']-ENT[chosen['B2']])
    if not e: continue
    a=e[1]; y=1 if (g['win'] if r=='h' else 1-g['win']) else 0
    roi.append((g['id'],(y-(a+fee(a)))/(a+fee(a))))
rec('B2 test ROI per contract (percent of cost)',roi,note='second check')
# ---------- C: first goal
fgm=collections.defaultdict(list)
for m in mk:
    if m['series']=='KXNHLFIRSTGOAL' and m['status']=='finalized' and m['ticker'] in oc:
        fgm[e2g[m['event_ticker']]].append(m)
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    return re.sub(r'[^a-z ]','',s).strip()
over=[]; nowin=0; cover=[]
fgdata={}
for gid,ms in fgm.items():
    g=sch[gid]; st=ts(g['start']); rows=[]
    for m in ms:
        c=cf.get(m['ticker'],[]); e=quote_at(c,st-3600); cl=quote_at(c,st-60)
        name=norm(m['yes_sub_title']); rows.append(dict(name=name,tk=m['ticker'],e=e,cl=cl,y=oc[m['ticker']]=='yes'))
    fgdata[gid]=dict(start=st,rows=rows)
    ea=[r['e'][1] for r in rows if r['e']]; em=[(r['e'][0]+r['e'][1])/2 for r in rows if r['e']]
    ca=[r['cl'][1] for r in rows if r['cl']]; cm=[(r['cl'][0]+r['cl'][1])/2 for r in rows if r['cl']]
    won=any(r['y'] for r in rows)
    over.append(dict(gid=gid,n=len(rows),nq=len(ea),sum_ask60=sum(ea),sum_mid60=sum(em),sum_ask_c=sum(ca),sum_mid_c=sum(cm),won=won))
ok=[o for o in over if o['nq']>=10]
def mean(k,L): return sum(o[k] for o in L)/len(L)
C1=dict(games=len(over),games_ge10_quoted=len(ok),mean_players=mean('n',ok),mean_quoted=mean('nq',ok),
    sum_ask60=mean('sum_ask60',ok),sum_mid60=mean('sum_mid60',ok),sum_ask_close=mean('sum_ask_c',ok),sum_mid_close=mean('sum_mid_c',ok),
    winner_listed=sum(o['won'] for o in over)/len(over))
print('C1',C1)
# C2 picks
picks=[]
for f in ('picks-2026-11.json','picks-2026-12.json'): picks+=json.load(open(RAW+f))
pm={}
for p in picks:
    if p['sport']=='nhl' and p['market']=='Anytime Goals' and p['provider']=='Kalshi' and p.get('proj') is not None:
        pm[(int(p['game']),norm(p['player']))]=(p['proj'],p['date'])
matched=0;tot_rows=0
def lg(p): p=min(.999,max(.001,p)); return math.log(p/(1-p))
def sig(x): return 1/(1+math.exp(-x))
def build(gid):
    d=fgdata.get(gid)
    if not d: return None
    common_rows=[r for r in d['rows'] if r['e'] and (gid,r['name']) in pm]
    if len(common_rows)<5: return None
    mids=[(r['e'][0]+r['e'][1])/2 for r in common_rows]; pr=[pm[(gid,r['name'])][0] for r in common_rows]
    return common_rows,mids,pr,pm[(gid,common_rows[0]['name'])][1]
for gid,d in fgdata.items():
    for r in d['rows']:
        tot_rows+=1; matched+=((gid,r['name']) in pm)
print('first-goal rows matched to picks',matched,'of',tot_rows,'(games with picks only counted)')
def blend(mids,pr,b):
    ms=sum(mids); sp=sum(pr); out=[]
    for m,p in zip(mids,pr):
        x=lg(m/ms)+b*(lg(p/sp)-lg(m/ms)); out.append(sig(x))
    s=sum(out); return [o/s for o in out]
cgm=[]
for gid in fgdata:
    r=build(gid)
    if not r: continue
    rows,mids,pr,pdate=r
    if not any(x['y'] for x in rows): continue
    cgm.append((gid,rows,mids,pr,pdate))
print('C2 games with winner in common set',len(cgm))
devg=[x for x in cgm if x[4]<='2026-11-26']; testg=[x for x in cgm if x[4]>='2026-11-28']
def totll(L,b,sub=False):
    s=0
    for gid,rows,mids,pr,_ in L:
        q=blend(mids,pr,b); i=[x['y'] for x in rows].index(True); s-=math.log(max(q[i],1e-9))
    return s
grid=[i/20 for i in range(-10,41)]
bhat=min(grid,key=lambda b:totll(devg,b)); print('C2 dev b',bhat,'dev games',len(devg),'test games',len(testg))
dl=[]
for gid,rows,mids,pr,_ in testg:
    i=[x['y'] for x in rows].index(True)
    q1=blend(mids,pr,bhat)[i]; q0=blend(mids,pr,0)[i]
    dl.append((gid,-math.log(max(q1,1e-9))+math.log(max(q0,1e-9))))
C2=rec('C2 first goal conditional log loss, blend minus market (x100 nats; negative=model helps)',dl,note=f'b={bhat}; dev games {len(devg)}',scale=100)
# also b=1 and corr check descriptively
for b in (0.5,1.0):
    v=[(gid,-math.log(max(blend(mids,pr,b)[[x['y'] for x in rows].index(True)],1e-9))+math.log(max(blend(mids,pr,0)[[x['y'] for x in rows].index(True)],1e-9))) for gid,rows,mids,pr,_ in testg]
    rec(f'C2-extra (non-prereg) fixed b={b} log loss diff',v,pre=False,scale=100)
# C3
bets=[];roi3=[];allb=[]
for gid,rows,mids,pr,_ in testg:
    q=blend(mids,pr,bhat); mass=sum(mids)
    for r,qi in zip(rows,q):
        pass
    # rows in cgm already common & quoted; build lookup
    for r,qi in zip(rows,q):
        a=r['e'][1]; f=fee(a); adj=qi*mass
        if r['cl'] is None: continue
        cl=devig(r['cl'][0],r['cl'][1]); clv=cl-(a+f)
        allb.append((gid,clv))
        if adj>=a+f+.02:
            bets.append((gid,clv)); roi3.append((gid,((1 if r['y'] else 0)-(a+f))/(a+f)))
rec('C3 first-goal model-bet net CLV (test)',bets,note=f'n_bets={len(bets)}')
rec('C3 first-goal model-bet ROI per contract %',roi3,note='second check')
rec('C3 baseline: buy every common player net CLV (test)',allb,pre=False)
# C-extra: all first goal markets net CLV at T-60 to close
ex=[]
for gid,d in fgdata.items():
    for r in d['rows']:
        if r['e'] and r['cl']:
            a=r['e'][1]; ex.append((gid,devig(r['cl'][0],r['cl'][1])-(a+fee(a))))
rec('C-extra buy every first-goal player T-60m net CLV',ex,pre=False)

# ---------- non-preregistered oracle bounds (ex-post backup labels; NOT tradable)
orc=[];orc2=[]
for g in games.values():
    bk=backup.get(g['id'])
    if not bk or bk.get('a') is None or bk.get('h') is None: continue
    if bk['a']!=bk['h']:
        opp='h' if bk['a'] else 'a'
        v=netclv(g,opp,g['start']-8*3600)
        if v is not None: orc.append((g['id'],v))
    if bk['a'] or bk['h']:
        n=nearest50(g,g['start']-8*3600,True)
        if n:
            c=ct[n[1]]; cl=quote_at(c,g['start']-60)
            if cl:
                a=n[2][2]; orc2.append((g['id'],devig(cl[0],cl[1])-(a+fee(a))))
rec('ORACLE (non-prereg) buy opponent of backup team ML at T-8h',orc,pre=False,note='uses ex-post goalie label')
rec('ORACLE (non-prereg) buy Over near-50 line at T-8h when >=1 backup starts',orc2,pre=False,note='uses ex-post goalie label')
# C3 variant with pure model share (b=1), test half
b1=[];b1roi=[]
for gid,rows,mids,pr,_ in testg:
    q=blend(mids,pr,1.0); mass=sum(mids)
    for r,qi in zip(rows,q):
        a=r['e'][1]; f=fee(a)
        if r['cl'] is None: continue
        if qi*mass>=a+f+.02:
            b1.append((gid,devig(r['cl'][0],r['cl'][1])-(a+f))); b1roi.append((gid,((1 if r['y'] else 0)-(a+f))/(a+f)))
rec('C3-extra (non-prereg) pure model share b=1 bets net CLV',b1,pre=False)
rec('C3-extra (non-prereg) pure model share b=1 bets ROI %',b1roi,pre=False)
# model vs price calibration summary on common players (test): mean model share*mass vs mid, and hit rates
import statistics
ms=[];mm=[];hh=[]
for gid,rows,mids,pr,_ in testg:
    q=blend(mids,pr,1.0);mass=sum(mids)
    for r,qi,m in zip(rows,q,mids): ms.append(qi*mass);mm.append(m);hh.append(1 if r['y'] else 0)
print('C2 test common: mean model',statistics.mean(ms),'mean mid',statistics.mean(mm),'hit',statistics.mean(hh),'n',len(hh))
C2cal=dict(mean_model=statistics.mean(ms),mean_mid=statistics.mean(mm),hit=statistics.mean(hh),n=len(hh))
import itertools
def corr(x,y):
    mx,my=statistics.mean(x),statistics.mean(y);return sum((a-mx)*(b-my) for a,b in zip(x,y))/math.sqrt(sum((a-mx)**2 for a in x)*sum((b-my)**2 for b in y))
print('C2 corr model-vs-mid',corr(ms,mm))

C1['bid_sum_note']=''
json.dump(dict(C2cal=C2cal,results=RESULTS,C1=C1,A3=A3,B4=B4,share=share,chosen=chosen),open(OUT+'analysis_raw.json','w'),indent=1)
