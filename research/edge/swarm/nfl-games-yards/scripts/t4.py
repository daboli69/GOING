import json,sys,math,re,unicodedata,collections
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/nfl-games-yards/scripts')
from lib import *
mk=json.load(open(S+'markets.json'));ev=json.load(open(S+'events.json'));C=json.load(open(S+'candles1m.json'))
SER={'Receiving':'KXNFLRECYDS','Rushing':'KXNFLRSHYDS','Passing':'KXNFLPASSYDS'}
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=re.sub(r"[^a-z ]",'',s); s=re.sub(r'\b(jr|sr|ii|iii|iv)\b','',s); return ' '.join(s.split())
# index: (series, game, player, strike) -> market
idx={}
for s in SER.values():
    for m in mk[s]:
        e=ev[m['event_ticker']]; nm=norm(m['yes_sub_title'].split(':')[0])
        idx[(s,e['game'],nm,m['floor_strike'])]=m
games={}
for e in ev.values(): games[(n_(e['a']),n_(e['h']),e['kick'][:10])]=e['game']
picks=[]
for f in ('picks-2026-11','picks-2026-12'):
    picks+=json.load(open(S+f+'.json'))
rows=[];drop=collections.Counter();seen=set()
for r in picks:
    if r['sport']!='nfl' or r['kind']!='prop' or r['market'] not in SER or r['side']!='Over' or r['k'] in seen: continue
    seen.add(r['k'])
    kick=ts(r['start']); 
    if r['start']>'2026-12-11T00:00': drop['future']+=1; continue
    a,h=n_(r['a']),n_(r['h']); d=r['start'][:10]
    gid=games.get((a,h,d)) or games.get((a,h,str(__import__('datetime').date.fromisoformat(d)-__import__('datetime').timedelta(days=1))))
    if not gid: drop['nogame']+=1; continue
    m=idx.get((SER[r['market']],gid,norm(r['player']),r['line']))
    if not m: drop['nomarket']+=1; continue
    c=C.get(m['ticker'],[])
    q=quote_at(c,ts(r['at']),stale=900)
    if not q: drop['noentry']+=1; continue
    cl=quote_at(c,kick-60)
    if not cl or kick-cl[2]>7200: drop['noclose']+=1; continue
    best=r['tools'].get('nfl-best') or {}
    rows.append(dict(game=gid,stat=r['market'],lean=bool(best.get('lean')),prob=best.get('prob'),rating=best.get('rating'),kick=r['start'],
        bid=q[0],ask=q[1],cbid=cl[0],cask=cl[1],pdv_e=devig(*q[:2]),pdv_c=devig(*cl[:2]),res=m['result'],ticker=m['ticker'],pick_odds=r['odds']))
print(dict(drop),len(rows),collections.Counter((x['stat'],x['lean']) for x in rows))
clv=lambda r:100*(r['pdv_c']-(r['ask']+fee(r['ask'])))
def roi(r):
    cost=r['ask']+fee(r['ask'])
    if r['res'] not in('yes','no'): return None
    return ((1 if r['res']=='yes' else 0)-cost)/cost
def ll(p,y): p=min(max(p,1e-4),1-1e-4); return -(y*math.log(p)+(1-y)*math.log(1-p))
def summ(name,rs):
    if not rs: print(name,'empty');return None
    o=boot([clv(r) for r in rs],[r['game'] for r in rs])
    rr=[roi(r) for r in rs if roi(r) is not None]
    rr2=[r for r in rs if r['prob'] and r['res'] in('yes','no')]
    dl=[ll(r['prob'],r['res']=='yes')-ll(r['pdv_c'],r['res']=='yes') for r in rr2]
    bl=boot(dl,[r['game'] for r in rr2],seed=2) if dl else None
    out=dict(test=name,**o,mean_roi=float(np.mean(rr)),hit=float(np.mean([r['res']=='yes' for r in rs if r['res'] in('yes','no')])),
      logloss_diff=float(np.mean(dl)) if dl else None,ll_ci=[bl['lo'],bl['hi']] if bl else None,ll_p_model_not_better=bl['p'] if bl else None,gross_clv=float(np.mean([100*(r['pdv_c']-r['ask']) for r in rs])),
      spread=float(np.mean([100*(r['ask']-r['bid']) for r in rs])),mean_ask=float(np.mean([r['ask'] for r in rs])))
    print(json.dumps(out));return out
res=[]
lean=[r for r in rows if r['lean']]
res.append(summ('T4',lean))
for st,t in (('Receiving','T5'),('Rushing','T6'),('Passing','T7')): res.append(summ(t,[r for r in lean if r['stat']==st]))
res.append(summ('T4b',rows))
# half splits as stability
res.append(summ('T4_first_half',[r for r in lean if r['kick']<'2026-11-29']))
res.append(summ('T4_second_half',[r for r in lean if r['kick']>='2026-11-30']))
# exploratory: strong rating only
res.append(summ('X_T4_strong',[r for r in lean if r['rating']=='Strong']))
json.dump([x for x in res if x],open(S+'t4_res.json','w'))
