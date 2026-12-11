import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
import collections
P=json.load(open(R+'t4-pairs.json'))
C=json.load(open(R+'candles-picks.json'));C.update(json.load(open(R+'candles-t4.json')))
def imp(o):
    o=float(o);return -o/(-o+100) if o<0 else 100/(o+100)
rows=[];flags=[]
for p in P:
    c=C.get(p['ticker']) or []
    t=ts(p['at']);st=ts(p['start'])
    q=quote_at(c,t);cl=close_at(c,st)
    if not q or not cl: continue
    b,a,e=q
    if t-e>300: continue
    cb,ca,_=cl;pclose=prop(ca,1-cb)
    io,iu=imp(p['over']),imp(p['under']);pdk=io/(io+iu)
    pk=prop(a,1-b)
    row=dict(game=p['game'],stat=p['stat'],pdk=pdk,pk=pk,pclose=pclose,a=a,b=b,res=p['res'],t=t,ticker=p['ticker'],dkhold=io+iu-1)
    rows.append(row)
    for side,cost,pd,pc in (('yes',a,pdk,pclose),('no',1-b,1-pdk,1-pclose)):
        f=fee(cost)
        if pd>=cost+f+.02:
            won=None if p['res'] not in('yes','no') else (p['res']==side)
            flags.append(dict(game=p['game'],ticker=p['ticker'],side=side,cost=cost,edge=pd-cost-f,clv=pc-cost-f,ret=None if won is None else ((1-cost-f)/(cost+f) if won else -1),t=t))
print('matched same-minute pairs',len(rows),'mean DK hold %.3f'%np.mean([r['dkhold'] for r in rows]))
d=np.array([r['pdk']-r['pk'] for r in rows]);print('DK minus Kalshi prob: mean %+.4f sd %.4f'%(d.mean(),d.std()))
# who is closer to the close?
print('abs error vs Kalshi close: DK %.4f Kalshi-now %.4f'%(np.mean([abs(r['pdk']-r['pclose']) for r in rows]),np.mean([abs(r['pk']-r['pclose']) for r in rows])))
def ll(p,y):p=min(max(p,1e-4),1-1e-4);return -math.log(p if y else 1-p)
G=[r for r in rows if r['res'] in('yes','no')]
print('log loss vs result n=%d: DK %.4f Kalshi-at-capture %.4f Kalshi close %.4f'%(len(G),np.mean([ll(r['pdk'],r['res']=='yes') for r in G]),np.mean([ll(r['pk'],r['res']=='yes') for r in G]),np.mean([ll(r['pclose'],r['res']=='yes') for r in G])))
def clus(rs,k):
    g=collections.defaultdict(list)
    for r in rs:
        if r[k] is not None:g[r['game']].append(r[k])
    G_=list(g.values());n=sum(len(x) for x in G_);m=sum(sum(x) for x in G_)/n
    v=len(G_)/(len(G_)-1)*sum((sum(x)-m*len(x))**2 for x in G_)/n**2
    return n,m,m-1.96*v**.5,m+1.96*v**.5,v**.5
print('flags',len(flags))
if flags:
    n,m,lo,hi,se=clus(flags,'clv');print('net CLV n%d %+.4f (%+.4f..%+.4f)'%(n,m,lo,hi))
    n,m,lo,hi,se=clus(flags,'ret');print('return n%d %+.3f (%+.3f..%+.3f)'%(n,m,lo,hi))
    print('mean flagged edge %.3f'%np.mean([f['edge'] for f in flags]))
json.dump(flags,open(R+'t4-flags.json','w'))
