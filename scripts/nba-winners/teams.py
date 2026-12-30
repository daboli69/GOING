"""Team-strength win chances. Usage: python3 predict.py DATA_DIR OUT.csv
Uses final scores, team box-score sums and the schedule only. No betting line is read, no individual player is used.
Every date is predicted from ratings built on earlier dates. SLOPE and PTS were fitted on seasons 2020-2024 and are
hard-coded, so output for those seasons is in-sample."""
import sys
import numpy as np, pandas as pd
from scipy.special import expit
TEAMS=['ATL', 'BKN', 'BOS', 'CHA', 'CHI', 'CLE', 'DAL', 'DEN', 'DET', 'GS', 'HOU', 'IND', 'LAC', 'LAL', 'MEM', 'MIA', 'MIL', 'MIN', 'NO', 'NY', 'OKC', 'ORL', 'PHI', 'PHX', 'POR', 'SA', 'SAC', 'TOR', 'UTAH', 'WSH']
IX={t:i for i,t in enumerate(TEAMS)}
SLOPE=2.24   # combined rating edge -> log-odds
PTS=17.16      # combined rating edge -> points
ALIAS={'GSW':'GS','NYK':'NY','SAS':'SA','NOP':'NO','UTA':'UTAH','WAS':'WSH','PHO':'PHX','BRK':'BKN','CHO':'CHA'}
NUM=dict(three_point_field_goals_made='tpm',three_point_field_goals_attempted='tpa',free_throws_made='ftm',free_throws_attempted='fta')

def load(d):
    g=pd.read_csv(d+'/games.csv',usecols=['game_id','season','date','home','away','home_score','away_score'])
    g['raw_id']=g.game_id;g['game_id']=g.game_id.astype(str)
    for s in ('home','away'): g[s]=g[s].replace(ALIAS)
    g=g.sort_values(['date','game_id'],kind='mergesort').reset_index(drop=True)
    p=pd.read_csv(d+'/players.csv',dtype=str,usecols=['game_id','team_abbreviation']+list(NUM))
    p['team_abbreviation']=p.team_abbreviation.replace(ALIAS)
    for c in NUM: p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0.)
    t=p.groupby(['game_id','team_abbreviation'])[list(NUM)].sum().rename(columns=NUM).reset_index()
    for s in ('home','away'):
        q=t.rename(columns={c:s[0]+'_'+c for c in NUM.values()}).rename(columns={'team_abbreviation':s})
        g=g.merge(q,on=['game_id',s],how='left')
    g['day']=pd.to_datetime(g.date).values.astype('datetime64[D]').astype(int)
    last={};b=np.zeros((len(g),2))
    for i,(h,a,d_) in enumerate(zip(g.home,g.away,g.day)):
        b[i]=[last.get(h)==d_-1,last.get(a)==d_-1];last[h]=last[a]=d_
    g['hb2b'],g['ab2b']=b[:,0],b[:,1]
    return g

def luck(g,m3=600.,mf=600.):
    """score adjusted for 3P% / FT% above the team's own running (carried-over) rate; uses the game itself, so only for ratings"""
    lg3,lgf=.355,.775; st={t:[lg3*m3,m3,lgf*mf,mf] for t in TEAMS}; cur=None; pend=[]
    n=len(g);X=np.zeros((n,4)); 
    H=g[['h_tpm','h_tpa','h_ftm','h_fta','a_tpm','a_tpa','a_ftm','a_fta']].fillna(0).values
    for i,(s,h,a) in enumerate(zip(g.season,g.home,g.away)):
        if s!=cur:
            for v in st.values():
                p3=v[0]/v[1];pf=v[2]/v[3]
                v[0]=m3*(.5*p3+.5*lg3);v[1]=m3;v[2]=mf*(.6*pf+.4*lgf);v[3]=mf
            cur=s
        for k,t in enumerate((h,a)):
            v=st[t];q=H[i,4*k:4*k+4]
            X[i,2*k]=3*(q[0]-q[1]*v[0]/v[1]); X[i,2*k+1]=q[2]-q[3]*v[2]/v[3]
        for k,t in enumerate((h,a)):
            v=st[t];q=H[i,4*k:4*k+4]
            for j in range(4): v[j]+=q[j]
    return X # home 3 luck, home ft luck, away 3 luck, away ft luck (points)

