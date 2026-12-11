import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
picks,C=load()
rows=[]
seen=set()
for p in picks:
    if p['res'] not in ('yes','no'): continue
    key=(p['ticker'],p['at'][:16])
    if key in seen: continue
    seen.add(key)
    c=C.get(p['ticker']) or []
    q=quote_at(c,ts(p['at']))
    if not q: continue
    b,a,e=q
    if ts(p['at'])-e>600: continue
    rows.append(dict(sport=p['sport'],date=p['date'],a=a,c=1-b,y=1 if p['res']=='yes' else 0,game=p['game']))
print('rows',len(rows))
def ll(p,y): p=min(max(p,1e-4),1-1e-4); return -math.log(p if y else 1-p)
for half,cond in [('fit <11-27',lambda r:r['date']<'2026-11-27'),('confirm >=11-27',lambda r:r['date']>='2026-11-27')]:
  for sp in ['nba','nhl']:
    R_=[r for r in rows if cond(r) and r['sport']==sp]
    out=[]
    for m,f in METHODS.items():
        out.append((m,sum(ll(f(r['a'],r['c']),r['y']) for r in R_)/len(R_)))
    ov=np.mean([r['a']+r['c']-1 for r in R_])
    print(half,sp,len(R_),'mean overround %.3f'%ov,' '.join('%s %.5f'%x for x in out))
# longshot check: by yes price band, proportional vs actual
import collections
for sp in ['nba','nhl']:
    B=collections.defaultdict(list)
    for r in rows:
        if r['sport']!=sp: continue
        B[min(9,int(r['a']*10))].append(r)
    print(sp,' | '.join('%d0%%: n%d prop %.3f shin %.3f power %.3f act %.3f'%(k,len(v),np.mean([prop(r['a'],r['c']) for r in v]),np.mean([shin(r['a'],r['c']) for r in v]),np.mean([power(r['a'],r['c']) for r in v]),np.mean([r['y'] for r in v])) for k,v in sorted(B.items())))
