import json,math,sys
import numpy as np
sys.path.insert(0,'/home/user/GOING/research/edge/swarm/ufc/scripts')
from prep_lib import *
rows=json.load(open(S+'raw/table.json'))
byids={tuple(sorted(r['ids'])):r for r in rows}
u=[]
for f in ('picks-2026-11','picks-2026-12'):
    u+=[p for p in json.load(open(S+'raw/'+f+'.json')) if p.get('sport')=='ufc' and p['version'].startswith('ufc-ensemble')]
# latest ensemble pick per fight
best={}
for p in u:
    k=p['game']
    if k not in best or p['at']>best[k]['at']: best[k]=p
out=[];ll=[]
for p in best.values():
    r=byids.get(tuple(sorted([p['a'],p['h']])))
    if not r or r['c'][0] is None or r['c'][1] is None: continue
    i=r['ids'].index(p['side']);prob=p['tools']['ufc-ensemble']['prob']
    e=r['e6'][i];c=r['c'][i]
    if not e: continue
    close=c[1]/(c[1]+1-c[0])
    res=r['res'][i]
    out.append((p['player'],p['date'],round(prob,3),e[1],round(close,3),round(100*(close-(e[1]+fee(e[1]))),2),res))
for o in out: print(o)
print('n',len(out),'mean net CLV vs T-6h ask',np.mean([o[5] for o in out]))
ok=[o for o in out if o[6] in (0.0,1.0)]
l=lambda p,y:-(y*math.log(p)+(1-y)*math.log(1-p))
print('tracked LL model',np.mean([l(o[2],o[6]) for o in ok]),'Kalshi close',np.mean([l(o[4],o[6]) for o in ok]),len(ok))
