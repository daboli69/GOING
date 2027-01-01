import sys,json,glob,warnings;warnings.filterwarnings('ignore');S='/tmp/claude-0/s/827694363349/scratchpad/'
sys.path[:0]=[S+'sw',S+'sw/agents/F'];from lib import *;import joint
from multiprocessing import Pool
O={};[O.update(json.load(open(f))) for f in glob.glob('pol?.json')]
def go(d):
    r=[];B=pd.read_pickle(next(f for f in (S+f'sw/data/{d}.pkl',S+f'final/n_{d}.pkl') if os.path.exists(f)));B=B[(B.start+B.lead>0)&(B.lead<=480)&(B.lead>=0)];B.index=np.arange(len(B))
    B['own_']=own(B.dec)
    for k,T in O[d].items():
        if not T:continue
        ts=[t for _,t in T];r.append(dict(date=d,label=k,n=len(ts),early=sum(L>60 for L,_ in T),any=joint.judge(B,ts),risk=joint.judge(B,ts,void=False,sit=.02),won=int(any((B.won[t]==1).all() for t in ts)),sat=int(any(B.void[t].max()>0 for t in ts))))
    return r
if __name__=='__main__':
    with Pool(4) as P:R=pd.DataFrame(sum(P.map(go,sorted(O)),[]))
    R.to_pickle('pj.pkl');m=(R.date>='2026-12-10')&(R.date<'2026-12-28')
    for nm,Q in (('seen',R[m]),('unseen',R[~m]),('all',R)):
        print(nm,Q.date.nunique())
        for l in Q.label.unique():
            b=Q[Q.label==l.split()[0]+' today'].set_index('date');g=Q[Q.label==l].set_index('date');a=(g['any']-b['any'])*100;k=(g.risk-b.risk)*100;f=lambda v:f'{v.mean():+.2f} se {v.std()/len(v)**.5:.2f}'
            print(f"  {l:12s} chance {100*g['any'].mean():.1f} ({f(a)}) | no-sitter {100*g.risk.mean():.1f} ({f(k)}) | nights won {g.won.sum()} sat {g.sat.sum()} early tickets {g.early.mean():.1f} changed {(a.abs()>1e-6).sum()} better {(a>1e-6).sum()}")
