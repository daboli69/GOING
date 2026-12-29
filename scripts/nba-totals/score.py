"""Team A: own total from team strength, plus how much of its gap to the closing line has been real.
Usage: python3 predict.py DATA_DIR OUT.csv     (weights below were fitted on seasons 2019-2024 only; output for those seasons is in-sample)"""
import os,sys
os.environ.setdefault('OMP_NUM_THREADS','2'); os.environ.setdefault('OPENBLAS_NUM_THREADS','2')
import numpy as np, pandas as pd
# component: (numerator, denominator); each is a rate explained by attacking team, defending team and home court
COMP={'pace':('poss','m48'),'tov':('to','poss'),'orb':('orb','orbch'),'ftr':('fta','fga'),'r3':('a3','fga'),
      'p3':('m3','a3'),'p2':('m2','a2'),'ft':('ftm','fta'),'ppp':('pts','poss'),'pp48':('pts','m48')}
def load(d):
    g=pd.read_csv(f'{d}/games.csv').sort_values(['date','game_id']).reset_index(drop=True)
    use=['game_id','team_abbreviation','minutes','field_goals_made','field_goals_attempted','three_point_field_goals_made',
         'three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','turnovers']
    p=pd.read_csv(f'{d}/players.csv',usecols=use,low_memory=False)
    for c in use[2:]: p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0.)
    t=p.groupby(['game_id','team_abbreviation'])[use[2:]].sum()
    t.columns=['mn','fgm','fga','m3','a3','ftm','fta','orb','drb','to']
    def side(col): return t.reindex(pd.MultiIndex.from_arrays([g.game_id,g[col]])).to_numpy()
    return g,side('home'),side('away'),list(t.columns)
def table(g,H,A,cols):
    """long table: rows 0..n-1 home attack, n..2n-1 away attack"""
    n=len(g); X=pd.DataFrame(np.vstack([H,A]),columns=cols); O=pd.DataFrame(np.vstack([A,H]),columns=cols)
    X['pts']=np.r_[g.home_score,g.away_score].astype(float)
    X['m2']=X.fgm-X.m3; X['a2']=X.fga-X.a3; X['orbch']=X.orb+O.drb
    ps=lambda D:D.fga-D.orb+D.to+.44*D.fta
    X['poss']=(ps(X)+ps(O))/2
    X['m48']=(48+5*np.nan_to_num(np.r_[g.overtimes,g.overtimes]))/48.
    ok=(X.pts.notna()&(X.mn>200)&(O.mn>200)&(X.fga>50)&(O.fga>50)).to_numpy()
    return X,ok
def rates(g,X,ok,comp,hl,lam,carry,teams):
    """walk through dates; ridge with time decay. lam is in units of 'average games' of shrinkage. Returns pred for each row, games of info"""
    n=len(g); T=len(teams); ix={t:i for i,t in enumerate(teams)}; k=2*T+2
    h=g.home.map(ix).to_numpy(); a=g.away.map(ix).to_numpy()
    att=np.r_[h,a]; de=np.r_[a,h]; home=np.r_[np.full(n,.5),np.full(n,-.5)]
    num,den=COMP[comp]; w=X[den].to_numpy(float); y=np.divide(X[num].to_numpy(float),w,out=np.zeros(2*n),where=w>0)
    good=ok&(w>0)
    D=np.zeros((2*n,k)); r=np.arange(2*n); D[r,att]=1; D[r,T+de]=1; D[r,2*T]=home; D[r,2*T+1]=1
    S=np.zeros((k,k)); b=np.zeros(k); out=np.full(2*n,np.nan)
    dn=pd.to_datetime(g.date).to_numpy().astype('datetime64[D]').astype(int); se=g.season.to_numpy()
    wbar=None; last=None; ls=None; sw=0.;sn=0.
    starts=np.r_[0,np.flatnonzero(np.diff(dn))+1,n]
    for i0,i1 in zip(starts[:-1],starts[1:]):
        if last is not None:
            f=carry if se[i0]!=ls else .5**((dn[i0]-last)/hl)
            S*=f; b*=f
        q=np.r_[np.arange(i0,i1),np.arange(i0,i1)+n]
        if sn>60:
            pen=np.full(k,lam*sw/sn); pen[2*T]=lam*sw/sn; pen[2*T+1]=1e-9
            out[q]=D[q]@np.linalg.solve(S+np.diag(pen),b)
        q=q[good[q]]
        if len(q):
            W=w[q]; S+=(D[q]*W[:,None]).T@D[q]; b+=D[q].T@(W*y[q]); sw+=W.sum(); sn+=len(q)
        last=dn[i0]; ls=se[i0]
    return out,y,w,good
