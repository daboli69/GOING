"""python3 predict.py DATA_DIR OUT.csv
Three-part rule for a new season-high PRA tonight:
 relief: season usage (FGA + .44 FTA + TOV a game) of absent regulars (24+ min, 5+ games, at most 25 team games missed),
         minus the average of that same number over the games this player has already played this season
 pace:   opponent possessions a game above league average, shrunk with 10 average games
 ret:    1 if he himself missed 3+ team games in a row right before tonight
"""
import os,sys
for k in('OMP_NUM_THREADS','OPENBLAS_NUM_THREADS'): os.environ[k]='1'
import numpy as np, pandas as pd
from collections import defaultdict
# fitted on 2019-2024, then multiplied by SHRINK; ret halved first (only 8 new highs behind it)
W=dict(relief=0.0288,pace=0.1189,ret=-0.5673,const=-0.2298); SHRINK=.9; CAP=1.75
def features(D):
    c=pd.read_csv(D+'/candidates.csv'); c=c[(c.proj>=20)&(c.gp>=10)].copy()
    p=pd.read_csv(D+'/players.csv',low_memory=False)
    num=['minutes','points','offensive_rebounds','turnovers','field_goals_attempted','free_throws_attempted']
    for k in num: p[k]=pd.to_numeric(p[k],errors='coerce').fillna(0)
    p=p[p.did_not_play.astype(str).str.lower()!='true'].drop_duplicates(['game_id','athlete_id'])  # who took part; nothing else of tonight is read before tonight's rows are done
    p['use']=p.field_goals_attempted+.44*p.free_throws_attempted+p.turnovers
    pg={k:list(v.itertuples(index=False,name=None)) for k,v in p[['game_id','athlete_id','team_abbreviation','minutes','use','offensive_rebounds']].groupby('game_id')}
    cg={k:list(v[['athlete_id','team','opp']].itertuples(name=None)) for k,v in c.groupby('game_id')}
    G=pd.read_csv(D+'/games.csv').sort_values(['date','game_id']); out={}; cur=None
    for (season,date),day in G.groupby(['season','date'],sort=True):
        if season!=cur: P={}; T=defaultdict(lambda:[0,0.]); cur=season    # T: games, possessions
        ros=defaultdict(list); ou={}
        for a,s in P.items():
            if s['n']>=5 and s['m']/s['n']>=24: ros[s['team']].append((a,s))
        N=sum(v[0] for v in T.values()); lp=sum(v[1] for v in T.values())/N if N else 100.
        day=[r for r in day.itertuples() if r.game_id in pg]
        for r in day:
            here={x[1] for x in pg[r.game_id]}
            for t in(r.home,r.away): ou[r.game_id,t]=sum(s['use']/s['n'] for a,s in ros.get(t,[]) if a not in here and T[t][0]-s['tn']<=25)
            for ix,a,t,o in cg.get(r.game_id,[]):
                if a not in P or (r.game_id,t) not in ou: continue
                s=P[a]; out[ix]=(ou[r.game_id,t]-s['os']/s['n'],(T[o][1]+10*lp)/(T[o][0]+10)-lp,float(s['team']==t and T[t][0]-s['tn']>=3))
        for r in day:                                                     # results enter only after the whole date
            box=[x for x in pg[r.game_id] if x[3]>0]
            if not {r.home,r.away}<={x[2] for x in box}: continue
            ps=sum(x[4]-x[5] for x in box)/2
            for t in(r.home,r.away): T[t][0]+=1; T[t][1]+=ps
            for _,a,t,m,u,_o in box:
                s=P.setdefault(a,dict(n=0,m=0.,use=0.,os=0.)); s['n']+=1; s['m']+=m; s['use']+=u; s['os']+=ou.get((r.game_id,t),0.); s['team']=t; s['tn']=T[t][0]
    F=pd.DataFrame.from_dict(out,orient='index',columns=['relief','pace','ret'])
    return c.join(F)
def main(D,O):
    c=features(D); ok=c.relief.notna(); q={k:(W[k]*c[k]).fillna(0) for k in('relief','pace','ret')}
    c['boost']=np.where(ok,(SHRINK*(W['const']+q['relief']+q['pace']+q['ret'])).clip(-CAP,CAP),0).round(4); c['lead']=0.
    c['why']=np.where(c.boost<=.05,'',np.where(q['relief']>=q['pace'],'Regular teammates out tonight','Fast-paced opponent'))
    c[['date','athlete_id','game_id','boost','lead','why']].to_csv(O,index=False)
if __name__=='__main__': main(*sys.argv[1:3])
