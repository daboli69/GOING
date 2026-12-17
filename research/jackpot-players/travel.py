"""Travel, time zones, altitude and back-to-back order on player props (TRAVEL_PREREG.md).
Usage: python3 -I travel.py PG.pkl PROJ.pkl SIZES.json OUT_DIR
PG.pkl: build_dataset.py output; PROJ.pkl and SIZES.json: effects.py outputs (C1-D means and existing effects)."""
import sys, os, json, math
import numpy as np, pandas as pd
import statsmodels.api as sm
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.join(HERE,'..','nba-opportunity'))
from model import nb_logpmf
pg,projp,sizesp,out=sys.argv[1:5]; os.makedirs(out,exist_ok=True)
# Arena latitude, longitude, standard UTC offset, altitude (going-labs nba_lab/strength.py)
ARENAS={'ATL':(33.757,-84.396,-5,0),'BKN':(40.683,-73.976,-5,0),'BOS':(42.366,-71.062,-5,0),'CHA':(35.225,-80.839,-5,0),
 'CHI':(41.881,-87.674,-6,0),'CLE':(41.497,-81.688,-5,0),'DAL':(32.790,-96.810,-6,0),'DEN':(39.749,-105.008,-7,1),
 'DET':(42.341,-83.055,-5,0),'GS':(37.768,-122.388,-8,0),'HOU':(29.751,-95.362,-6,0),'IND':(39.764,-86.155,-5,0),
 'LAC':(33.945,-118.341,-8,0),'LAL':(34.043,-118.267,-8,0),'MEM':(35.138,-90.051,-6,0),'MIA':(25.781,-80.188,-5,0),
 'MIL':(43.045,-87.917,-6,0),'MIN':(44.979,-93.276,-6,0),'NO':(29.949,-90.082,-6,0),'NY':(40.751,-73.993,-5,0),
 'OKC':(35.463,-97.515,-6,0),'ORL':(28.539,-81.384,-5,0),'PHI':(39.901,-75.172,-5,0),'PHX':(33.446,-112.071,-7,0),
 'POR':(45.532,-122.667,-8,0),'SA':(29.427,-98.438,-6,0),'SAC':(38.580,-121.500,-8,0),'TOR':(43.643,-79.379,-5,0),
 'UTAH':(40.768,-111.901,-7,1),'WSH':(38.898,-77.021,-5,0)}
def km(a,b):
    p1,p2=math.radians(a[0]),math.radians(b[0]);dl=math.radians(b[1]-a[1])
    return 6371*math.acos(min(1,max(-1,math.sin(p1)*math.sin(p2)+math.cos(p1)*math.cos(p2)*math.cos(dl))))
d=pd.read_pickle(pg)
g=d.groupby(['team','gid']).agg(date=('date','first'),opp=('opp','first'),ha=('home_away','first'),season=('season','first')).reset_index()
g['home']=g.ha.astype(str).str.lower()=='home'
bubble=(g.season==2020)&(g.date>='2020-07-01')
g['venue']=np.where(g.home,g.team,g.opp)
g=g.sort_values(['team','date'])
rows=[]
for team,t in g.groupby('team'):
    prev=None
    for r in t.itertuples():
        here=ARENAS.get(r.venue); f={'team':team,'gid':r.gid}
        if prev is not None and here and prev[1]:
            days=(r.date-prev[0]).days
            f['travel_1000km']=km(prev[1],here)/1000 if days<=4 else 0.0
            shift=here[2]-prev[1][2] if days<=4 else 0
            f['tz_east']=max(0,shift); f['tz_west']=max(0,-shift)
            f['b2b']=float(days==1)
            f['b2b_HA']=float(days==1 and prev[2] and not r.home); f['b2b_AH']=float(days==1 and not prev[2] and r.home)
            f['b2b_AA']=float(days==1 and not prev[2] and not r.home)
        f['altitude_away']=float(bool(here and here[3]) and not r.home)
        rows.append(f); prev=(r.date,here,r.home)
    # 3 games in 4 nights