def kalman2(g,y,ex,s=12.5,q=.3,rho=.7,s0=4.,off=3.,h0=2.5,qh=.03,sht=.7,avg=0.,pull=0.,snoise=None):
    """as kalman, plus: avg = weight of season-average (vs final) strength in the summer carry-over,
    pull = daily pull to the mean, ex = known schedule effect inside the margin, snoise = noise multiplier per game"""
    n=len(TEAMS);N=2*n+1;m=np.zeros(N);m[n]=h0
    P=np.diag(np.r_[np.full(n,s0**2),1.,np.full(n,sht**2)]);d=np.arange(n)
    hi=g.home.map(IX).values;ai=g.away.map(IX).values;day=g.day.values;sea=g.season.values;y=np.asarray(y,float)
    L=len(g);mu=np.zeros(L);V=np.zeros(L);R=np.zeros((L,2));i=0;pd_=ps=None;acc=np.zeros(n);na=0
    sn=np.ones(L) if snoise is None else snoise;z=np.array([1,1,1,-1.])
    while i<L:
        j=i
        while j<L and day[j]==day[i]: j+=1
        if ps is not None and sea[i]!=ps:
            m[:n]=rho*((1-avg)*m[:n]+avg*acc/max(na,1));P[:n,:]*=rho;P[:,:n]*=rho;P[d,d]+=off**2;P[n,n]+=.25;acc[:]=0;na=0
        elif pd_ is not None:
            dt=min(day[i]-pd_,20);f=np.exp(-pull*dt);m[:n]*=f;P[:n,:]*=f;P[:,:n]*=f;P[d,d]+=q*q*dt;P[n,n]+=qh**2*dt
        ps=sea[i];pd_=day[i]
        for k in range(i,j):
            c=[hi[k],n,n+1+hi[k],ai[k]]
            mu[k]=z@m[c]+ex[k];V[k]=z@P[np.ix_(c,c)]@z;R[k]=m[hi[k]],m[ai[k]]
        for k in range(i,j):
            if not np.isfinite(y[k]): continue
            c=[hi[k],n,n+1+hi[k],ai[k]]
            Pz=P[:,c]@z;S=z@Pz[c]+(s*sn[k])**2
            m=m+Pz/S*(y[k]-ex[k]-z@m[c]);P=P-np.outer(Pz/S,Pz)
        acc+=m[:n];na+=1;i=j
    return mu,V,R

def attack_defence(g,L,ex,k_o=.1,k_d=.5,qo=.21,qd=.21,ro=.7,rd=.7,o0=2.1,s=8.8,c=22):
    """separate attack and defence strengths, each game giving two observations: home points and away points"""
    n=30;m=np.zeros(61);m[60]=1.25;P=np.diag(np.r_[np.full(60,8.),.3]);d=np.arange(30);lev={}
    M=(g.home_score-g.away_score).values.astype(float);cap=lambda m,c:c*np.tanh(m/c);sea=g.season.values;f=np.where(M==0,1,cap(M,c)/np.where(M==0,1,M));mid=(g.home_score+g.away_score).values/2
    lg=113.;hp=f*M/2;ex=ex/2;hi=g.home.map(IX).values;ai=g.away.map(IX).values;day=g.day.values
    # total level: running league average
    out=np.zeros(len(g));V=np.zeros(len(g));i=0;ps=pd_=None;tot=111.
    while i<len(g):
        j=i
        while j<len(g) and day[j]==day[i]:j+=1
        if ps is not None and sea[i]!=ps:
            m[:30]*=ro;m[30:60]*=rd;r=np.r_[np.full(30,ro),np.full(30,rd),1.];P=P*np.outer(r,r);P[np.arange(60),np.arange(60)]+=o0**2
        elif pd_ is not None:
            dt=min(day[i]-pd_,20);P[d,d]+=qo**2*dt;P[d+30,d+30]+=qd**2*dt
        ps=sea[i];pd_=day[i]
        for k in range(i,j):
            h_,a_=hi[k],ai[k];idx=[h_,a_,30+h_,30+a_,60];zz=np.array([1,-1,1,-1,2.])
            out[k]=zz@m[idx]+2*ex[k];V[k]=zz@P[np.ix_(idx,idx)]@zz
        for k in range(i,j):
            h_,a_=hi[k],ai[k]
            if not np.isfinite(M[k]): continue
            for me,op,sg,li in((h_,a_,1,0),(a_,h_,-1,2)):
                base=mid[k]+sg*hp[k]-tot
                # luck handled for attack and defence separately: state update direction uses mean, correction split
                idx=[me,30+op,60];zz=np.array([1,-1,sg*1.]);Pz=P[:,idx]@zz;S=zz@Pz[idx]+s*s;K=Pz/S
                e=base-zz@m[idx]-sg*ex[k];lk=L[k,li]
                ko=np.full(61,(k_o+k_d)/2);ko[:30]=k_o;ko[30:60]=k_d
                m=m+K*(e-ko*lk);P=P-np.outer(K,Pz)
            tot+=.01*(mid[k]-tot)
        i=j
    return out,V

def edge(g):
    """combined strength edge of the home side, each part divided by its own uncertainty"""
    L=luck(g);M=(g.home_score-g.away_score).values.astype(float)
    ex=(-1.6*g.hb2b+2.*g.ab2b).values+1.*g.home.isin(['DEN','UTAH']).values
    y=22*np.tanh((M-.3*(L[:,0]-L[:,2]))/22)
    mu,V,_=kalman2(g,y,ex)
    o,W=attack_defence(g,L,ex)
    return (mu/np.sqrt(V+156)+o/np.sqrt(W+150))/2

def main(d,out):
    g=load(d);ok=(g.home.isin(TEAMS)&g.away.isin(TEAMS)).values
    z=np.full(len(g),.17)   # unknown team: plain home edge
    z[ok]=edge(g[ok].reset_index(drop=True))
    pd.DataFrame(dict(game_id=g.raw_id,p_home=expit(SLOPE*z).round(5),margin=(PTS*z).round(3))).to_csv(out,index=False)
if __name__=='__main__': main(*sys.argv[1:3])
