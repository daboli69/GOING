"""Tests B1-B5 of PREREG.md. Needs research/fbs-v2/data (see that folder) and data/player_games.csv."""
import os,sys,json
import numpy as np,pandas as pd
from scipy import stats
H=os.path.dirname(os.path.abspath(__file__));sys.path[:0]=[H,os.path.join(H,'..','fbs-v2')]
from model import run
from tune import design,ols,MX,TX
from evaluate import SETTINGS,DEV,HOLD,novig
from absent import regulars,missing
D=os.path.join(H,'data');V=os.path.join(H,'..','fbs-v2','data')
def table():
    f=os.path.join(D,'rows.csv')
    if os.path.exists(f):return pd.read_csv(f,dtype={'id':str})
    df=run(SETTINGS['halflife'],SETTINGS['lam'],SETTINGS['carry']);v1=pd.read_csv(os.path.join(V,'v1_rows.csv'),dtype={'id':str})
    df['id']=df['id'].astype(str);df=df.merge(v1,on='id',how='left').dropna(subset=['points_diff','elo'])
    dev=df[df.season.isin(DEV)];M=SETTINGS['margin_features']
    df['v2']=design(df,M)@ols(design(dev,M),dev.margin.values);df['v2t']=design(df,TX,False)@ols(design(dev,TX,False),dev.total.values)
    g=pd.read_csv(os.path.join(V,'games.csv'),dtype=str)[['id','homeId','awayId','start','note']];df=df.merge(g,on='id')
    u=pd.read_csv(os.path.join(D,'player_games.csv'),dtype={'game_id':str,'pos_team_id':str,'player_id':str})
    for c in('game_id','pos_team_id','player_id'):u[c]=u[c].str.replace(r'\.0$','',regex=True)
    when=dict(zip(g.id,pd.to_datetime(g.start,utc=True)));u=u[u.game_id.isin(when)].copy();u['t']=u.game_id.map(when)
    lg={s:x.epa.sum()/x.plays.sum() for s,x in u[u.kind=='passer'].groupby('season')}
    by={k:x.sort_values('t') for k,x in u.groupby(['season','pos_team_id'])}
    res={}
    for (s,t),x in by.items():
        gs=list(dict.fromkeys(x.game_id))
        for i in range(3,len(gs)):
            past=x[x.game_id.isin(gs[max(0,i-6):i])].copy();past['n']=past.game_id.map({z:i-1-j for j,z in enumerate(gs)})
            qb,sk=regulars(past,lg[s]);res[(gs[i],t)]=missing(qb,sk,set(x[x.game_id==gs[i]].player_id))
    for k in('qb','skill','qbval'):
        h=[res.get((i,t),{}).get(k,np.nan) for i,t in zip(df.id,df.homeId)];a=[res.get((i,t),{}).get(k,np.nan) for i,t in zip(df.id,df.awayId)]
        df['h_'+k]=h;df['a_'+k]=a
    df.to_csv(f,index=False);return df
def cmp(a,b):   # mean change in absolute error, paired t
    d=np.abs(a)-np.abs(b);return dict(n=int(len(d)),new=round(float(np.abs(a).mean()),3),old=round(float(np.abs(b).mean()),3),t=round(float(d.mean()/(d.std(ddof=1)/np.sqrt(len(d)))),2))
def fit(X,y):
    b=ols(X,y);e=y-X@b;s2=e@e/(len(y)-X.shape[1]);se=np.sqrt(np.diag(np.linalg.inv(X.T@X))*s2);return b,b/se
