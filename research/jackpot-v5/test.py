"""FINAL TEST, written before looking at any result. Nights: Nov 28-Dec 9 (never given to an agent; four stats) and Dec 28-31 (twelve stats).
Main question: does NEW (Novig+Kalshi chance, five tickets chosen together, legs over 1.10 fair value left out) beat BASE at 60 minutes? Everything else is secondary.
Judge: exact chance of at least one winner from closing prices, sitters lose."""
import sys,os,importlib.util,warnings,time;warnings.filterwarnings('ignore')
A='/tmp/claude-0/s/827694363349/scratchpad/sw/agents/';sys.path[:0]=['/tmp/claude-0/s/827694363349/scratchpad/sw',A+'F']
from lib import *;import joint
def mod(k):
    # each agent's folder has its own helper modules with the same names
    for m in ('curve','fast','model','model2','apply','feat','fit','pred','pol','core'):sys.modules.pop(m,None)
    sys.path.insert(0,A+k);s=importlib.util.spec_from_file_location('pick_'+k,A+k+'/pick.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);sys.path.remove(A+k);return m
NK=dict(novig=8,kalshi=3)
def nk(N):
    o=logit(own(N.dec));n=o.copy();d=np.ones(len(o))
    for b,x in NK.items():
        v=N[b].to_numpy(float);m=~np.isnan(v);n[m]+=x*logit(v[m]);d[m]+=x
    has=N.groupby('name').kalshi.transform(lambda x:x.notna().any()).to_numpy();return np.where(N.stat.isin(OLD),sig(n/d),np.nan)*np.where(has,1,.85)
def together(N,p,cap=1.10,mode='free'):
    p=pd.Series(p,N.index).where(N.kalshi.notna()|N.draftkings.notna()|N.novig.notna())
    if cap:p=p.where(p*N.dec<=cap)
    b=tickets(N,p,step=.004);return joint.best_set(N,p,mode,base_t=b,sit=.02) if b else []
def judged(B,T):
    M=B.loc[sorted(set(sum(T,[])))] if T else B[:0];return joint.judge(M.assign(stat=M.stat.where(M.stat.isin(joint.ST),'reb')),T)
def run(a):
    path,which,L=a;out=[];B=pd.read_pickle(path);B=B[(B.start+B.lead>0)&(B.lead<=480)];B.index=np.arange(len(B));d=B.date.iloc[0]
    boards={l:g for l,g in B.groupby('lead')};boards=dict(sorted(boards.items(),reverse=True))
    if L not in boards or boards[L].game.nunique()<3:return out
    early={l:g for l,g in boards.items() if l>=L};N=boards[L]
    F={'BASE':lambda:[(L,t) for t in tickets(N,base(N),step=.004)],'NEW':lambda:[(L,t) for t in together(N,nk(N))],'NEW, no opposite sides':lambda:[(L,t) for t in together(N,nk(N),mode='noopp')],
       'chance only (N+K)':lambda:[(L,t) for t in tickets(N,nk(N),step=.004)],'set only':lambda:[(L,t) for t in together(N,base(N))]}
    for k,l in dict(A='curve',B='timing',C='late news',D='all books model',E='fitted weights',F='set, no cap',H='anchored',I='scratch').items():
        F[k+' '+l]=(lambda k=k:mod(k).pick(early,strict=True) if k=='I' else mod(k).pick(boards if k in 'BC' else early))
    for w in which:
        if w[1]==' ' and not os.path.exists(A+w[0]+'/pick.py'):continue
        try:T=[t for t in F[w]()]
        except Exception as e:print(d,w,repr(e)[:200],flush=True);continue
        T=[list(t[1]) for t in T];q=B.loc[sum(T,[])] if T else B[:0];c,ok=closing(q) if T else (np.array([]),np.array([]))
        alive=[t for t in T if B.void[t].max()==0];two=[t for t in alive if np.prod(B.dec2[t])>=21] # NaN when a price is gone
        out.append(dict(label=w,date=d,lead=L,any=judged(B,T),any2=judged(B,two) if two else 0,risk=joint.judge((lambda M:M.assign(stat=M.stat.where(M.stat.isin(joint.ST),'reb')))(B.loc[sorted(set(sum(T,[])))]),T,void=False,sit=.02) if T else 0,won=int(any((B.won[t]==1).all() for t in T)),n=len(T),void=len(T)-len(alive),hits=int((q.won==1).sum()),exp=float((c*(1-q.void)).sum()),ownexp=float((own(q.dec)*(1-q.void)).sum()) if T else 0,judged=float(ok.mean()) if T else 0,legs=len(q),players=q.name.nunique()))
    return out
def table(r,base='BASE'):
    R=pd.DataFrame(r);P=R.pivot_table(index='date',columns='label',values='any')*100;P2=R.pivot_table(index='date',columns='label',values='any2')*100;o=[]
    for l in R.label.unique():
        g=R[R.label==l];x=P[l]-P[base];y=P2[l]-P2[base];e=x.index<'2026-12-15';o.append(dict(label=l,nights=len(g),chance=P[l].mean(),gain=x.mean(),se=x.std()/len(x)**.5,early=x[e].mean(),late=x[~e].mean(),two_min=y.mean(),se2=y.std()/len(y)**.5,nights_won=g.won.sum(),tickets=g.n.mean(),sit=g.void.sum(),hits=g.hits.sum(),closing=g.exp.sum(),own=g.ownexp.sum(),judged=g.judged.mean(),players=g.players.mean()))
    return pd.DataFrame(o).round(2)
if __name__=='__main__':
    from multiprocessing import Pool
    import glob
    tag,L=sys.argv[1],int(sys.argv[2]);which=sys.argv[3].split('|');fs=sorted(glob.glob(sys.argv[4]))
    with Pool(int(sys.argv[5]) if len(sys.argv)>5 else 3) as P:r=sum(P.imap_unordered(run,[(f,which,L) for f in fs]),[])
    pd.DataFrame(r).to_pickle(f'/tmp/claude-0/s/827694363349/scratchpad/final/r_{tag}_{L}.pkl');pd.set_option('display.width',260);print(table(r).to_string())
