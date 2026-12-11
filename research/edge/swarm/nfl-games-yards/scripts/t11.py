import re
import json,sys,collections
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/nfl-games-yards/scripts')
from lib import *
mk=json.load(open(S+'markets.json'));ev=json.load(open(S+'events.json'));C=json.load(open(S+'candles1m.json'))
# ladder groups
groups=collections.defaultdict(list)
for s in ('KXNFLSPREAD','KXNFLTOTAL','KXNFLRECYDS','KXNFLRSHYDS','KXNFLPASSYDS'):
    for m in mk[s]:
        if m['status']!='finalized' or m['ticker'] not in C: continue
        e=ev[m['event_ticker']]
        if e['kick']>'2026-12-11T00:00':continue
        parts=m['ticker'].split('-')
        if s=='KXNFLSPREAD': key=(s,m['event_ticker'],re.sub(r'\d+$','',parts[2]))
        elif s=='KXNFLTOTAL': key=(s,m['event_ticker'])
        else: key=(s,m['event_ticker'],parts[2])
        groups[key].append((m['floor_strike'],m['ticker'],e['kick'],e['game']))
print('groups',collections.Counter(k[0] for k in groups))
STALE=600
stats=collections.defaultdict(lambda:collections.Counter()); best={}
viol=[]
for key,rs in groups.items():
    rs.sort(); kick=ts(rs[0][2]); game=rs[0][3]
    if len(rs)<2: continue
    for off in range(5,241,5):
        t=kick-off*60
        q=[]
        for st,tk,_,_ in rs:
            x=quote_at(C[tk],t,stale=STALE)
            if x: q.append((st,x[0],x[1]))
        if len(q)<2: continue
        stats[key[0]]['snapshots']+=1
        found=False;raw=False;bestp=-1
        for i in range(len(q)):
            for j in range(i+1,len(q)):
                L,H=q[i],q[j]   # L lower strike, H higher
                if H[1]>L[2]:  # bid(H) > ask(L): raw violation
                    raw=True
                    profit=H[1]-L[2]-fee(L[2])-fee(1-H[1])
                    if profit>0: found=True; bestp=max(bestp,profit); viol.append((key[0],game,off,L,H,profit))
        stats[key[0]]['raw_viol_snaps']+=raw; stats[key[0]]['locked_after_fee_snaps']+=found
        if raw: stats[key[0]]['raw_events']+=0
    # event-level
for s in stats: print(s,dict(stats[s]))
ev_v=collections.defaultdict(set)
for s,g,off,L,H,p in viol: ev_v[s].add(g)
for s in ev_v: print(s,'games with a locked-after-fee snapshot',len(ev_v[s]))
if viol:
    viol.sort(key=lambda x:-x[5]);print('top 10',viol[:10])
    import numpy as np
    for s in ev_v: print(s,'max',max(v[5] for v in viol if v[0]==s),'median',np.median([v[5] for v in viol if v[0]==s]))
json.dump(dict(stats={s:dict(v) for s,v in stats.items()},games_with_locked={s:len(g) for s,g in ev_v.items()},top=viol[:30]),open(S+'t11_res.json','w'))
