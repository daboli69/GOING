"""Shared pieces of GOING's NFL winner methods: games, and a rating filter that learns week by week."""
import numpy as np,pandas as pd
T=['ARI','ATL','BAL','BUF','CAR','CHI','CIN','CLE','DAL','DEN','DET','GB','HOU','IND','JAX','KC','LA','LAC','LV','MIA','MIN','NE','NO','NYG','NYJ','PHI','PIT','SEA','SF','TB','TEN','WAS']
OLD={'OAK':'LV','SD':'LAC','STL':'LA','LAR':'LA','WSH':'WAS','JAC':'JAX','ARZ':'ARI','BLT':'BAL','CLV':'CLE','HST':'HOU','SL':'LA'}
IX={t:i for i,t in enumerate(T)}
FIRST=2012
def games(d):
    g=pd.read_csv(d+'/games.csv',low_memory=False);g=g[g.season>=FIRST].copy()
    for s in('home','away'):g[s]=g[s+'_team'].replace(OLD)
    g=g.sort_values(['season','week','gameday','game_id'],kind='stable').reset_index(drop=True)
    g['y']=np.where(g.result.isna()|(g.result==0),np.nan,(g.result>0)*1.);g['w']=(g.season-FIRST)*30+g.week
    r=(g.home_rest.clip(4,14)-g.away_rest.clip(4,14));g['bye']=(g.home_rest>=13)*1.-(g.away_rest>=13)*1.;g['short']=(g.home_rest<=5)*1.-(g.away_rest<=5)*1.
    g['site']=(g.location!='Neutral')*1.
    return g
def rate(g,obs,par):
    """Team ratings in points. obs: list of (value, noise sd) seen after each game, NaN where there is none.
    A slow and a passing part for each team, home field, bye and short week. Returns the forecast made before each week."""
    P=dict(q=.6,qt=0.,phi=.6,carry=.6,off=3.,x0=5.,hca=2.,qh=.05,cap=28.);P.update(par)
    n=len(T);S=2*n+3;x=np.zeros(S);C=np.diag(np.r_[np.full(n,P['x0']**2),np.full(n,.01),1.,1.,1.]);x[2*n:]=P['hca'],1.,-1.;I=np.arange(S)
    h=g.home.map(IX).values;a=g.away.map(IX).values;s=g.season.values;w=g.w.values;Z=g[['site','bye','short']].values;out=np.zeros(len(g));V=out.copy();k=0;cs=s[0]
    while k<len(g):
        e=k
        while e<len(g) and w[e]==w[k]:e+=1
        if s[k]!=cs:
            cs=s[k];A=np.ones(S);A[:n]=P['carry'];A[n:2*n]=0;x*=A;C*=np.outer(A,A);C[I[:n],I[:n]]+=P['off']**2
        A=np.ones(S);A[n:2*n]=P['phi'];x*=A;C*=np.outer(A,A);C[I[:n],I[:n]]+=P['q']**2;C[I[n:2*n],I[n:2*n]]+=P['qt']**2+1e-6;C[2*n,2*n]+=P['qh']**2
        X=np.zeros((e-k,S));r=np.arange(e-k);X[r,h[k:e]]=X[r,n+h[k:e]]=1;X[r,a[k:e]]=X[r,n+a[k:e]]=-1;X[:,2*n:]=Z[k:e]
        out[k:e]=X@x;V[k:e]=np.einsum('ij,jk,ik->i',X,C,X)
        for i in range(k,e):
            H=X[i-k]
            for y,sd in obs:
                if not np.isfinite(y[i]):continue
                v=y[i]-H@x;v=P['cap']*np.tanh(v/P['cap']);CH=C@H;K=CH/(H@CH+sd**2);x=x+K*v;C=C-np.outer(K,CH)
        k=e
    return out,V
ex=lambda z:1/(1+np.exp(-z));clip=lambda p:np.clip(p,.02,.98);lo=lambda p:np.log(clip(p)/(1-clip(p)))
def LL(y,p):p=clip(p);return -(y*np.log(p)+(1-y)*np.log(1-p))
def logit_fit(X,y,l2=1e-6):
    b=np.zeros(X.shape[1])
    for _ in range(30):
        p=ex(X@b);b=b+np.linalg.solve(X.T@(X*(p*(1-p))[:,None])+l2*np.eye(len(b)),X.T@(y-p)-l2*b)
    return b
