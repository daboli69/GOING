import sys;sys.path.insert(0,'/home/user/GOING/research/edge/swarm/cbb/scripts')
from lib import *
import statistics as st
rows,C1,CH=load();A=json.load(open(S+'an_ac.json'))['W']
res=[]
for thr in (.03,.05,.08):
    v=[];g=[]
    for x in A:
        cs=CH.get(x['ticker'],[])
        first=next(((c[0],c[1],c[2]) for c in cs if c[1] is not None and c[2] is not None and 0<c[1]<c[2]<1),None)
        if not first or (ts(x['start'])-first[0])/3600<6: continue
        po=prop(first[2],1-first[1]);gap=x['pg']-po
        if abs(gap)<thr: continue
        c=quote_at(C1.get(x['ticker'],[]),ts(x['start'])-60,7200)
        if c is None: continue
        pc=prop(c[1],1-c[0])
        if gap>0: ask=first[2];pcs=pc
        else: ask=1-first[1];pcs=1-pc
        v.append(100*(pcs-(ask+fee(ask))));g.append(x['game'])
    m,lo,hi,p=boot_mean(v,g);print(f'open taker gap>={thr}: n={len(v)} netCLV={m:.2f} [{lo:.2f},{hi:.2f}] p={p:.3f}')
    res.append(dict(test=f'X open-ask taker both sides gap>={thr}',n_games=len(v),net_clv_pts=m,ci_lo=lo,ci_hi=hi,p_value=p,preregistered=False))
json.dump(res,open(S+'an_c3.json','w'))
