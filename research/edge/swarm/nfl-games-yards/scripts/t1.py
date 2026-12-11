import json,sys,math
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/nfl-games-yards/scripts')
from lib import *
mk=json.load(open(S+'markets.json'));ev=json.load(open(S+'events.json'));C=json.load(open(S+'candles1m.json'))
nfl=json.load(open(S+'nfl.json'))['games']
# game markets per ESPN game id
gm={}
for m in mk['KXNFLGAME']:
    e=ev[m['event_ticker']]; team=n_(m['ticker'].rsplit('-',1)[1])
    gm.setdefault(e['game'],{})[team]=m
espn={}
for e in ev.values(): espn[(n_(e['a']),n_(e['h']),e['kick'][:10])]=e
rows=[]
dropped={'nogame':0,'noentry':0,'noclose':0,'noresult':0}
for g in nfl:
    f=g['forecast'] or {}
    if f.get('stage')!='final': continue
    a,h=n_(g['away_team']),n_(g['home_team']); k=g['kickoff_utc'][:10]
    e=espn.get((a,h,k)) or espn.get((a,h,str(__import__('datetime').date.fromisoformat(k)-__import__('datetime').timedelta(days=1))))
    if not e or e['game'] not in gm or len(gm[e['game']])<2: dropped['nogame']+=1; continue
    kick=ts(g['kickoff_utc']); t_ent=ts(f['archived_at'])
    ch=f['champion']['p_home']; ms=[m['p_home'] for m in f['models'] if m['key']!='champion']
    ens=sum(ms)/len(ms)
    for team,mkt in gm[e['game']].items():
        c=C.get(mkt['ticker'],[])
        q=quote_at(c,t_ent)
        cl=quote_at(c,kick-60)
        if not q: dropped['noentry']+=1;continue
        if not cl or kick-cl[2]>7200: dropped['noclose']+=1;continue
        ish=(team==h)
        rows.append(dict(game=e['game'],team=team,home=ish,kick=g['kickoff_utc'],bid=q[0],ask=q[1],cbid=cl[0],cask=cl[1],
            pdv_e=devig(q[0],q[1]),pdv_c=devig(cl[0],cl[1]),p_ch=ch if ish else 1-ch,p_en=ens if ish else 1-ens,
            res=mkt['result'],ticker=mkt['ticker']))
print(dropped,len(rows))
def sel(name):
    out=[]
    # side-level bets
    for r in rows:
        if name=='T1':
            if r['p_ch']>0.5: out.append(r)
        elif name=='T2':
            if r['p_ch']-r['pdv_e']>=0.03: out.append(r)
        elif name=='T3':
            if r['p_en']-r['pdv_e']>=0.03: out.append(r)
    return out
def clv(r): return 100*(r['pdv_c']-(r['ask']+fee(r['ask'])))
def roi(r):
    cost=r['ask']+fee(r['ask']); 
    if r['res'] not in('yes','no'): return None
    return ((1 if r['res']=='yes' else 0)-cost)/cost
def ll(p,y): p=min(max(p,1e-4),1-1e-4); return -(y*math.log(p)+(1-y)*math.log(1-p))
def summarize(name,rs,tag=''):
    o=boot([clv(r) for r in rs],[r['game'] for r in rs]) if rs else None
    rr=[(roi(r),r['game']) for r in rs if roi(r) is not None]
    mroi=float(np.mean([x for x,_ in rr])) if rr else None
    pk='p_ch' if name!='T3' else 'p_en'
    rr_=[r for r in rs if r['res'] in('yes','no')]
    d=[ll(r[pk],r['res']=='yes')-ll(r['pdv_c'],r['res']=='yes') for r in rr_]
    bl=boot(d,[r['game'] for r in rr_],seed=2) if d else None
    d_e=[ll(r['pdv_e'],r['res']=='yes')-ll(r['pdv_c'],r['res']=='yes') for r in rs if r['res'] in('yes','no')]
    gross=float(np.mean([100*(r['pdv_c']-r['ask']) for r in rs])) if rs else None
    spread=float(np.mean([100*(r['ask']-r['bid']) for r in rs])) if rs else None
    out=dict(test=name+tag,**(o or {}),mean_roi=mroi,logloss_diff_model_minus_market=float(np.mean(d)) if d else None,ll_ci=[bl['lo'],bl['hi']] if bl else None,ll_p_model_worse_or_equal=(1-bl['p']) if bl else None,gross_clv=gross,spread=spread)
    print(json.dumps(out)); return out
res=[]
for name in('T1','T2','T3'):
    rs=sel(name); res.append(summarize(name,rs))
    early=[r for r in rs if r['kick']<'2026-11-29']; late=[r for r in rs if r['kick']>='2026-11-30']
    if early: res.append(summarize(name,early,'_first_half'))
    if late: res.append(summarize(name,late,'_second_half'))
# market-vs-close drift diagnostic on all quotes: entry devig vs close devig
d=[100*(r['pdv_c']-r['pdv_e']) for r in rows]
print('mean drift entry->close devig',np.mean(d),'sd',np.std(d),'n',len(d))
json.dump(res,open(S+'t1_res.json','w'))
