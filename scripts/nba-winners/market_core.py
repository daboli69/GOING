import numpy as np, pandas as pd
T=['ATL','BKN','BOS','CHA','CHI','CLE','DAL','DEN','DET','GS','HOU','IND','LAC','LAL','MEM','MIA','MIL','MIN','NO','NY','OKC','ORL','PHI','PHX','POR','SA','SAC','TOR','UTAH','WSH']
def load(d):
    g=pd.read_csv(d+'/games.csv').sort_values(['date','game_id'],kind='stable').reset_index(drop=True)
    al={'UTA':'UTAH','WAS':'WSH','GSW':'GS','NOP':'NO','NYK':'NY','SAS':'SA','PHO':'PHX','BRK':'BKN','CHO':'CHA'}
    g['home']=g.home.replace(al);g['away']=g.away.replace(al)
    for c in('home_score','away_score','home_spread_close','total_close'): g[c]=pd.to_numeric(g[c],errors='coerce')
    return g
def prep(g):
    """schedule features only (dates, places)"""
    ix={t:i for i,t in enumerate(T)}
    d=pd.to_datetime(g.date).values.astype('datetime64[D]').astype(int)
    h=np.array([ix[x] for x in g.home]);a=np.array([ix[x] for x in g.away]);s=g.season.values
    n=len(g); hist={i:[] for i in range(30)}
    R=np.zeros((n,2));N4=np.zeros((n,2));N7=np.zeros((n,2));PH=np.zeros((n,2));GN=np.zeros((n,2));prevh=np.zeros((n,2))
    cur=None
    for k in range(n):
        if s[k]!=cur: hist={i:[] for i in range(30)};cur=s[k]
        for j,t in enumerate((h[k],a[k])):
            H=hist[t]; GN[k,j]=len(H)
            R[k,j]=min(d[k]-H[-1][0],8) if H else 8
            N4[k,j]=sum(d[k]-x[0]<=3 for x in H[-4:])
            N7[k,j]=sum(d[k]-x[0]<=6 for x in H[-5:])
            PH[k,j]=H[-1][1] if H else 1
        hist[h[k]].append((d[k],1));hist[a[k]].append((d[k],0))
    return dict(d=d,h=h,a=a,s=s,R=R,N4=N4,N7=N7,PH=PH,GN=GN)
FN=['hca','b2b_h','b2b_a','three4_h','three4_a','rest3_d','alt','nofans']
def xmat(p):
    R=p['R'];n=len(R)
    X=np.zeros((n,len(FN)))
    X[:,0]=1;X[:,1]=R[:,0]==1;X[:,2]=-1.*(R[:,1]==1)
    X[:,3]=(p['N4'][:,0]>=2);X[:,4]=-1.*(p['N4'][:,1]>=2)
    X[:,5]=(R[:,0]>=3)*1.-(R[:,1]>=3)
    X[:,6]=np.isin(p['h'],[7,28])
    X[:,7]=p['s']==2021
    return X
# default hyperparameters: sds
P0=dict(qs=.35,qd=.0,qt=1.6,phi=.8,rl=1.5,rm=13.,g=0.,cap=30.,carry=.8,qoff=3.,qh=.02,jump=0.,thr=9.,x0=5.)
def kf(g,p,par,X=None,upto=None):
    P=dict(P0);P.update(par)
    if X is None:X=xmat(p)
    n=len(g);nx=X.shape[1];S=60+nx
    L=-g.home_spread_close.values.astype(float);M=(g.home_score-g.away_score).values.astype(float)
    h,a,d,s=p['h'],p['a'],p['d'],p['s']
    x=np.zeros(S);C=np.zeros((S,S));I=np.arange(S)
    C[range(30),range(30)]=P['x0']**2;C[range(30,60),range(30,60)]=2.
    x[60]=2.5;C[I[60:],I[60:]]=1.
    out=np.zeros((n,7));last=np.zeros(30);k=0;cs=s[0] if n else 0
    phi=P['phi'];qs,qt,qd=P['qs']**2,P['qt']**2,P['qd']**2;rl,rm=P['rl']**2,P['rm']**2
    lastd=d.copy()*0; ld=np.full(30,d[0] if n else 0)
    while k<n:
        e=k
        while e<n and d[e]==d[k]: e+=1
        if s[k]!=cs:
            cs=s[k];c=P['carry']
            A=np.ones(S);A[:30]=c;A[30:60]=0.;x*=A;C*=A[:,None]*A[None,:]
            C[I[:30],I[:30]]+=P['qoff']**2;C[I[30:60],I[30:60]]+=1.;C[I[60:],I[60:]]+=.02
            ld[:]=d[k]
        tm=np.concatenate([h[k:e],a[k:e]])
        A=np.ones(S);A[30+tm]=phi;x*=A;C*=A[:,None]*A[None,:]
        C[tm,tm]+=qs+qd*np.minimum(d[k]-ld[tm],10);C[30+tm,30+tm]+=qt;ld[tm]=d[k]
        C[60,60]+=P['qh']**2*(1 if e>k else 0)
        for i in range(k,e):   # predictions first, whole date
            hh,aa=h[i],a[i];xx=X[i]
            sl=x[hh]-x[aa];tr=x[30+hh]-x[30+aa];hc=xx@x[60:]
            H=np.zeros(S);H[hh]=H[30+hh]=1;H[aa]=H[30+aa]=-1;H[60:]=xx
            out[i,:5]=sl+tr+hc,sl,tr,hc,H@C@H
        for i in range(k,e):   # then learn from this date
            hh,aa=h[i],a[i]
            H=np.zeros(S);H[hh]=H[30+hh]=1;H[aa]=H[30+aa]=-1;H[60:]=X[i]
            if np.isnan(L[i]): continue      # no line on file: nothing to learn
            v=L[i]-H@x;CH=C@H;V=H@CH
            if P['jump'] and abs(v)>P['thr']*.5:
                b=P['jump']*(abs(v)-P['thr']*.5)**2
                C[30+hh,30+hh]+=b;C[30+aa,30+aa]+=b;CH=C@H;V=H@CH
            K=CH/(V+rl);x+=K*v;C-=np.outer(K,CH)
            if np.isnan(M[i]): continue
            u=np.clip(M[i]-L[i],-P['cap'],P['cap'])
            if P['g']: x[hh]+=P['g']*u;x[aa]-=P['g']*u
            if P['rm']<90:
                v=np.clip(M[i]-H@x,-P['cap'],P['cap']);CH=C@H;V=H@CH;K=CH/(V+rm);x+=K*v;C-=np.outer(K,CH)
        k=e
    return out