def assemble(R):
    n=len(R['pace'])//2; pace=(R['pace'][:n]+R['pace'][n:])/2
    fg=R['r3']*R['p3']+(1-R['r3'])*R['p2']
    fga=(1-R['tov'])/(1+.44*R['ftr']-R['orb']*(1-fg))
    ppp=fga*(3*R['r3']*R['p3']+2*(1-R['r3'])*R['p2']+R['ftr']*R['ft'])
    return pace,pace*(ppp[:n]+ppp[n:]),pace*(R['ppp'][:n]+R['ppp'][n:]),R['pp48'][:n]+R['pp48'][n:]
def drift(g,resid,w,good,L,wm,k0=60):
    """league-wide recent miss (all teams), decayed with half-life L days, shrunk by k0 rows; reset in a new season"""
    n=len(g); m=len(resid)//n; dn=pd.to_datetime(g.date).to_numpy().astype('datetime64[D]').astype(int); se=g.season.to_numpy()
    out=np.zeros(n); a=0.;b=0.;last=None;ls=None
    starts=np.r_[0,np.flatnonzero(np.diff(dn))+1,n]
    for i0,i1 in zip(starts[:-1],starts[1:]):
        if last is not None:
            f=0. if se[i0]!=ls else .5**((dn[i0]-last)/L); a*=f;b*=f
        out[i0:i1]=a/(b+k0)
        q=np.concatenate([np.arange(i0,i1)+j*n for j in range(m)]); q=q[good[q]&~np.isnan(resid[q])]
        a+=(w[q]*resid[q]).sum()/wm; b+=w[q].sum()/wm
        last=dn[i0]; ls=se[i0]
    return np.tile(out,m)

# half-life in days, shrinkage, last-season weight, league-drift half-life, usual denominator (fixed numbers)
SET={'pace': (20.0, 2.0, 0.1, 8.0, 1.01), 'tov': (70.0, 7.0, 0.25, 8.0, 101.57), 'orb': (45.0, 7.0, 0.25, 0.0, 44.28), 'ftr': (70.0, 7.0, 0.25, 8.0, 88.63), 'r3': (20.0, 1.0, 0.25, 8.0, 88.63), 'p3': (110.0, 30.0, 0.25, 20.0, 34.19), 'p2': (110.0, 7.0, 0.25, 8.0, 54.45), 'ft': (70.0, 14.0, 0.25, 0.0, 22.49), 'ppp': (70.0, 9.0, 0.25, 8.0, 101.57), 'pp48': (30.0, 6.0, 0.25, 8.0, 1.01)}
def features(d):
    g,H,A,c=load(d); X,ok=table(g,H,A,c); teams=sorted(set(g.home)|set(g.away)); R={}
    for k,(hl,lam,ca,L,wm) in SET.items():
        o,y,w,good=rates(g,X,ok,k,hl,lam,ca,teams)
        R[k]=o+drift(g,y-o,w,good,L,wm) if L else o
    hot=rates(g,X,ok,'p3',35,3,.25,teams)[0]            # 3P% believed much more readily
    _,comp,ppp,pp48=assemble(R)
    own=(comp+ppp+pp48)/3
    luck=assemble({**R,'p3':hot})[1]-comp               # points added if recent 3-point shooting were taken at face value
    cnt={}; ready=np.zeros(len(g),bool)                 # both teams have played 5+ games this season
    for i,(s,h,a) in enumerate(zip(g.season,g.home,g.away)):
        ready[i]=min(cnt.get((s,h),0),cnt.get((s,a),0))>=5
        for t in (h,a): cnt[s,t]=cnt.get((s,t),0)+1
    return g,own,luck,ready&~np.isnan(own)&~np.isnan(luck)
MEAN=np.array([-0.90808, -0.04834]); SD=np.array([3.55973, 1.50908]); W=np.array([-0.37063, -0.71534]); CUT=0.7169; SIGMA=18.08   # FROZEN
def edges(g,own,luck): return ((np.c_[own-g.total_close.to_numpy(float),luck]-MEAN)/SD)@W
def bets(g,edge,ready,cut,cap=.39):
    """bet when |edge| >= cut, but never let the season's running share go over the cap (uses only games up to that day)"""
    bet=np.zeros(len(g),int); ae=np.abs(edge)
    for _,ds in g.groupby('season'):
        seen=nb=0
        for _,q in ds.groupby('date',sort=True):
            seen+=len(q); room=int(cap*seen)-nb; ix=q.index.to_numpy(); ix=ix[ready[ix]&(ae[ix]>=cut)]
            ix=ix[np.argsort(-ae[ix],kind='stable')][:max(room,0)]; bet[ix]=1; nb+=len(ix)
    return bet
def main(d,out):
    from math import erf,sqrt
    g,own,luck,ready=features(d); e=np.where(ready,np.nan_to_num(edges(g,own,luck)),0.)
    pd.DataFrame(dict(game_id=g.game_id,edge=e.round(4),p_over=np.array([.5+.5*erf(x/SIGMA/sqrt(2)) for x in e]).round(5),bet=bets(g,e,ready,CUT))).to_csv(out,index=False)
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