tf=pd.DataFrame(rows)
g2=g.merge(tf,on=['team','gid'],how='left')
g2=g2.sort_values(['team','date'])
g2['in4']=g2.groupby('team').date.transform(lambda s: s.apply(lambda x: ((s>=x-pd.Timedelta(days=3))&(s<=x)).sum()))
g2['three_in_four']=(g2.in4>=3).astype(float)
P=pd.read_pickle(projp); SZ=json.load(open(sizesp)); E=json.load(open(os.path.join(os.path.dirname(projp),'effects.json')))
P=P.merge(g2[['team','gid','travel_1000km','tz_east','tz_west','b2b_HA','b2b_AH','b2b_AA','altitude_away','three_in_four']],on=['team','gid'],how='left')
for c in ['travel_1000km','tz_east','tz_west','b2b_HA','b2b_AH','b2b_AA','altitude_away','three_in_four']: P[c]=P[c].fillna(0)
ev=P[P.played&(P.n_season>=5)&P.c1_pts.notna()].copy()
STATS=['pts','reb','ast','tpm']
def base_mean(fr,s):
    e=E[f'{s} both']['effects']; miss={'pts':fr.miss_pts,'reb':fr.miss_reb,'ast':fr.miss_ast,'tpm':fr.miss_pts}[s]
    return fr['c1_'+s]*e['const']*e['b2b']**fr.b2b*e['rest3']**fr.rest3*e['home']**fr.home*e['miss_min_s']**(fr.miss_min/48)*e['miss_stat_s']**(miss/10)
T=['travel_1000km','tz_east','tz_west','b2b_HA','b2b_AH','b2b_AA','altitude_away','three_in_four']
fit=ev[ev.season.isin([2024,2025])].copy(); test=ev[ev.season==2026].copy()
rng=np.random.default_rng(17); res={}
print('Exposure in the 2026 test season (player-games):',{c:int((test[c]>0).sum()) for c in T})
for s in STATS+['min']:
    if s=='min':
        yf,yt=fit['min'].values,test['min'].values; of,ot=fit.m_proj.values,test.m_proj.values
    else:
        yf,yt=fit[s].values,test[s].values; of,ot=base_mean(fit,s).values,base_mean(test,s).values
    glm=sm.GLM(yf,sm.add_constant(fit[T].values),family=sm.families.Poisson(),offset=np.log(np.maximum(of,1e-3))).fit()
    mult={k:round(float(np.exp(v)),4) for k,v in zip(['const']+T,glm.params)}
    pv={k:round(float(v),4) for k,v in zip(['const']+T,glm.pvalues)}
    if s=='min':
        res[s]={'multipliers':mult,'p_fit':pv}; print('minutes multipliers',mult); continue
    mu=ot*np.exp(sm.add_constant(test[T].values,has_constant='add')@glm.params)
    # same intercept-only recalibration for the baseline, so the comparison isolates the travel terms
    g0=sm.GLM(yf,np.ones((len(yf),1)),family=sm.families.Poisson(),offset=np.log(np.maximum(of,1e-3))).fit()
    mu0=ot*np.exp(g0.params[0])
    diff=-nb_logpmf(yt,np.maximum(mu,.05),SZ[s])+nb_logpmf(yt,np.maximum(mu0,.05),SZ[s])
    dates=test.date.values; ud=np.unique(dates); idx={u:np.where(dates==u)[0] for u in ud}
    bs=sorted(diff[np.concatenate([idx[u] for u in rng.choice(ud,len(ud))])].mean() for _ in range(1000))
    lo,hi=bs[25],bs[974]
    res[s]={'n_test':len(test),'nll_change':float(diff.mean()),'ci':[float(lo),float(hi)],'pass':bool(hi<0),'multipliers':mult,'p_fit':pv}
    print(f"{s:4s} NLL change {diff.mean():+.5f} [{lo:+.5f},{hi:+.5f}] {'PASS' if hi<0 else 'fail'}  {mult}")
json.dump(res,open(os.path.join(out,'travel.json'),'w'),indent=1)
P[['gid','pid','team','date','season']+T].to_pickle(os.path.join(out,'travel_features.pkl'))
g2.to_pickle(os.path.join(out,'team_spots.pkl'))
