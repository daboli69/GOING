"""Players method, step 2: what each player is worth, learned week by week from game margins of earlier weeks."""
import numpy as np,pandas as pd
from core import *
GS=['OL','RB','WR','TE','DL','LB','DB']
def qbtable(q,ro,par):
    """value per dropback before each week: expected points per play, pulled towards a newcomer of his draft place"""
    q=q.copy();q['w']=(q.season-FIRST)*30+q.week;q['n']=q.attempts.fillna(0)+q.sacks_suffered.fillna(0)+q.carries.fillna(0);q['e']=q.passing_epa.fillna(0)+q.rushing_epa.fillna(0)
    q=q[q.n>0].groupby(['player_id','w'])[['n','e']].sum().reset_index();H={i:(d.w.values,d.n.values,d.e.values) for i,d in q.groupby('player_id')}
    dr=ro.groupby('id').draft_number.min().to_dict()
    lg=q.groupby('w')[['n','e']].sum().rolling(34,min_periods=1).sum();lgw=lg.index.values;lgv=(lg.e/lg.n).values
    def val(i,w):
        k=np.searchsorted(lgw,w)-1;base=lgv[k] if k>=0 else 0.
        d=dr.get(i,np.nan);pr=par['new']+(par['top'] if d<=40 else 0)
        if i not in H:return pr,0.
        W,N,E=H[i];m=W<w
        if not m.any():return pr,0.
        z=.5**((w-W[m])/par['qhl']);n=(z*N[m]).sum();return (z*(E[m]-base*N[m])).sum()/(n+par['qn'])+pr*par['qn']/(n+par['qn']),n
    return val
Q0=dict(qhl=40.,qn=200.,new=-.08,top=.05)
P0=dict(tq=2.,tp=1.2,sg=12.,hl=30.,win=90,sq=15.,sm=1.,cap=28.)
def design(g,r,q,qro,par,qid=('home_qb_id','away_qb_id')):
    """shared inputs and player rows of every game"""
    val=qbtable(q,qro,par);n=len(g);r=r[(r.grp!='QB')];o=r.out.where(r.season>=2016,r.report_status.isin(['Out','Doubtful'])).values.astype(bool)
    gi=pd.Series(np.arange(n),g.game_id);G=gi[r.game_id].values;sd=r.side.values;sh=r.share.values
    pid,ids=pd.factorize(r.id);F=np.zeros((n,4+2*len(GS)));F[:,0]=g.site;F[:,1]=g.bye;F[:,2]=g.short
    qh=[val(i,w)[0] for i,w in zip(g[qid[0]],g.w)];qa=[val(i,w)[0] for i,w in zip(g[qid[1]],g.w)];F[:,3]=(np.array(qh)-np.array(qa))*35
    for j,k in enumerate(GS):
        m=(r.grp==k).values;np.add.at(F[:,4+j],G[m&o],(sd*sh)[m&o]);dn=np.where(r.draft_number<=40,1.,0.)
        np.add.at(F[:,4+len(GS)+j],G[m&~o],(sd*sh*dn)[m&~o])
    a=~o;qs=pd.concat([g[qid[0]],g[qid[1]]]);qc,_=pd.factorize(qs)
    return F,(G[a],pid[a],(sd*sh)[a],len(ids)),(qc[:n],qc[n:],qc.max()+1)
def run(g,X,par,start=2015):
    P={**P0,**par};F,(G,pi,v,np_),(qh,qa,nq)=X;n=len(g);M=g.result.values.astype(float);w=g.w.values;out=np.full(n,np.nan)
    pv=np.r_[4.,1.,1.,P['sq']**2/225,np.full(len(GS),P['sm']**2),np.full(len(GS),(P['sm']*.5)**2)];m0=np.r_[2.,1.,-1.,1.,np.full(2*len(GS),0.)]
    order=np.argsort(G,kind='stable');G,pi,v=G[order],pi[order],v[order];st=np.searchsorted(G,np.arange(n+1))
    base=F@m0
    for W in np.unique(w[g.season.values>=start]):
        te=np.flatnonzero(w==W);tr=np.flatnonzero((w<W)&(w>=W-P['win'])&np.isfinite(M));al=np.r_[tr,te];N=len(al)
        S=np.zeros((N,np_),np.float32)
        for a,i in enumerate(al):np.add.at(S[a],pi[st[i]:st[i+1]],v[st[i]:st[i+1]])
        S=S[:,np.any(S[:len(tr)]!=0,0)];Q=np.zeros((N,nq));Q[np.arange(N),qh[al]]+=1;Q[np.arange(N),qa[al]]-=1
        K=(F[al]*pv)@F[al].T+P['tp']**2*(S@S.T)+P['tq']**2*(Q@Q.T);k=len(tr);A=K[:k,:k]+np.diag(P['sg']**2*2**((W-w[tr])/P['hl']))
        y=P['cap']*np.tanh((M[tr]-base[tr])/P['cap']);out[te]=base[te]+K[k:,:k]@np.linalg.solve(A,y)
    return out
