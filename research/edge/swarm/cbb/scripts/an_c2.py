import sys;sys.path.insert(0,'/home/user/GOING/research/edge/swarm/cbb/scripts')
from lib import *
import statistics as st
rows,C1,CH=load();A=json.load(open(S+'an_ac.json'))['W']
rs=[]
for x in A:
    cs=CH.get(x['ticker'],[])
    first=next(((c[0],c[1],c[2]) for c in cs if c[1] is not None and c[2] is not None and 0<c[1]<c[2]<1),None)
    if not first: continue
    po=prop(first[2],1-first[1]);lead=(ts(x['start'])-first[0])/3600
    if lead<6: continue   # opening quote must be at least 6h before start
    rs.append(dict(game=x['game'],tier=x['tier'],gap=x['pg']-po,d=x['pclose']-po,lead=lead))
print('n',len(rs),'median lead h',st.median(r['lead'] for r in rs))
def slope(xs,seed=3):
    d=np.array([x['gap'] for x in xs]);y=np.array([x['d'] for x in xs])
    rng=np.random.default_rng(seed)
    b=lambda ix:((d[ix]-d[ix].mean())*(y[ix]-y[ix].mean())).sum()/((d[ix]-d[ix].mean())**2).sum()
    est=b(np.arange(len(d)));bs=np.array([b(rng.integers(0,len(d),len(d))) for _ in range(2000)])
    return est,np.percentile(bs,2.5),np.percentile(bs,97.5),max(float(((bs-est)>=est).mean()),1/2000)
out=[]
for name,xs in [('T16 open-to-close slope all',rs),('T16 low tier',[r for r in rs if r['tier']=='low']),('T16 mid+high',[r for r in rs if r['tier']!='low'])]:
    e,lo,hi,p=slope(xs);print(f'{name}: n={len(xs)} slope={e:.3f} [{lo:.3f},{hi:.3f}] p={p:.4f}; mean |close-open| pts={st.mean(abs(r["d"]) for r in xs)*100:.2f}')
    out.append(dict(test=name,n_games=len(xs),net_clv_pts=None,slope=e,ci_lo=lo,ci_hi=hi,p_value=p,preregistered=True))
json.dump(out,open(S+'an_c2.json','w'))
