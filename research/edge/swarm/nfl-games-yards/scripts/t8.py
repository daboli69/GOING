import json,sys,collections
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/nfl-games-yards/scripts')
from lib import *
mk=json.load(open(S+'markets.json'));ev=json.load(open(S+'events.json'));C1=json.load(open(S+'candles1m.json'));C60=json.load(open(S+'candles60.json'));W=json.load(open(S+'weather.json'))
grp=collections.defaultdict(list)
for s in ('KXNFLTOTAL','KXNFLPASSYDS'):
    for m in mk[s]:
        e=ev[m['event_ticker']]
        if m['status']!='finalized' or e['game'] not in W or W[e['game']]['roof']=='dome': continue
        p=m['ticker'].split('-'); key=(s,e['game'],m['event_ticker'],'' if s=='KXNFLTOTAL' else p[2])
        grp[key].append(m)
rows=[];drop=collections.Counter()
for (s,gid,et,pl),ms in grp.items():
    w=W[gid]; kick=ts(ev[et]['kick']);best=None
    for m in ms:
        q=quote_at(C60.get(m['ticker'],[]),kick-86400,stale=3*3600)
        if not q: continue
        mid=(q[0]+q[1])/2
        if best is None or abs(mid-.5)<best[0]: best=(abs(mid-.5),m,q)
    if not best: drop[s+'_noentry']+=1; continue
    _,m,q=best
    cl=quote_at(C1.get(m['ticker'],[]),kick-60)
    if not cl or kick-cl[2]>7200: drop[s+'_noclose']+=1; continue
    noask=1-q[0]; pc_no=1-devig(cl[0],cl[1])
    cost=noask+fee(noask)
    rows.append(dict(s=s,game=gid,wind=w['wind'],gust=w['gust'],rain=w['rain'],roof=w['roof'],kick=ev[et]['kick'],strike=m['floor_strike'],
        clv=100*(pc_no-cost),gross=100*(pc_no-noask),spread=100*(q[1]-q[0]),move=100*(devig(cl[0],cl[1])-devig(*q[:2])),
        roi=None if m['result'] not in('yes','no') else ((1 if m['result']=='no' else 0)-cost)/cost, ask=noask))
print(dict(drop),len(rows))
def summ(name,rs):
    if len(rs)<2: print(name,'n',len(rs));return dict(test=name,n_games=len({r['game'] for r in rs}),n_bets=len(rs),note='too few')
    o=boot([r['clv'] for r in rs],[r['game'] for r in rs])
    rr=[r['roi'] for r in rs if r['roi'] is not None]
    out=dict(test=name,**o,gross=float(np.mean([r['gross'] for r in rs])),mean_move_yes_pts=float(np.mean([r['move'] for r in rs])),mean_roi=float(np.mean(rr)) if rr else None,mean_spread=float(np.mean([r['spread'] for r in rs])))
    print(json.dumps(out));return out
res=[]
T=lambda s:[r for r in rows if r['s']==s]
for s,name in (('KXNFLTOTAL','T8'),('KXNFLPASSYDS','T9')):
    wind=[r for r in T(s) if r['wind']>=15]
    res.append(summ(name,wind))
    res.append(summ(name+'_excl_retractable',[r for r in wind if r['roof']!='ret']))
    res.append(summ('T10_'+name+'_placebo_calm',[r for r in T(s) if r['wind']<8]))
    # exploratory
    res.append(summ('X_'+name+'_wind>=12',[r for r in T(s) if r['wind']>=12]))
    res.append(summ('X_'+name+'_wind>=10',[r for r in T(s) if r['wind']>=10]))
    res.append(summ('X_'+name+'_gust>=25',[r for r in T(s) if r['gust']>=25]))
    res.append(summ('X_'+name+'_all_outdoor',T(s)))
print('wind>=15 games',sorted({(r['game'],r['wind']) for r in rows if r['wind']>=15}))
# exploratory correlation of wind with yes move and with 'clv' for total
import numpy as np
for s in ('KXNFLTOTAL','KXNFLPASSYDS'):
    x=np.array([r['wind'] for r in T(s)]);y=np.array([r['move'] for r in T(s)]);print(s,'corr wind vs entry->close yes move',np.corrcoef(x,y)[0,1],len(x))
json.dump(res,open(S+'t8_res.json','w'))
