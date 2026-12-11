import sys,warnings;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)));warnings.filterwarnings('ignore')
from common import *
import collections,statsmodels.api as sm,lightgbm as lgb
rows=json.load(open(R+'t2-rows.json'))
F=['f_go','f_min','f_tmout','f_b2b','f_rest','f_line','f_spread','f_age','f_vol']
lg=lambda p:math.log(p/(1-p))
def ll(p,y):p=min(max(p,1e-4),1-1e-4);return -math.log(p if y else 1-p)
rng=np.random.default_rng(7)
def boot_diff(rs):
    # per-game sums of (model ll - market ll); cluster bootstrap 4000
    g=collections.defaultdict(lambda:[0.,0])
    for r in rs: g[r['game']][0]+=r['llm']-r['llk'];g[r['game']][1]+=1
    G=np.array(list(g.values()));n=G[:,1].sum();obs=G[:,0].sum()/n
    idx=rng.integers(0,len(G),(4000,len(G)));bs=G[idx,0].sum(1)/G[idx,1].sum(1)
    p=(np.sum(bs>=0)+1)/(4000+1)   # one-sided: model better means diff<0
    return obs,np.percentile(bs,2.5),np.percentile(bs,97.5),p
def clus(rs,k):
    g=collections.defaultdict(list)
    for r in rs:
        if r.get(k) is not None:g[r['game']].append(r[k])
    G_=list(g.values());n=sum(len(x) for x in G_)
    if n<2: return n,None,None,None,None
    m=sum(sum(x) for x in G_)/n
    v=len(G_)/(len(G_)-1)*sum((sum(x)-m*len(x))**2 for x in G_)/n**2
    from statistics import NormalDist
    z=m/max(v**.5,1e-12);p=1-NormalDist().cdf(z)
    return n,m,m-1.96*v**.5,m+1.96*v**.5,p
results=[]
for sport in ['nba','nhl']:
    R_=[r for r in rows if r['sport']==sport]
    feats=[f for f in F if not (sport=='nhl' and f=='f_tmout')]
    X=np.array([[r[f] for f in feats] for r in R_],dtype=float);X=np.where(np.isnan(X),0,X)
    y=np.array([r['y'] for r in R_]);off=np.array([lg(min(max(r['pm'],.01),.99)) for r in R_])
    dates=sorted({r['date'] for r in R_});D=np.array([r['date'] for r in R_])
    for kind in ['logit','lgbm']:
        out=[]
        for i,d in enumerate(dates):
            if i<8: continue
            tr=D<=dates[i-2];te=D==d
            mu=X[tr].mean(0);sd=X[tr].std(0)+1e-9;Xs=(X-mu)/sd
            if kind=='logit':
                m=sm.GLM(y[tr],sm.add_constant(Xs[tr]),family=sm.families.Binomial(),offset=off[tr]).fit_regularized(alpha=0.002,L1_wt=0)
                z=sm.add_constant(Xs[te],has_constant='add')@m.params+off[te]
            else:
                ds=lgb.Dataset(Xs[tr],y[tr],init_score=off[tr])
                m=lgb.train(dict(objective='binary',learning_rate=.03,num_leaves=7,min_data_in_leaf=100,feature_fraction=.8,bagging_fraction=.8,bagging_freq=1,lambda_l2=5,verbose=-1,seed=1),ds,num_boost_round=150)
                z=m.predict(Xs[te],raw_score=True)+off[te]
            pa=1/(1+np.exp(-z))
            for r,pp in zip([r for r,t in zip(R_,te) if t],pa):
                rr=dict(r);rr['padj']=float(pp);rr['llm']=ll(pp,r['y']);rr['llk']=ll(r['pm'],r['y']);out.append(rr)
        obs,lo,hi,p=boot_diff(out)
        bets=[]
        for r in out:
            for side,cost,pq,pc in (('yes',r['a'],r['padj'],r['pclose']),('no',1-r['b'],1-r['padj'],None if r['pclose'] is None else 1-r['pclose'])):
                f=fee(cost)
                if pq>=cost+f+.02 and pc is not None:
                    won=(r['y']==1)==(side=='yes')
                    bets.append(dict(game=r['game'],clv=pc-cost-f,ret=(1-cost-f)/(cost+f) if won else -1.0))
        nb,mc,clo,chi,pc_=clus(bets,'clv');_,mr,rlo,rhi,_=clus(bets,'ret')
        print(f"{sport} {kind}: n={len(out)} logloss diff (model-market) {obs:+.5f} [{lo:+.5f},{hi:+.5f}] p={p:.3f} | bets {nb} netCLV {mc if mc is None else round(mc,4)} [{clo if clo is None else round(clo,4)},{chi if chi is None else round(chi,4)}] p={pc_} | return {mr if mr is None else round(mr,3)}")
        results.append(dict(test=f'T2 {sport} {kind}',p_ll=p,p_clv=pc_ if pc_ is not None else 1.0,n=len(out),bets=nb,ll_diff=obs,clv=mc,ret=mr))
json.dump(results,open(R+'t2-results.json','w'))
