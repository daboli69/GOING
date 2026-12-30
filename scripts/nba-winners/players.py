"""Winner forecasts from players only.   python3 predict.py DATA_DIR OUT.csv [morning]

A team is the sum of its available players: projected minutes x value per minute. Value = box-score value (weights
learned on game margins) + a personal correction learned from the margins of the games he played in.
Default: regulars and starters are in or out as announced before tip-off. "morning": available = everyone who played in
one of the team's last two games. No betting line is read anywhere.
Season s <= CUT is forecast with fits on seasons before s; later seasons with fits on seasons up to CUT (2024) only."""
import os
os.environ.setdefault('OMP_NUM_THREADS','1');os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import sys, numpy as np, pandas as pd
from scipy.optimize import minimize
from sklearn.ensemble import HistGradientBoostingRegressor
CUT=int(os.environ.get('CUT',2024))   # only changed for rehearsals of the frozen state
K=600.; WSD=.5; TAU=1.4; KEEP=.8; S2=150.; LUCK3=.2

ST=['points','field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted',
 'free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','assists','steals','blocks','turnovers','fouls']
SH=['pts','fgm','fga','tpm','tpa','ftm','fta','orb','drb','ast','stl','blk','tov','pf']
HL=[60.,250.,900.]      # half-lives in days for the box-score rates
BREAK=60                # the summer counts as at most this many days of ageing (rates)
POS={'PG':0,'SG':0,'G':0,'SF':1,'PF':1,'F':1,'C':2}
def load(d):
    g=pd.read_csv(d+'/games.csv').sort_values(['date','game_id'],kind='stable').reset_index(drop=True)
    p=pd.read_csv(d+'/players.csv',dtype=str,keep_default_na=False)
    p=p[pd.to_numeric(p.game_id,errors='coerce').notna()].copy(); p['game_id']=p.game_id.astype(np.int64)
    p['m']=pd.to_numeric(p.minutes,errors='coerce').fillna(0.)
    p=p[(p.m>0)&p.game_id.isin(g.game_id)].copy()
    for s in ST: p[s]=pd.to_numeric(p[s],errors='coerce').fillna(0.)
    p=p.drop_duplicates(['game_id','athlete_id'])
    return g,p
