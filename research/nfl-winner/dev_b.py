import warnings;warnings.filterwarnings('ignore')
from pm import *;from concurrent.futures import ProcessPoolExecutor
g=games('../d');g=g[g.season<=2023].reset_index(drop=True);r=pd.read_pickle('r.pkl');r=r[r.season<=2023];q=pd.read_pickle('qb.pkl');q=q[q.season<=2023];qro=pd.read_pickle('qbro.pkl')
dev=((g.season>=2015)&g.y.notna()).values;y=g.y.values[dev];M=g.result.values[dev]
def sc(o):b=logit_fit(np.c_[o[dev]],y);p=ex(o[dev]*b[0]);return [round(float(z),4) for z in(LL(y,p).mean(),b[0],((p>.5)==y).mean(),np.abs(M-o[dev]).mean())]
def one(a):
    a=dict(a);return sc(run(g,design(g,r,q,qro,{**Q0,**a}),a))
if __name__=='__main__':
    import time;best={};bs=[9];t=time.time();N=0
    with ProcessPoolExecutor(4) as ex_:
        for grid in [dict(tp=[0,.6,1.2,2]),dict(tq=[0,1,2,3.5]),dict(qhl=[25,40,70],qn=[100,350]),dict(sg=[9,12],hl=[20,45],),dict(new=[-.13,-.04],top=[0,.1]),dict(sm=[.4,2],win=[60,120]),dict(tp=[.3,.9,1.6],cap=[20,40])]:
            C=[{**best,k:v} for k,vs in grid.items() for v in vs];R=list(ex_.map(one,C));N+=len(C)
            for c,x in zip(C,R):
                if x[0]<bs[0]:best,bs=c,x
            print([(k,x[0]) for k,x in zip([f'{k}={v}' for k,vs in grid.items() for v in vs],R)],'->',best,bs,round(time.time()-t),flush=True)
