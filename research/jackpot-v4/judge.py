import sys,importlib.util,numpy as np,pandas as pd,warnings;warnings.filterwarnings('ignore')
from concurrent.futures import ProcessPoolExecutor
S='/tmp/claude-0/s/827694363349/scratchpad/fj/';sys.path.insert(0,S)
import lib
def load(a):
    sys.path.insert(0,S+a);s=importlib.util.spec_from_file_location('pick_'+a,S+a+'/pick.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
B=lib.board('legs2.csv.gz').sort_values(['date','game']).reset_index(drop=True)
B['close']=B.kalshi_mid_close.fillna(B.kalshi_mid).fillna(B.fair_close).fillna(B.fair).fillna(B.own_chance)
HIDE=['value','void','won','close','missed_last','rest2']
def job(x):
    d,seed=x;A,b,C=load('a'),load('b'),load('c');N=B[B.date==d]
    if seed:
        r=np.random.default_rng(seed);ids=N.athlete_id.unique();N=N[N.athlete_id.isin(r.choice(ids,int(len(ids)*.65),replace=False))]
    n=N.drop(columns=[c for c in N if c in HIDE or c.endswith('_close')]);out=[]
    M={'price only, +2200':lambda:lib.tickets(n,n.chance),'today, +2200':lambda:lib.tickets(n,lib.today(n)),'today, +2000':lambda:lib.tickets(n,lib.today(n),target=21.,step=.005),
       'A legs':lambda:A.pick(n.copy()),'B tickets':lambda:b.pick(n.copy()),'C backwards':lambda:C.pick(n.copy()),'C + missed last game':lambda:C.pick(n.copy(),N.missed_last.to_numpy())}
    for k,f in M.items():
        for t in f():
            q=B.loc[t];assert len(t)>=3 and q.decimal.prod()>=20.999,(k,q.decimal.prod())
            out.append(dict(m=k,date=d,seed=seed,n=len(t),dec=q.decimal.prod(),close=q.close.prod(),c=q.close.prod()*(1-q.void.max()),won=q.won.min(),void=q.void.max(),lh=q.won[q.void==0].sum(),lp=q.close[q.void==0].sum(),sg=int(q.game.duplicated().any()),h=q.won.sum()==len(t)-1))
    return out
if __name__=='__main__':
    days=sorted(B.date.unique());J=[(d,s) for s in range(0,13) for d in days]
    with ProcessPoolExecutor(4) as e:R=pd.DataFrame(sum(e.map(job,J),[]))
    R.to_csv('judged.csv',index=False)
    for nm,Q in(('REAL BOARDS',R[R.seed==0]),('RESAMPLED',R[R.seed>0])):
        print(nm);g=Q.groupby('m',sort=False);T=g.agg(tickets=('c','size'),legs=('n','mean'),odds=('dec','mean'),sat=('void','mean'),chance=('close','mean'),after_sits=('c','mean'),won=('won','mean'),wins=('won','sum'),one_short=('h','sum'));T['leg_ratio']=g.lh.sum()/g.lp.sum()
        nt=Q.groupby(['m','seed','date'],sort=False).agg(any=('c',lambda c:1-(1-c).prod()),hit=('won','max')).reset_index();T['night']=nt.groupby('m')['any'].mean();T['night_hit']=nt.groupby('m').hit.mean();print(T.round(3).to_string())
        p=nt.groupby(['m','date'])['any'].mean().unstack(0);b=p['today, +2200'];print('nights better than today:',{c:f"{(p[c]>b).sum()}/{len(p)} {(p[c]-b).mean():+.3f} se {(p[c]-b).std()/len(p)**.5:.3f}" for c in p})