REG=12
MF=['mfast','mslow','mseas','mlast','mprev','stema','share','gps','gpc','missed','days','newteam','sumA','gap','posgap','rank','b2b','teamg']
def build(g,p):
    """one pass by date; everything written for a date is computed before that date's results are used"""
    pids,pi=np.unique(p.athlete_id.values,return_inverse=True); n=len(pids)
    o=np.argsort(p.game_date.values.astype(str),kind='stable')[::-1]   # position as first listed
    pos=np.ones(n,int); pos[pi[o]]=[POS.get(x,1) for x in p.athlete_position_abbreviation.values[o]]
    base=pd.Timestamp('2018-01-01')
    gd=(pd.to_datetime(g.date)-base).dt.days.values
    gi={x:i for i,x in enumerate(g.game_id.values)}
    p=p.assign(pi=pi,gi=p.game_id.map(gi).values,side=np.where(p.home_away=='home',0,1))
    p=p.sort_values(['gi','side','athlete_id'],kind='stable')
    key=p.gi.values*2+p.side.values
    st=np.searchsorted(key,np.arange(2*len(g)+1))
    P=p.pi.values; X=p[ST].values.astype(float); Mi=p.m.values.astype(float); Sr=(p.starter.str.lower()=='true').values.astype(float)
    teams={t:i for i,t in enumerate(sorted(set(g.home)|set(g.away)))}
    # state
    nh=len(HL); S=np.zeros((nh,n,len(ST))); M=np.zeros((nh,n)); ld=np.full(n,-9999)
    ef=np.zeros(n);ew=np.zeros(n);sf=np.zeros(n);sw=np.zeros(n); mlast=np.zeros(n); se=np.zeros(n)
    ssm=np.zeros(n);gps=np.zeros(n);gpc=np.zeros(n);mprev=np.full(n,-1.);share=np.zeros(n)
    team=np.full(n,-1); lastTG=np.full(n,-1); pseason=np.zeros(n,int)
    TG=np.zeros(len(teams),int); tday=np.full(len(teams),-9999); tsg=np.zeros(len(teams),int); tseason=np.zeros(len(teams),int)
    LS=np.zeros(len(ST));LM=1e-9
    out={0:[],1:[],2:[]}; rest=np.zeros((len(g),2))
    seas=g.season.values; H=g.home.values; A=g.away.values
    dates=np.unique(gd); a=0
    def mpg(ix,season):
        ms=(sf[ix]+2.5)/(sw[ix]+.25);cs=pseason[ix]==season
        return (np.where(cs,ssm[ix],0)+2*ms)/(np.where(cs,gps[ix],0)+2)
    for D in dates:
        b=a
        while b<len(g) and gd[b]==D: b+=1
        season=seas[a]
        # --- write rows
        lg=(LS/LM) if LM>1 else np.zeros(len(ST))
        for i in range(a,b):
            for sd,tn in ((0,H[i]),(1,A[i])):
                t=teams[tn]; r=slice(st[2*i+sd],st[2*i+sd+1])
                rest[i,sd]=min(D-tday[t],10)
                sg=tsg[t] if tseason[t]==season else 0
                full=P[r]
                cur=np.where(team==t)[0]; morn=cur[TG[t]-lastTG[cur]<2] if TG[t]>0 else cur[:0]
                if sg==0: morn=cur[(TG[t]-lastTG[cur]<15)]
                if len(morn)<8: morn=cur[np.argsort(-(lastTG[cur]*1000+sf[cur]/np.maximum(sw[cur],1e-9)))][:10]
                # tonight's news: regulars (12+ a game) and starters are in or out as announced; deep-bench players are
                # judged by the morning rule, because whether THEY get on the floor depends on how the game goes
                msf=mpg(full,season); reg=(msf>=REG)|(Sr[r]>0); mr=mpg(morn,season)
                news=np.concatenate([full[reg],[q for q in morn[mr<REG] if q not in set(full[reg])]]).astype(int)
                if len(full)==0: news=morn     # no box score yet
                for v,ix in ((0,full),(1,morn),(2,news)):
                    if len(ix)==0: continue
                    known=sw[ix]>0
                    k=.25; mf=(ef[ix]+k*10)/(ew[ix]+k); ms=(sf[ix]+k*10)/(sw[ix]+k)
                    cs=pseason[ix]==season
                    gs=np.where(cs,gps[ix],0); sm=np.where(cs,ssm[ix],0); pv=np.where(cs,mprev[ix],np.where(gps[ix]>0,ssm[ix]/np.maximum(gps[ix],1),-1))
                    msn=(sm+2*ms)/(gs+2)
                    sA=ms.sum(); pg=np.array([ms[pos[ix]==q].sum() for q in range(3)])[pos[ix]]
                    rk=np.argsort(np.argsort(-ms,kind='stable'),kind='stable')
                    F=np.column_stack([mf,ms,msn,mlast[ix],pv,se[ix],share[ix],gs,gpc[ix],np.where(team[ix]==t,TG[t]-lastTG[ix]-1,0),
                        np.minimum(D-ld[ix],300),(team[ix]!=t)*1.,np.full(len(ix),sA),ms*(240/max(sA,60)),pg,rk,np.full(len(ix),D-tday[t]==1)*1.,np.full(len(ix),sg)])
                    age=np.minimum(D-ld[ix],BREAK)
                    dec=0.5**(age[None]/np.array(HL)[:,None])
                    if v==0: mi,sr=Mi[r],Sr[r]
                    else:
                        mm=dict(zip(full,Mi[r])); mi=np.array([mm.get(q,0.) for q in ix]); mm=dict(zip(full,Sr[r])); sr=np.array([mm.get(q,0.) for q in ix])
                    out[v].append((X[r] if v==0 else np.zeros((len(ix),0)),np.full(len(ix),i),np.full(len(ix),sd),ix,mi,sr,F,
                        np.concatenate([S[h][ix]*dec[h][:,None] for h in range(nh)],1),(M[:,ix]*dec).T,np.tile(lg,(len(ix),1))))
        # --- update with the day's box scores
        LS*=.998; LM*=.998
        for i in range(a,b):
            for sd,tn in ((0,H[i]),(1,A[i])):
                t=teams[tn]; r=slice(st[2*i+sd],st[2*i+sd+1]); ix=P[r]
                if not len(ix): tday[t]=D; continue   # played, but the box score is not out yet: only the date counts
                if tseason[t]!=season: tseason[t]=season; tsg[t]=0
                cur=np.where(team==t)[0]; share[cur]*=.9
                tot=max(Mi[r].sum(),200); mi=Mi[r]*240/tot
                age=np.minimum(D-ld[ix],BREAK); age=np.where(ld[ix]<0,0,age)
                for h in range(nh):
                    d=0.5**(age/HL[h]); S[h][ix]=S[h][ix]*d[:,None]+X[r]; M[h][ix]=M[h][ix]*d+Mi[r]
                LS+=X[r].sum(0); LM+=Mi[r].sum()
                ef[ix]=ef[ix]*.75+mi*.25; ew[ix]=ew[ix]*.75+.25
                sf[ix]=sf[ix]*.94+mi*.06; sw[ix]=sw[ix]*.94+.06
                # (weights grow to 1, so the 10-minute prior fades)
                se[ix]=se[ix]*.75+Sr[r]*.25; mlast[ix]=mi
                nw=pseason[ix]!=season; j=ix[nw]
                mprev[j]=np.where(gps[j]>0,ssm[j]/np.maximum(gps[j],1),-1); ssm[j]=0; gps[j]=0; pseason[j]=season
                ssm[ix]+=mi; gps[ix]+=1; gpc[ix]+=1
                share[ix]=np.where(team[ix]==t,share[ix]+.1,.5)
                TG[t]+=1; lastTG[ix]=TG[t]; team[ix]=t; ld[ix]=D; tday[t]=D; tsg[t]+=1
        a=b
    R=[]
    for v in (0,1,2):
        c=[np.concatenate(z) for z in zip(*out[v])]; raw=c.pop(0)
        R.append(dict(g=c[0].astype(int),s=c[1].astype(int),p=c[2].astype(int),m=c[3],st=c[4],F=c[5],S=c[6].reshape(len(c[0]),nh,len(ST)),M=c[7],lg=c[8],raw=raw))
    return R[0],R[1],R[2],rest,gd,pids
