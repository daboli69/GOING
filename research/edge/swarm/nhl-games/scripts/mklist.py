import json,sys
R=sys.argv[1]
m=json.load(open(R+'markets.json')); e2g=json.load(open(R+'ev2g.json')); sch={g['id']:g for g in json.load(open(R+'schedule.json'))}
for s,hrs in [('KXNHLGAME',8),('KXNHLTOTAL',8),('KXNHLFIRSTGOAL',3)]:
    L=[{'ticker':x['ticker'],'start':sch[e2g[x['event_ticker']]]['start']} for x in m if x['series']==s and x['status']=='finalized']
    json.dump(L,open(R+f'list-{s}.json','w'));print(s,len(L))
