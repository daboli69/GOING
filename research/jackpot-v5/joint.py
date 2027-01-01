"""Exact chance that at least one of several dependent tickets wins, and a search for the set of five that maximises it.
Players are independent of each other (checked separately in sim()); one player's stats follow a Gaussian copula with box-score correlations.
union = inclusion-exclusion over the 31 subsets; P(all tickets in S win) = product over players of P(all his legs in S)."""
import sys,os;sys.path.insert(0,'/tmp/claude-0/s/827694363349/scratchpad/sw')
from lib import *
from itertools import combinations
from scipy.stats import norm,qmc
H=os.path.dirname(os.path.abspath(__file__));SAME,TEAM,OPP=pd.read_pickle(H+'/corr.pkl');ST=list(SAME.columns);M=8192
_w,_v=np.linalg.eigh(SAME.to_numpy());_L=_v*np.sqrt(np.clip(_w,0,None))
_z=norm.ppf(np.clip(qmc.Sobol(8,seed=1).random(M),1e-9,1-1e-9))@_L.T
U=(np.argsort(np.argsort(_z,0),0)+.5)/M                        # uniform marginals, one column per stat
PART={'pra':('pts','reb','ast','pr','pa','ra','tpm'),'pr':('pts','reb','tpm'),'pa':('pts','ast','tpm'),'ra':('reb','ast'),'pts':('tpm',)}
class Legs:
    def __init__(s,N,p,sit=0.):
        s.sit=sit
        s.idx=N.index.to_numpy();s.p=np.asarray(p,float);s.ld=np.log(N.dec.to_numpy(float));s.game=pd.factorize(N.game)[0];s.pl=pd.factorize(N.name)[0]
        s.stat=N.stat.to_numpy();s.over=(N.side=='Over').to_numpy();s.line=N.line.to_numpy(float);s.n=len(N)
        k=np.array([ST.index(x) for x in s.stat]);s.m=np.where(s.over[None],U[:,k]>1-s.p,U[:,k]<s.p).T
        s.q=s.p*(1-sit);s.by={q:np.flatnonzero(s.pl==q) for q in np.unique(s.pl)}
    def excl(s,a,b):
        """True when legs a and b of one player can never both win."""
        if s.over[a]==s.over[b]:return False
        o,u=(a,b) if s.over[a] else (b,a)
        return s.line[o]>=s.line[u] and (s.stat[o]==s.stat[u] or s.stat[o] in PART.get(s.stat[u],()))
    def both(s,L):
        """P(all legs in L, one player)."""
        L=list(L)
        if len(L)==1:return s.q[L[0]]
        return (1-s.sit)*s._both(L)
    def _both(s,L):
        if any(s.excl(a,b) for a,b in combinations(L,2)):return 0.
        if len({s.stat[i] for i in L})==1:
            lo=max([1-s.p[i] for i in L if s.over[i]],default=0);hi=min([s.p[i] for i in L if not s.over[i]],default=1);return max(0.,hi-lo)
        return s.m[L].all(0).mean()
    def prob(s,legs):
        d={}
        for i in set(legs):d.setdefault(s.pl[i],[]).append(i)
        return float(np.prod([s.both(L) for L in d.values()])) if d else 1.
    def union(s,T):
        return sum((-1)**(k+1)*s.prob(sum(map(list,c),[])) for k in range(1,len(T)+1) for c in combinations(T,k))
    def given(s,legs):
        """P(leg j | all of legs) for every j, times P(legs)."""
        d={}
        for i in set(legs):d.setdefault(s.pl[i],[]).append(i)
        f=s.q.copy();P=1.
        for q,L in d.items():
            a=s.both(L);P*=a
            if a<=0:return 0.,f
            for j in s.by[q]:f[j]=a/a if j in L else s.both(L+[j])/a
        return P,f
def improve(G,T,k,mode,pen=None,lt=math.log(21),max_legs=6):
    """Best replacement of up to three legs by one or two in ticket k, the other tickets fixed."""
    O=[t for i,t in enumerate(T) if i!=k];W=[1.];F=[G.q]
    for r in range(1,len(O)+1 if pen is None else 2):
        for c in combinations(O,r):
            P,f=G.given(sum(map(list,c),[]))
            if P>0:W.append((-1)**r*P*(pen or 1));F.append(f)
    W=np.array(W);F=np.array(F);used=sum(map(list,O),[]);ok=np.ones(G.n,bool)
    if mode=='apart':ok&=~np.isin(G.pl,G.pl[used])
    if mode=='noopp':
        for i in used:ok&=~((G.pl==G.pl[i])&(G.over!=G.over[i]))
    val=lambda t:float((W*F[:,t].prod(1)).sum());t=list(T[k]);bv=val(t) if ok[t].all() else -9;bt=t
    for r in range(1,min(4,len(t)+1)):
        for rem in combinations(range(len(t)),r):
            R=[x for i,x in enumerate(t) if i not in rem]
            if R and not ok[R].all():continue
            c=np.flatnonzero(ok&~np.isin(G.game,G.game[R]));w=W*F[:,R].prod(1) if R else W;need=lt-G.ld[R].sum()-1e-9;A=F[:,c]
            if 3<=len(R)+1<=max_legs:
                v=np.where(G.ld[c]>=need,w@A,-9)
                if len(v) and v.max()>bv+1e-9:bv=v.max();bt=R+[c[v.argmax()]]
            if 3<=len(R)+2<=max_legs and len(c):
                v=(A.T*w)@A;ld=G.ld[c];g=G.game[c];v[(ld[:,None]+ld[None]<need)|(g[:,None]==g[None])]=-9;i=v.argmax()
                if v.flat[i]>bv+1e-9:bv=v.flat[i];a,b=divmod(i,len(c));bt=R+[c[a],c[b]]
    return bt,bv