def kf(sea,gd,y,G,GL,sdG,learn,preds,npl,tau=1.6,keep=.75,s2=150.,qG=None,cap=None,freeze=None,tfun=None):
    """states: global weights (box-score weights, home, rest) then one residual value per player.
    G: list of game-by-weight matrices for the wanted predictions; GL: the one used for learning.
    ml: minutes used for learning; preds: list of (rows, minutes)."""
    n=len(y); ng=GL.shape[1]; act=np.zeros(0,int); where=np.full(npl,-1); seen=np.full(npl,-9)
    x=np.zeros(ng); P=np.diag(sdG**2.); qG=np.zeros(ng) if qG is None else qG
    def pk(R,m): return R['g'],R['p'],m/48.*np.where(R['s']==0,1,-1),np.searchsorted(R['g'],np.arange(n+1))
    L=pk(*learn); Q=[pk(*q) for q in preds]; out=np.zeros((len(preds),n)); var=np.zeros((len(preds),n)); W=[]
    a=0; last=None
    while a<n:
        b=a
        while b<n and gd[b]==gd[a]: b+=1
        if last is None or sea[a]!=sea[last]:
            W.append(x[:ng].copy())
            kp=np.r_[np.arange(ng),ng+np.where(seen[act]>=sea[a]-2)[0]]
            x=x[kp];P=P[np.ix_(kp,kp)];act=act[kp[ng:]-ng]
            x[ng:]*=keep;P[ng:]*=keep;P[:,ng:]*=keep;j=np.arange(ng,len(x));P[j,j]+=tau**2*(1-keep**2)
            if freeze is not None and sea[a]>freeze and (last is None or sea[last]<=freeze):
                z=np.where(qG==0)[0]; P[z]=0;P[:,z]=0
            where[:]=-1;where[act]=np.arange(len(act))+ng
        else: P[np.arange(ng),np.arange(ng)]+=qG*(gd[a]-gd[last])
        new=np.unique(np.concatenate([o[1][o[3][a]:o[3][b]] for o in [L]+Q]));new=new[where[new]<0]
        if len(new):
            z=np.arange(len(x),len(x)+len(new));N=np.zeros((len(x)+len(new),)*2);N[:len(x),:len(x)]=P;N[z,z]=tau**2;P=N
            x=np.r_[x,np.zeros(len(new))];where[new]=z;act=np.r_[act,new]
        for k,o in enumerate(Q):
            r=slice(o[3][a],o[3][b]);X=np.zeros((b-a,len(x)));X[:,:ng]=G[k][a:b];X[o[0][r]-a,where[o[1][r]]]=o[2][r]
            out[k,a:b]=X@x; var[k,a:b]=((X@P)*X).sum(1)
        r=slice(L[3][a],L[3][b]);X=np.zeros((b-a,len(x)));X[:,:ng]=GL[a:b];X[L[0][r]-a,where[L[1][r]]]=L[2][r]
        ok=~np.isnan(y[a:b]); X=X[ok]; ya=y[a:b][ok]
        PX=P@X.T;C=X@PX;C[np.diag_indices(len(ya))]+=s2;e=ya-X@x
        if cap: e=np.clip(e,-cap,cap)
        K=np.linalg.solve(C,PX.T);x=x+e@K;P=P-PX@K;P=(P+P.T)/2
        seen[L[1][r]]=sea[a];last=a;a=b
    W.append(x[:ng].copy())
    return out,var,W,x,act

