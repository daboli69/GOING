import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
import collections
picks,C=load()
def amer(o):
    o=float(o); return -o/(-o+100) if o<0 else 100/(o+100)
rows=[]
for p in picks:
    c=C.get(p['ticker']) or []
    st=ts(p['start']); q=quote_at(c,ts(p['at'])); cl=close_at(c,st)
    if not q or not cl: continue
    b,a,e=q; cb,ca,ce=cl
    if ts(p['at'])-e>600 or st-ce>1800: continue
    pclose=prop(ca,1-cb)
    if p['side']=='Over': cost=a; pc=pclose
    else: cost=1-b; pc=1-pclose
    if not (0.02<cost<0.98): continue
    f=fee(cost); clv=pc-(cost+f)
    won=None
    if p['res'] in('yes','no'): won=(p['res']=='yes')==(p['side']=='Over')
    ret=None if won is None else ((1-cost-f)/(cost+f) if won else -1)
    rows.append(dict(sport=p['sport'],market=p['market'],game=p['game'],clv=clv,gross=pc-cost,ret=ret,cost=cost,go=p['prob'],mins=(st-ts(p['at']))/60,quoted=amer(p['odds'])))
print('rows',len(rows),'median minutes before start at capture',np.median([r['mins'] for r in rows]))
print('quoted vs candle cost diff (mean abs)',np.mean([abs(r['quoted']-r['cost']) for r in rows]))
def clus(rs,k):
    g=collections.defaultdict(list)
    for r in rs:
        if r[k] is not None: g[r['game']].append(r[k])
    G=list(g.values());n=sum(len(x) for x in G);m=sum(sum(x) for x in G)/n
    v=len(G)/(len(G)-1)*sum((sum(x)-m*len(x))**2 for x in G)/n**2
    return n,m,m-1.96*v**.5,m+1.96*v**.5
for key in sorted(set((r['sport'],r['market']) for r in rows)):
    rs=[r for r in rows if (r['sport'],r['market'])==key]
    n,m,lo,hi=clus(rs,'clv');_,gm,_,_=clus(rs,'gross');n2,rm,rlo,rhi=clus(rs,'ret')
    print('%s %-14s n%5d grossCLV %+.4f netCLV %+.4f (%+.4f..%+.4f) | return %+.3f (%+.3f..%+.3f)'%(key[0],key[1],n,gm,m,lo,hi,rm,rlo,rhi))
# GOING's edge filter: picks where GOING prob - cost >= 0.02 + fee
sel=[r for r in rows if r['go'] is not None and r['go']>=r['cost']+fee(r['cost'])+.02]
for sp in ['nba','nhl']:
    rs=[r for r in sel if r['sport']==sp]
    print('GOING edge picks',sp,'netCLV n%d %+.4f (%+.4f..%+.4f)'%clus(rs,'clv'),'return %+.3f (%+.3f..%+.3f)'%clus(rs,'ret')[1:])
json.dump(rows,open(R+'baseline-rows.json','w'))
