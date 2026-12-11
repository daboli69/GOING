import json,collections,random,sys
import numpy as np
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/structural/'
SUF=sys.argv[1] if len(sys.argv)>1 else ''
recs=json.load(open(S+'recs'+SUF+'.json'))
info={i['sport']+'|'+i['game']:i for i in json.load(open(S+'gameinfo'+SUF+'.json'))}
games_all=collections.Counter(i['sport'] for i in info.values())
print('games',dict(games_all),'detected',collections.Counter(i['how'] for i in info.values()))
# episodes: key (test,struct,game,legs)
by=collections.defaultdict(list)
for r in recs:
    if not r['upd']:continue
    by[(r['test'],r['struct'],r['game'],tuple(r['legs']))].append(r)
eps=[]
for k,rs in by.items():
    rs.sort(key=lambda r:r['ts']);cur=[rs[0]]
    for r in rs[1:]:
        if r['ts']-cur[-1]['ts']<=180:cur.append(r)
        else:eps.append(cur);cur=[r]
    eps.append(cur)
out=[]
for e in eps:
    b=max(e,key=lambda r:r['profit'])
    out.append(dict(test=b['test'],struct=b['struct'],sport=b['sport'],game=b['game'],series=b['series'],legs=b['legs'],ts=b['ts'],profit=b['profit'],first=e[0]['ts'],last=e[-1]['ts'],n=len(e),sync=any(r.get('sync') for r in e),extra=b.get('extra')))
json.dump(out,open(S+'episodes'+SUF+'.json','w'))
print('episodes',len(out))
tab=collections.defaultdict(lambda:collections.defaultdict(set))
for e in out:
    for thr in (0.01,1,2):
        if e['profit']>=thr:tab[(e['test'],e['struct'])][thr].add(e['game'])
ec=collections.Counter((e['test'],e['struct']) for e in out)
for k in sorted(ec):
    print(k,'episodes',ec[k],'games>0',len(tab[k][0.01]),'>=1c',len(tab[k][1]),'>=2c',len(tab[k][2]),'maxprofit',max(e['profit'] for e in out if (e['test'],e['struct'])==k))