def feats(R):
    """per-48 value inputs of every player row, from earlier games only"""
    S=R['S'][:,1];M=R['M'][:,1];lg=48*R['lg'];ms=R['F'][:,2]
    r=48*(S+K*R['lg'])/(M+K)[:,None]; d=r-lg
    den=r[:,2]+.44*r[:,6]; ld=lg[:,2]+.44*lg[:,6]; us=den+r[:,12]; ul=ld+lg[:,12]
    ts=r[:,0]/np.maximum(den,1)-lg[:,0]/np.maximum(ld,1)
    new=R['F'][:,MF.index('newteam')]; gpc=R['F'][:,MF.index('gpc')]
    return np.column_stack([d,K/(M+K),ms/10,np.maximum(ms-28,0)/10,
        ts*us,(us-ul)**2/20,d[:,9]*(us-ul)/10,np.maximum(us-ul-5,0),new,(gpc<80)*1.,(gpc<82)*gpc/82.])
SCALE=np.array([5.502,2.095,3.501,1.262,3.513,1.878,2.39,1.264,2.157,2.309,0.7917,0.6839,1.072,1.16,0.2238,1.219,0.5717,3.004,2.933,2.093,2.278,0.2481,0.1247,0.2928])
def norm(R,y,n,cap=40):
    k=R['g']*2+R['s']; y=np.clip(y,.3,cap)
    for _ in range(4):
        t=np.bincount(k,y,minlength=2*n); y=np.clip(y*(240/np.maximum(t,1))[k],0,cap)
    return y
def minutes(R,sea,n,tot,starter):
    """projected minutes, 240 a team; each season uses a model trained on earlier seasons (never after CUT)"""
    s=sea[R['g']]; k=R['g']*2+R['s']; y=np.minimum(R['m']*(240/np.maximum(tot,1))[k],48)
    X=np.column_stack([R['F'],R['st']]) if starter else R['F']; first=sea.min(); o=np.clip(R['F'][:,2],.3,40)
    for te in range(first+1,CUT+2):
        z=s<te; q=(s==te) if te<=CUT else (s>CUT)
        if q.any():
            h=HistGradientBoostingRegressor(max_leaf_nodes=15,max_iter=150,learning_rate=.06,min_samples_leaf=100,random_state=0).fit(X[z],y[z])
            o[q]=h.predict(X[q])
    return norm(R,o,n)
def agg(R,m,X,n):
    w=(m/48.*np.where(R['s']==0,1,-1))[:,None]*X
    return np.column_stack([np.bincount(R['g'],w[:,j],minlength=n) for j in range(X.shape[1])])
def logit(X,y):
    return minimize(lambda b:np.logaddexp(0,-(2*y-1)*(X@b)).sum()+1e-3*(b@b),np.zeros(X.shape[1])).x
def luck(f,n):
    """past margins: take out part of the shooters' three-point luck against their own earlier percentage"""
    S=f['S'][:,2];lg=f['lg'];l3=lg[:,3]/np.maximum(lg[:,4],1e-9);e=(S[:,3]+150*l3)/(S[:,4]+150)
    z=np.where(f['s']==0,1,-1)*3*LUCK3*(f['raw'][:,3]-f['raw'][:,4]*e); z[lg[:,4]==0]=0
    return np.bincount(f['g'],z,minlength=n)
def main(d,out,mode=''):
    g,p=load(d); f,mo,nw,rest,gd,pids=build(g,p); n=len(g); sea=g.season.values
    y=(pd.to_numeric(g.home_score,errors='coerce')-pd.to_numeric(g.away_score,errors='coerce')).values.astype(float)
    tot=np.bincount(f['g']*2+f['s'],f['m'],minlength=2*n)
    y[np.bincount(f['g'],minlength=n)==0]=np.nan   # nothing to learn from a game without a box score
    sets=[(nw,minutes(nw,sea,n,tot,True))]
    if mode=='morning': sets.append((mo,minutes(mo,sea,n,tot,False)))
    b=np.column_stack([np.ones(n),(rest==1)*1.])
    G=[np.column_stack([agg(R,m,feats(R),n)/SCALE,b]) for R,m in sets]
    m=kf(sea,gd,y-luck(f,n),G,G[0],np.r_[np.full(len(SCALE),WSD),3,1.5,1.5],sets[0],sets,len(pids),TAU,KEEP,S2,freeze=CUT)[0][-1]
    P=1/(1+np.exp(-.15*m)); mm=m.copy(); first=sea.min(); ok=~np.isnan(y)
    for te in range(first+1,CUT+2):       # turn margins into chances
        q=(sea==te) if te<=CUT else (sea>CUT)
        t=ok&(sea<te)&((sea>first)|(te==first+1))
        if q.any():
            L=np.column_stack([m,np.ones(n)]); c=logit(L[t],(y[t]>0)*1.); P[q]=1/(1+np.exp(-L[q]@c))
    pd.DataFrame(dict(game_id=g.game_id,p_home=P.round(5),margin=m.round(3))).to_csv(out,index=False)
if __name__=='__main__': main(*sys.argv[1:])
