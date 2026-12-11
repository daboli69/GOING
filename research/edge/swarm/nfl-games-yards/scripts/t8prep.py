import json,sys
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/nfl-games-yards/scripts')
from lib import *
mk=json.load(open(S+'markets.json'));ev=json.load(open(S+'events.json'));W=json.load(open(S+'weather.json'))
sel={g for g,w in W.items() if w['roof']!='dome' and w.get('wind') is not None}
L=[]
for s in ('KXNFLTOTAL','KXNFLPASSYDS'):
    for m in mk[s]:
        e=ev[m['event_ticker']]
        if m['status']=='finalized' and e['game'] in sel: L.append(dict(ticker=m['ticker'],start=e['kick'] if len(e['kick'])>17 else e['kick'].replace('Z',':00Z')))
print(len(sel),len(L)); json.dump(L,open(S+'list60.json','w'))
