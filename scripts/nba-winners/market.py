"""python3 predict.py DATA_DIR OUT.csv
Chance of a home win from EARLIER closing lines and results only (dates before the game's date) plus the schedule.
players.csv is never opened. Seasons 2020-2024 are predicted by step-2 weights fitted on earlier seasons only
(2019 has no step 2); 2025 and later use step-2 weights fitted on 2019-2024."""
import os,sys
for v in('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS'): os.environ.setdefault(v,'1')
import warnings;warnings.filterwarnings('ignore')
import numpy as np,pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HG
from market_core import load,prep,xmat,kf,T
from market_feat import feats
LAST_FIT=2024
B=dict(qs=.35,qd=.15,qt=.8,phi=.83,rl=2.4,rm=7.,carry=.61,qoff=3.5)
SETS=[{},dict(rm=9,phi=.9,qt=.7),dict(rm=12,qs=.25,qt=1.,phi=.75),dict(rl=1.8,cap=18),dict(qs=.45,carry=.75,cap=15)]
A0,A1=0.,.133    # chance curve, hard-coded (fitted on 2020-2024 walk-forward margins)
def predict_line(g):
    p=prep(g);X=xmat(p);O=[kf(g,p,{**B,**q},X) for q in SETS]
    ens=np.mean([o[:,0] for o in O],0)
    F=np.hstack([feats(g,p,O[0]),X[:,1:7]]);L=-g.home_spread_close.values;s=p['s'];gn=p['GN'].min(1)
    add=np.zeros(len(g));ok=(gn>=1)&~((s==2019)&(gn<8))&np.isfinite(L)&(s<=LAST_FIT)
    for Y in sorted(set(s)):
        if Y<=2019 or (Y>LAST_FIT+1 and LAST_FIT+1 in s): continue
        te=s==Y if Y<=LAST_FIT else s>LAST_FIT
        tr=ok&(s<Y)
        if tr.sum()<500: continue
        for k in range(5):
            m=HG(max_iter=150,learning_rate=.04,max_leaf_nodes=8,min_samples_leaf=60,l2_regularization=20,max_features=.4,random_state=k)
            add[te]+=m.fit(F[tr],(L-ens)[tr]).predict(F[te])/5
    return ens+.5*add,ens
def main(d,out):
    g=load(d);known=g.home.isin(T)&g.away.isin(T)
    k=g[known].reset_index(drop=True);q,_=predict_line(k)
    r=pd.DataFrame(dict(game_id=k.game_id,p_home=1/(1+np.exp(-(A0+A1*q))),margin=q))
    r=g[['game_id']].merge(r,how='left',on='game_id');r['p_home']=r.p_home.fillna(.57);r['margin']=r.margin.fillna(2.2)
    r.round(6).to_csv(out,index=False)
if __name__=='__main__': main(*sys.argv[1:3])