def main():
    df=table();df['spread']=-df.closeSpread
    A=['qb','skill','qbval'];x=df.dropna(subset=['h_qb','a_qb']).copy()
    for k in A:x['d_'+k]=x['h_'+k]-x['a_'+k];x['s_'+k]=x['h_'+k]+x['a_'+k]
    dev,ho=x[x.season.isin(DEV)],x[x.season.isin(HOLD)];out={}
    freq=lambda d:dict(n=len(d)*2,qb_out=round(float((d.h_qb.sum()+d.a_qb.sum())/len(d)/2),3),skill=round(float((d.h_skill.sum()+d.a_skill.sum())/len(d)/2),3))
    out['how_often']={'dev_bowls':freq(dev[dev.post==1]),'hold_bowls':freq(ho[ho.post==1]),'dev_regular':freq(dev[dev.post==0]),'hold_regular':freq(ho[ho.post==0])}
    DC=['d_'+k for k in A];SC=['s_'+k for k in A];ba,ta=fit(dev[DC].values,(dev.margin-dev.v2).values);p=dev[dev.post==1];bb,tb=fit(p[DC].values,(p.margin-p.v2).values)
    out['B1']={'all':dict(coef=dict(zip(A,ba.round(2))),t=dict(zip(A,ta.round(1)))),'bowls':dict(coef=dict(zip(A,bb.round(2))),t=dict(zip(A,tb.round(1))))}
    sp=dev.dropna(subset=['spread']);bs,ts=fit(sp[DC].values,(sp.margin-sp.spread).values);out['B1']['beyond_the_line']=dict(coef=dict(zip(A,bs.round(2))),t=dict(zip(A,ts.round(1))))
    m=lambda d,b:d.margin-d.v2-d[DC].values@b
    hb=ho[ho.post==1];hm=ho[(ho[['h_qb','a_qb','h_skill','a_skill']].sum(axis=1)>0)]
    out['B2']={n:{'all_fit':cmp(m(d,ba),d.margin-d.v2),'bowl_fit':cmp(m(d,bb),d.margin-d.v2)} for n,d in(('bowls',hb),('someone_missing',hm),('quarterback_out',ho[(ho.h_qb+ho.a_qb)>0]),('bowls_qb_out',hb[(hb.h_qb+hb.a_qb)>0]))}
    F=df.dropna(subset=['spread']);res={}
    for n,sel in(('all',F.post>=0),('bowls',F.post==1)):
        d=F[sel&F.season.isin(DEV)];h=F[sel&F.season.isin(HOLD)];X=lambda q:np.c_[np.ones(len(q)),q.v2,q.spread];b,t=fit(X(d),d.margin.values);e=h.margin-X(h)@b
        res[n]=dict(coef=b.round(3).tolist(),t=t.round(1).tolist(),vs_v2=cmp(e,h.margin-h.v2),vs_line=cmp(e,h.margin-h.spread))
    out['B3']=res
    T=x.dropna(subset=['closeTotal']);td,th=T[T.season.isin(DEV)],T[T.season.isin(HOLD)];bt,tt=fit(np.c_[np.ones(len(td)),td[SC].values],(td.total-td.v2t).values);e=th.total-th.v2t-np.c_[np.ones(len(th)),th[SC].values]@bt
    Xt=lambda q:np.c_[np.ones(len(q)),q.v2t,q.closeTotal];b2,t2=fit(Xt(td),td.total.values);e2=th.total-Xt(th)@b2;P=(th.post==1).values
    out['B4']=dict(coef=bt.round(2).tolist(),t=tt.round(1).tolist(),missing_all=cmp(e,th.total-th.v2t),missing_bowls=cmp(e[P],(th.total-th.v2t)[P]),blend=dict(coef=b2.round(3).tolist(),t=t2.round(1).tolist(),all=cmp(e2,th.total-th.v2t),bowls=cmp(e2[P],(th.total-th.v2t)[P]),bowls_vs_line=cmp(e2[P],(th.total-th.closeTotal)[P])))
    bl=np.array(res['all']['coef']);hh=hb.dropna(subset=['spread']);y=(hh.margin>0).values;sd=json.load(open(os.path.join(H,'..','fbs-v2','results.json')))['sd']
    dd=F[F.season.isin(DEV)];sdb=float(np.std(dd.margin-np.c_[np.ones(len(dd)),dd.v2,dd.spread]@bl));ll=lambda q:round(float(-np.mean(np.where(y,np.log(q),np.log(1-q)))),4)
    q1,q2,q3=(stats.norm.cdf(z) for z in(hh.v2/sd,(hh.v2+hh[DC].values@ba)/sd,(np.c_[np.ones(len(hh)),hh.v2,hh.spread]@bl)/sdb))
    pick=lambda q:round(float(((q>.5)==y).mean()),3);mk=hh.dropna(subset=['aml','hml']);qm=np.array([novig(a,b) for a,b in zip(mk.aml,mk.hml)]);ym=(mk.margin>0).values
    out['B5']=dict(n=len(hh),v2=ll(q1),missing=ll(q2),blend=ll(q3),right=dict(v2=pick(q1),missing=pick(q2),blend=pick(q3)),market=dict(n=len(mk),ll=round(float(-np.mean(np.where(ym,np.log(qm),np.log(1-qm)))),4),right=round(float(((qm>.5)==ym).mean()),3)),sd=sd,sd_blend=round(sdb,2))
    # Accuracy as it stands, for the page.
    acc={}
    for n,d in(('all',df[df.season.isin(HOLD)]),('bowls',df[df.season.isin(HOLD)&(df.post==1)]),*[(str(s),df[df.season==s]) for s in HOLD],*[('bowls_'+str(s),df[(df.season==s)&(df.post==1)]) for s in HOLD]):
        c=d.dropna(subset=['spread','closeTotal']);acc[n]=dict(n=len(c),right=round(float(((c.v2>0)==(c.margin>0)).mean()),3),fav=round(float(((c.spread>0)==(c.margin>0))[c.spread!=0].mean()),3),mae=round(float(np.abs(c.v2-c.margin).mean()),2),line=round(float(np.abs(c.spread-c.margin).mean()),2),tot=round(float(np.abs(c.v2t-c.total).mean()),2),tline=round(float(np.abs(c.closeTotal-c.total).mean()),2),tbias=round(float((c.v2t-c.total).mean()),2))
    out['accuracy']=acc;json.dump(out,open(os.path.join(H,'results.json'),'w'),indent=1,default=float);print(json.dumps(out,default=float,indent=0).replace('\n',' ').replace('} ','}\n'))
if __name__=='__main__':main()
