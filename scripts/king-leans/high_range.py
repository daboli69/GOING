"""python3 predict.py DATA_DIR OUT.csv  -> date,athlete_id,game_id,boost,lead,why
Weights are frozen in high_range.json (fitted on seasons 2019-2024 only)."""
import sys, os, json
from collections import defaultdict
import numpy as np, pandas as pd
HERE=os.path.dirname(os.path.abspath(__file__))
MEAN=['out_new','out_mid','out_old','back','proj_over_recent','back_from_layoff','ts','ts_vs_last','use_trend','last_mean_minus_mean','hot10','hot3','last_game','total','favored','home','start5','new_starter','hiMin36','rest4p','last_high_over']
SPREAD=['sd_shrunk','cv','use','min_sd','pts_share','out_new','out_mid','back_from_layoff']
GROUPS=[('regular teammate out',['out_new','out_mid','out_old']),
 ('hot stretch, more of the offense lately',['use_trend','hot10','hot3','last_game','proj_over_recent']),
 ('did more last season than this season so far',['last_mean_minus_mean','last_high_over','ts_vs_last']),
 ('high-volume player with swingy games',['sd_shrunk','cv','use','min_sd','pts_share','ts']),
 ('starting now, was on the bench',['start5','new_starter','hiMin36']),
 ('home, favored or high-total game',['total','favored','home'])]
NUM=['minutes','points','rebounds','assists','field_goals_attempted','free_throws_attempted','turnovers']
def lg(p): p=np.clip(p,1e-5,.99); return np.log(p/(1-p))
def load(D):
    c=pd.read_csv(os.path.join(D,'candidates.csv')); p=pd.read_csv(os.path.join(D,'players.csv'),low_memory=False); g=pd.read_csv(os.path.join(D,'games.csv'))
    p['played']=~p.did_not_play.astype(str).str.upper().eq('TRUE'); p['st']=p.starter.astype(str).str.upper().eq('TRUE').astype(float)
    for k in NUM: p[k]=pd.to_numeric(p[k],errors='coerce').fillna(0.)
    p['pra']=p.points+p.rebounds+p.assists
    return c,p,g
def own(rows,p):
    q=p[p.played&(p.minutes>0)].sort_values(['athlete_id','game_date','game_id']); q=q[q.athlete_id.isin(set(rows.athlete_id))]
    H=dict(tuple(q.groupby('athlete_id'))); out=[]
    for a,R in rows.groupby('athlete_id'):
        d=H.get(a)
        if d is None: continue
        dt=np.array(list(d.game_date),dtype='datetime64[D]'); se=d.season.values; X=d[NUM].values
        m,pts,pra=X[:,0],X[:,1],d.pra.values; tsa=X[:,4]+.44*X[:,5]; use=tsa+X[:,6]; st=d.st.values
        for ix,date,s,high,proj,lh in zip(R.index,R.date,R.season,R.high,R.proj,R.last_high):
            day=np.datetime64(date); j1=np.searchsorted(dt,day); j0=np.searchsorted(se[:j1],s); sl=slice(j0,j1); y=pra[sl]; n=len(y)   # only games before tonight
            if n<5: continue
            mm=m[sl]; w=.5**(np.arange(n)[::-1]/20.); w/=w.sum(); big=mm>=.6*np.median(mm); res=y[big]
            sd=y.std(ddof=1); full=res.std(ddof=1) if len(res)>3 else sd; pop=np.exp(np.log(proj)*.35+np.log(8.3)-.35*np.log(28)); sh=(full*n+pop*25)/(n+25)
            um=use[sl].sum()/mm.sum(); ts=pts[sl].sum()/max(2*tsa[sl].sum(),1); mu=y.mean()
            L=se[:j1]==s-1; has=L.sum()>=10; rest=(day-dt[j1-1]).astype(int); s5=st[sl][-5:].mean()
            out.append((ix,proj-(w*y).sum(),float(rest>=10),ts,ts-pts[:j1][L].sum()/max(2*tsa[:j1][L].sum(),1) if has else np.nan,
              use[sl][-5:].sum()/mm[-5:].sum()/um-1,np.clip(pra[:j1][L].mean()-mu,-12,12) if has else np.nan,(y[-10:].mean()-proj)/sh,(y[-3:].mean()-proj)/sh,(y[-1]-proj)/sh,
              s5,s5-st[sl].mean(),float((w*mm).sum()>=35),float(rest>=4),np.clip(lh-high,0,20) if lh==lh else np.nan,sh/pop,sd/mu,um,mm.std(),pts[sl].sum()/max(y.sum(),1)))
    return pd.DataFrame(out,columns=['ix','proj_over_recent','back_from_layoff','ts','ts_vs_last','use_trend','last_mean_minus_mean','hot10','hot3','last_game','start5','new_starter','hiMin36','rest4p','last_high_over','sd_shrunk','cv','use','min_sd','pts_share']).set_index('ix')
