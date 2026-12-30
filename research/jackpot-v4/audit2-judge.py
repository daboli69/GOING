# Run once per frozen method on the held-back nights. python3 judge.py a b c d
import sys,os,importlib.util,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
F='/tmp/claude-0/s/827694363349/scratchpad/f4/';sys.path.insert(0,F);import lib
HIDE=['value','void','won','fair_close','kalshi_mid_close','price_close']
B=lib.board('held.csv.gz');B=B[(B.real==0)|(B.price_age_min<=90)].copy();B['closep']=lib.close(B)
def load(k):
    if k=='now':
        class M:chance=staticmethod(lambda N:lib.current(N));pick=staticmethod(lambda N:lib.tickets(N,lib.current(N)))
        return M
    os.chdir(F+k);sys.path.insert(0,F+k);s=importlib.util.spec_from_file_location('pick_'+k,F+k+'/pick.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
def job(x):
    k,d,seed=x;N=B[B.date==d]
    if seed:
        r=np.random.default_rng(seed);ids=N.athlete_id.unique();N=N[N.athlete_id.isin(r.choice(ids,max(8,int(len(ids)*.7)),replace=False))]
    M=load(k);n=N.drop(columns=[c for c in HIDE+['closep'] if c in N]);out=[];p=pd.Series(np.asarray(M.chance(n.copy()),float),n.index);cur=pd.Series(lib.current(n),n.index)
    for t in M.pick(n.copy()):
        q=B.loc[t];bad=q.decimal.prod()<20.999 or len(t)<3 or q.athlete_id.duplicated().any()
        out.append(dict(m=k,date=d,seed=seed,real=q.real.min(),n=len(t),bad=bad,void=q.void.max(),c=q.closep.prod(),said=p[t].prod(),now=cur[t].prod(),won=q.won.min()*(1-q.void.max()),lh=q.won[q.void==0].sum(),lp=q.closep[q.void==0].sum(),same=q.game.duplicated().any()))
    ll=None
    if not seed:
        ok=p.notna()&p.between(.001,.999)&(N.void==0);w=N.won[ok];L=lambda z:-(w*np.log(z)+(1-w)*np.log(1-z)).mean();ll=dict(m=k,date=d,real=N.real.max(),n=ok.sum(),ll=L(p[ok]),now=L(cur[ok].clip(.001,.999)))
    return out,ll
if __name__=='__main__':
    K=['now']+sys.argv[1:];X=[(k,d,s) for k in K for s in range(6) for d in sorted(B.date.unique())]
    with ProcessPoolExecutor(4) as e:Z=list(e.map(job,X,chunksize=4))
    R=pd.DataFrame(sum((z[0] for z in Z),[]));R.to_csv('/tmp/claude-0/s/827694363349/scratchpad/f4_judge/res.csv',index=False)
    for real in (1,0):
        for o in (True,False):
            Q=R[(R.real==real)&((R.seed==0)==o)];g=Q.groupby('m',sort=False);T=g.agg(k=('c','size'),legs=('n','mean'),bad=('bad','sum'),same=('same','mean'),sat=('void','mean'),said=('said','mean'),c=('c','mean'),won=('won','mean'));T['legs/close']=g.lh.sum()/g.lp.sum()
            nt=Q.groupby(['m','seed','date']).c.agg(lambda c:1-(1-c).prod()).reset_index();T['night']=nt.groupby('m').c.mean();u=nt.groupby(['m','date']).c.mean().unstack(0);z=u.sub(u['now'],axis=0);T['gain']=z.mean();T['se']=z.std()/len(z)**.5;T['better']=(z>0).sum().astype(str)+'/'+str(len(z))
            print('REAL PRICES' if real else 'ESTIMATED','whole board' if o else 'resampled');print(T.round(4).to_string())
    L=pd.DataFrame([z[1] for z in Z if z[1]]);L['d']=L.ll-L.now;print(L.groupby(['real','m']).agg(n=('n','sum'),ll=('ll','mean'),vs_now=('d','mean'),se=('d',lambda x:x.std()/len(x)**.5)).round(5))
