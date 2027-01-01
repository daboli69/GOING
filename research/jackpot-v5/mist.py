import sys,glob,warnings;warnings.filterwarnings('ignore');S='/tmp/claude-0/s/827694363349/scratchpad/';sys.path.insert(0,S+'sw')
from lib import *
from multiprocessing import Pool
def go(f):
    B=pd.read_pickle(f);B=B[(B.start+B.lead>0)&(B.lead<=480)&B.stat.isin(OLD)&B.kalshi.notna()];B['p']=base(B);B['e']=B.p*B.dec;B=B[(B.e>=1.15)&B.dec.between(1.25,5)];B['c']=closing(B)[0];return B
if __name__=='__main__':
    with Pool(4) as P:B=pd.concat(P.map(go,sorted(glob.glob(S+'sw/data/2026-*.pkl')+glob.glob(S+'final/n_*.pkl'))))
    B.to_pickle('mist.pkl');k=['date','name','stat','side','line']
    for lo,hi in((1.15,1.25),(1.25,9)):
        X=B[(B.e>=lo)&(B.e<hi)];g=X.sort_values('lead',ascending=False).groupby(k).agg(n=('lead','size'),first=('lead','max'),last=('lead','min'),dec=('dec','first'),dec2=('dec2','first'),p=('p','first'),e=('e','max'),c=('c','first'),novig=('novig','first'),dk=('draftkings','first'),age=('age','first'),void=('void','max'),won=('won','first')).reset_index()
        a=g[g.void==0];print(lo,len(g),'sat',int(g.void.sum()),'won',a.won.mean().round(3),'said',a.p.mean().round(3),'close',a.c.mean().round(3),'price',(1/a.dec).mean().round(3),'dates',g.date.nunique(),'players',g.groupby(['date','name']).ngroups)
        if lo>1.2:print(g.round(2).to_string())