def climb(G,T,mode,pen=None,sweeps=12):
    T=[list(t) for t in T]
    for _ in range(sweeps):
        ch=False
        for k in range(len(T)):
            t,_v=improve(G,T,k,mode,pen)
            if set(t)!=set(T[k]):T[k]=t;ch=True
        if not ch:break
    return T
def pool(N,p,base_t,n=200,pairs=40):
    N=N.assign(p=p);N=N[N.p.between(.03,.97)&N.dec.between(1.25,5)&N.stat.isin(ST)]
    lam=-np.log(max(N.p[t].prod() for t in base_t))/math.log(21);N['s']=np.log(N.p)+lam*np.log(N.dec)
    keep=set(sum(base_t,[]))|set(N.sort_values('s').index[-n:])
    un=N[N.side=='Under'].sort_values('s').index[-pairs:];ov=N[N.side=='Over'];K=ov.groupby(['name','stat']).groups
    top=N.loc[sorted(keep)];
    for i in un:
        r=N.loc[i];g=K.get((r['name'],r.stat))
        if g is not None:
            q=ov.loc[g];q=q[q.line>=r.line]
            if len(q):keep|={i,q.s.idxmax()}
    U_=N[N.side=='Under'];KU=U_.groupby(['name','stat']).groups
    for i in top[top.side=='Over'].index:
        r=N.loc[i];g=KU.get((r['name'],r.stat))
        if g is not None:
            q=U_.loc[g];q=q[q.line<=r.line]
            if len(q):keep.add(q.s.idxmax())
    return N.loc[sorted(keep)]
def best_set(N,p,mode='free',starts=4,seed=0,pen=None,base_t=None,sit=0.):
    """mode apart = no player on two tickets; noopp = players may repeat, never on opposite sides; free = anything."""
    b=base_t or tickets(N,p)
    if len(b)<1:return []
    Q=pool(N,pd.Series(np.asarray(p,float),N.index),b);G=Legs(Q,Q.p,sit);at={x:i for i,x in enumerate(G.idx)};b=[[at[i] for i in t] for t in b]
    while len(b)<5:b.append(list(b[0]))
    rng=np.random.default_rng(seed);S=[b]
    if mode!='apart':S.append([b[0]]*5)
    while len(S)<starts:
        T=[]
        while len(T)<5:
            t=list(rng.choice(G.n,4,replace=False))
            if len(set(G.game[t]))==4 and G.ld[t].sum()>=math.log(21) and (mode!='apart' or not set(G.pl[t])&set(G.pl[sum(T,[])].tolist() if T else [])):T.append(t)
            elif len(set(G.game))<4:
                t=t[:3]
                if len(set(G.game[t]))==3 and G.ld[t].sum()>=math.log(21):T.append(t)
        S.append(T)
    R=[climb(G,T,mode,pen) for T in S]
    obj=lambda T:G.union(T) if pen is None else sum(G.prob(t) for t in T)-pen*sum(G.prob(a+c) for a,c in combinations(T,2))
    T=max(R,key=obj);return [[G.idx[i] for i in t] for t in T]
def judge(N,T,void=True,sit=0.):
    """Chance of at least one winner by closing prices, exact for dependent tickets; a leg whose player sat never wins."""
    T=[t for t in T if not (void and N.void[t].max()>0)]
    if not T:return 0.
    i=sorted(set(sum(T,[])));Q=N.loc[i];G=Legs(Q,closing(Q)[0],sit);at={x:k for k,x in enumerate(i)};return G.union([[at[x] for x in t] for t in T])
def sim(N,T,p,n=400000,seed=0,cross=True,team=None):
    """Same chance by simulation; cross adds box-score correlation between players of one game (team: name -> team, else the milder opponent figures)."""
    i=sorted(set(sum(T,[])));Q=N.loc[i];p=np.asarray(p,float);rng=np.random.default_rng(seed);W=np.ones((len(T),n),bool)
    at={x:k for k,x in enumerate(i)}
    for g,G in Q.groupby('game'):
        v=list(dict.fromkeys(zip(G.name,G.stat)));m=len(v);C=np.eye(m)
        for a in range(m):
            for b in range(m):
                if a!=b:
                    same=v[a][0]==v[b][0];mate=team and team.get(v[a][0])==team.get(v[b][0])
                    C[a,b]=(SAME if same else TEAM if mate else OPP).loc[v[a][1],v[b][1]]*(1 if same or cross else 0)
        w,V=np.linalg.eigh(C);z=rng.standard_normal((n,m))@(V*np.sqrt(np.clip(w,0,None))).T;z=norm.cdf(z/np.sqrt((V**2*np.clip(w,0,None)).sum(1)))
        for x in G.index:
            r=Q.loc[x];u=z[:,v.index((r['name'],r.stat))];h=u>1-p[at[x]] if r.side=='Over' else u<p[at[x]]
            for k,t in enumerate(T):
                if x in t:W[k]&=h
    return W.any(0).mean(),W.mean(1)