def absences(p,g):
    q=p[p.played]; by=dict(tuple(q.groupby(['game_id','team_abbreviation']))); rows=[]
    for s,gs in g.sort_values(['date','game_id']).groupby('season'):
        st={}; tg=defaultdict(int); ros=defaultdict(set)
        for gid,h,a_ in zip(gs.game_id,gs.home,gs.away):
            upd=[]
            for tm in (h,a_):
                d=by.get((gid,tm))
                if d is None: continue
                ids=set(d.athlete_id); N=tg[tm]; on=om=oo=bk=0.
                for a in sorted(ros[tm]):
                    v=st[a]
                    if v[0]!=tm or v[3]<5 or v[1]/v[3]<24: continue   # regulars only
                    miss=N-v[4]; ap=v[2]/v[3]
                    if a not in ids:
                        if miss==0: on+=ap
                        elif miss<=5: om+=ap
                        elif miss<=30: oo+=ap
                    elif miss>=3: bk+=ap
                rows.append((gid,tm,min(on,60),min(om,60),min(oo,60),min(bk,60))); upd.append((tm,d))
            for tm,d in upd:
                tg[tm]+=1
                for a,m,y in zip(d.athlete_id,d.minutes,d.pra):
                    if m<=0: continue
                    v=st.setdefault(a,[tm,0.,0.,0,0]); v[0]=tm; v[1]+=m; v[2]+=y; v[3]+=1; v[4]=tg[tm]; ros[tm].add(a)
    return pd.DataFrame(rows,columns=['game_id','team','out_new','out_mid','out_old','back'])
def features(D):
    c,p,g=load(D); R=c[(c.proj>=20)&(c.gp>=10)].copy()
    R=R.join(own(R,p)).merge(absences(p,g),on=['game_id','team'],how='left')
    R['favored']=-R.team_spread
    return R
GRID=np.linspace(-3,7,401)
def score(R,W,drop=()):
    z=lambda c:np.clip(((R[c]-W['mu'][c])/W['sd'][c]).fillna(0).values,-4,4)*(0. if c in drop else 1.)
    P=R.proj.values; h=R.high.values+.5; lp=np.log(P)
    m=P+W['m0']+sum(b*z(c) for c,b in W['bm'].items())
    s=np.maximum(W['s'][0]+W['s'][1]*lp+sum(b*z(c) for c,b in W['bs'].items()),4)*W['sc']
    s0=np.maximum(W['s0'][0]+W['s0'][1]*lp,4)*W['sc0']; m0=P+W['m00']
    L=lg(np.interp((h-m)/s,GRID,W['tail']))-lg(np.interp((h-m0)/s0,GRID,W['tail0']))
    return np.clip(W['k']*L,-2,1.5)
def run(R,W):
    B=score(R,W); G=np.c_[tuple(B-score(R,W,set(cs)) for _,cs in GROUPS)]; j=G.argmax(1)
    why=np.where((B>=.1)&(G.max(1)>.05),np.array([n for n,_ in GROUPS],dtype=object)[j],'')
    return pd.DataFrame(dict(date=R.date,athlete_id=R.athlete_id,game_id=R.game_id,boost=np.round(B,4),lead=np.round(W['lead']*np.clip(B,-1,1),4),why=why))
if __name__=='__main__':
    W=json.load(open(os.path.join(HERE,'high_range.json')))
    O=run(features(sys.argv[1]),W); O.to_csv(sys.argv[2],index=False); print(len(O),'rows')
