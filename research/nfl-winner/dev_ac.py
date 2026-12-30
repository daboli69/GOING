import numpy as np,pandas as pd,sys
from core import *
D='../d';g=games(D);dev=(g.season>=2015)&(g.season<=2023)&g.y.notna()
st=pd.concat([pd.read_csv(f'{D}/st{y}.csv') for y in range(2012,2027)]);st['team']=st.team.replace(OLD)
st['epa']=st.passing_epa.fillna(0)+st.rushing_epa.fillna(0)
# turnovers are mostly luck: what they cost, to be partly given back
st['to']=st.passing_interceptions.fillna(0)*4.3+(st.rushing_fumbles_lost.fillna(0)+st.sack_fumbles_lost.fillna(0)+st.receiving_fumbles_lost.fillna(0))*4.
k=st.groupby(['season','week','team'])[['epa','to']].sum()
for s in('home','away'):
    q=k.reindex(pd.MultiIndex.from_frame(g[['season','week',s]]));g[s+'e']=q.epa.values;g[s+'t']=q.to.values
print('missing team stats',g[g.result.notna()].homee.isna().sum())
M=g.result.values.astype(float);E=(g.homee-g.awaye).values;TO=(g.homet-g.awayt).values
def score(o,show=0):
    X=np.c_[o[dev]];y=g.y[dev].values;b=logit_fit(X,y);p=ex(X@b);return LL(y,p).mean(),b[0],((p>.5)==y).mean(),np.abs(M[dev]-o[dev]).mean()
def search(make,grid,start,rounds=2):
    best=dict(start);bs=score(make(best))[0]
    for _ in range(rounds):
        for kk,vs in grid.items():
            for v in vs:
                q={**best,kk:v};s=score(make(q))[0]
                if s<bs-1e-6:best,bs=q,s
    print(best,[round(float(z),4) for z in score(make(best))],flush=True);return best
def A(p):
    p=dict(p);w,u,sd=p.pop('w'),p.pop('u'),p.pop('sd');Y=w*M+(1-w)*(E+u*TO);return rate(g,[(Y,sd)],p)[0]
def Cm(p):
    p=dict(p);r1,r2,j=p.pop('r1'),p.pop('r2'),0;return rate(g,[(g.spread_line.values.astype(float),r1),(M,r2)],p)[0]
if __name__=='__main__':
    y=g.y[dev].values;L=g.spread_line[dev].values;b=logit_fit(np.c_[L],y);print('line dev LL',LL(y,ex(L*b[0])).mean(),b,'acc',((L>0)==y).mean(),'mae',np.abs(M[dev]-L).mean())
    if sys.argv[1]=='A':
        search(A,dict(w=[0,.3,.5,.7,1],u=[0,.3,.6],sd=[9,11,13],q=[.4,.7,1,1.3],carry=[.4,.5,.6,.7],off=[2,3,4],qt=[0,1.5],hca=[1.7],qh=[0,.1],cap=[20,35]),dict(w=.5,u=.3,sd=12,q=.7,carry=.6,off=3))
    else:
        search(Cm,dict(r1=[1,1.5,2,3],r2=[13,20,30,60],q=[.4,.7,1,1.3],qt=[0,1,2],phi=[.3,.6,.8],carry=[.5,.65,.8],off=[1.5,2.5,3.5],qh=[0,.1]),dict(r1=2,r2=20,q=.7,qt=1,carry=.65,off=2.5))
