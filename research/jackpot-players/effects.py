"""Tests 1 and 2 (PREREG.md): schedule and teammate-out effects on top of C1-D.
Usage: python3 -I effects.py PG.pkl OUT_DIR"""
import sys, os, json
import numpy as np, pandas as pd
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(HERE,'..','nba-opportunity'))
from model import prep, priors, project, nb_logpmf, fit_size, STATS
pg,out=sys.argv[1],sys.argv[2]; os.makedirs(out,exist_ok=True)
h=json.load(open(os.path.join(HERE,'..','nba-opportunity','frozen.json')))
d=prep(pd.read_pickle(pg)); pri=priors(d[d.season<=2024]); P=project(d,pri,h); d=d.join(P)
# shots per player-game projection: pregame attempts use the C1 per-minute rates; approximate with c1 points share
# schedule: team rest days
tg=d.groupby(['team','gid']).date.first().reset_index().sort_values(['team','date'])
tg['rest']=tg.groupby('team').date.diff().dt.days
d=d.merge(tg[['team','gid','rest']],on=['team','gid'],how='left')
d['b2b']=(d.rest==1).astype(float); d['rest3']=(d.rest>=3).astype(float); d['home']=(d.home_away.astype(str).str.lower()=='home').astype(float)
# teammate out: regulars (projected 24+ minutes, 5+ games this season) on the same team who did not play
reg=(d.m_proj>=24)&(d.n_season>=5)
# share of the team's previous 5 games the player played: an absence already in recent games counts less (WEIGHTED=1)
d=d.sort_values(['team','date'])
tgames=d.groupby('team').apply(lambda x: sorted(x.gid.unique(), key=lambda g: x[x.gid==g].date.iloc[0])).to_dict() if False else None
order=d.groupby(['team','gid']).date.first().reset_index().sort_values(['team','date'])
order['k']=order.groupby('team').cumcount()
d=d.merge(order[['team','gid','k']],on=['team','gid'],how='left')
playedk=d[d.played].groupby(['team','pid']).k.apply(set).to_dict()
d['share5']=[sum(1 for j in range(k-5,k) if j in playedk.get((t,p),())) /5 for t,p,k in zip(d.team,d.pid,d.k)]
W=float(os.environ.get('WEIGHTED','0'))
d['w']=np.where(W>0,d.share5,1.0)
out_rows=d[reg&~d.played].assign(m_proj=lambda x:x.m_proj*x.w,c1_pts=lambda x:x.c1_pts*x.w,c1_reb=lambda x:x.c1_reb*x.w,c1_ast=lambda x:x.c1_ast*x.w)
miss=out_rows.groupby(['team','gid']).agg(miss_min=('m_proj','sum'),miss_pts=('c1_pts','sum'),miss_reb=('c1_reb','sum'),miss_ast=('c1_ast','sum')).reset_index()
d=d.merge(miss,on=['team','gid'],how='left')
for c in ['miss_min','miss_pts','miss_reb','miss_ast']: d[c]=d[c].fillna(0)
ev=d[d.played&(d.n_season>=5)&d.c1_pts.notna()].copy()
if W>0: print('weighted absences: each out teammate counts by his share of the team\'s previous 5 games')
ev['min_ratio']=ev['min']/ev.m_proj
import statsmodels.api as sm
feats={'schedule':['b2b','rest3','home'],'teammates':['miss_min_s','miss_stat_s'],'both':['b2b','rest3','home','miss_min_s','miss_stat_s']}
ev['miss_min_s']=ev.miss_min/48
res={}
fit=ev[ev.season.isin([2024,2025])]; test=ev[ev.season==2026]
sizes={s:fit_size(ev[ev.season<=2024][s].values, ev[ev.season<=2024][f'c1_{s}'].values) for s in STATS}
rng=np.random.default_rng(5)
for s in STATS:
    miss_col={'pts':'miss_pts','reb':'miss_reb','ast':'miss_ast','tpm':'miss_pts'}[s]
    for name,X in feats.items():
        for frame in (fit,test): frame['miss_stat_s']=frame[miss_col]/10
        Xf=fit[X].values; Xt=test[X].values
        glm=sm.GLM(fit[s].values,sm.add_constant(Xf),family=sm.families.Poisson(),offset=np.log(np.maximum(fit[f'c1_{s}'].values,1e-3))).fit()
        mu_t=test[f'c1_{s}'].values*np.exp(sm.add_constant(Xt,has_constant='add')@glm.params)
        base=-nb_logpmf(test[s].values,test[f'c1_{s}'].values,sizes[s]); new=-nb_logpmf(test[s].values,mu_t,sizes[s])
        diff=new-base; dates=test.date.values; ud=np.unique(dates); idx={u:np.where(dates==u)[0] for u in ud}
        bs=[]
        for _ in range(1000):
            pick=rng.choice(ud,len(ud)); ii=np.concatenate([idx[u] for u in pick]); bs.append(diff[ii].mean())
        lo,hi=np.percentile(bs,[2.5,97.5])
        res[f'{s} {name}']={'n':len(test),'nll_change':float(diff.mean()),'ci':[float(lo),float(hi)],'pass':bool(hi<0),
            'effects':{k:round(float(np.exp(v)),4) for k,v in zip(['const']+X,glm.params)}}
        print(f"{s:4s} {name:10s} NLL change {diff.mean():+.5f} [{lo:+.5f},{hi:+.5f}] {'PASS' if hi<0 else 'fail'}  multipliers {res[f'{s} {name}']['effects']}")
# minutes alone
for name,X in (('schedule',['b2b','rest3','home']),('teammates',['miss_min_s'])):
    m=sm.WLS(np.log(np.maximum(fit['min'],1)/fit.m_proj),sm.add_constant(fit[X])).fit()
    print('minutes',name,{k:round(float(np.exp(v)),4) for k,v in m.params.items()})
json.dump(res,open(os.path.join(out,'effects.json'),'w'),indent=1)
d[['gid','pid','date','season','team','name','played','n_season','m_proj','c1_pts','c1_reb','c1_ast','c1_tpm','b2b','rest3','home','miss_min','miss_pts','miss_reb','miss_ast','pts','reb','ast','tpm','min','fga','fta','tpa']].to_pickle(os.path.join(out,'proj.pkl'))
json.dump(sizes,open(os.path.join(out,'sizes.json'),'w'))
