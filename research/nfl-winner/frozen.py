import warnings;warnings.filterwarnings('ignore')
from pm import *
AP=dict(q=.7,carry=.7,off=2,qh=.1,cap=20,hca=1.7);CP=dict(q=1,qt=1,carry=.8,off=3.5,qh=.1,phi=.8);BP=dict(tp=1.2,tq=0,qhl=70.,new=-.13,sm=.4,cap=20.)
KA,KB,KC=.1329,.1449,.1387
def A(g):return rate(g,[(g.result.values.astype(float),9)],AP)[0]
def C(g):return rate(g,[(g.spread_line.values.astype(float),3),(g.result.values.astype(float),13)],CP)[0]
def B(g,r,q,qro,start=2015,qid=('home_qb_id','away_qb_id')):return run(g,design(g,r,q,qro,{**Q0,**BP},qid),BP,start)
def load():
    r=pd.read_pickle('r.pkl');return games('../d'),r,pd.read_pickle('qb.pkl'),pd.read_pickle('qbro.pkl')
