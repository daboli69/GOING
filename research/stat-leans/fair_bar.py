# The box scores list only some of the men who are out, so the bar in data.py misses many absences that the site's own projection sees in the injury report.
# This rebuilds the bar with every absent regular counted (the site's rule) and compares again. python3 fair_bar.py DATA_DIR PARAMS.json ALL.csv OUTDIR
import sys,json,numpy as np,pandas as pd
from collections import defaultdict
D,PA,F,O=sys.argv[1:];R=pd.read_csv(D+'/rows.csv');P=pd.read_csv(D+'/players.csv',usecols=['game_id','game_date','season','athlete_id','team_abbreviation','did_not_play','minutes'],low_memory=False)
P=P[P.season>=2020];P['on']=(P.did_not_play.astype(str).str.upper()!='TRUE')&(pd.to_numeric(P.minutes,errors='coerce').fillna(0)>0);P=P.sort_values(['game_date','game_id'],kind='stable')
last={}   # athlete -> team, minutes, points, rebounds, assists of his latest row
rows={(g,a):v for g,a,*v in R[['game_id','athlete_id','proj_min','base_pts','base_reb','base_ast']].itertuples(index=False)};team={};roster=defaultdict(set);out={};season=None
for (d,g),x in P.groupby(['game_date','game_id'],sort=True):
    if x.season.iloc[0]!=season:season=x.season.iloc[0];last={};team={};roster=defaultdict(set)
    for t,y in x.groupby('team_abbreviation'):
        on=set(y.athlete_id[y.on]);v=[last[a] for a in roster[t] if team.get(a)==t and a not in on and a in last and last[a][0]>=24];out[g,t]=(len(v),*np.sum(v,axis=0)) if v else (0,0,0,0,0)
        for a in on:
            if team.get(a)!=t:team[a]=t;roster[t].add(a)
            if (g,a) in rows:last[a]=rows[g,a]
N=np.array([out.get(k,(0,0,0,0,0)) for k in zip(R.game_id,R.team)],float);print('regulars out a game: listed %.2f, all %.2f'%(R.groupby(['game_id','team']).regulars_out.first().mean(),pd.Series(N[:,0]).groupby([R.game_id,R.team]).first().mean()))
E=dict(pts=(1.1364,.9979,'pts',2),reb=(1.0914,1.0243,'reb',3),ast=(1.0631,1.1665,'ast',4),tpm=(1.0763,1.0141,'pts',2));ALL=['pts','reb','ast','tpm','stl','blk'];CO=dict(pra=ALL[:3],pr=ALL[:2],pa=['pts','ast'],ra=ALL[1:3],sb=ALL[4:]);new={};old=R.season<=2024
for s in ALL:
    b=R['base_'+s].to_numpy()
    if s in E:e=E[s];b=b*e[0]**((N[:,1]-R.out_min)/48)*e[1]**((N[:,e[3]]-R['out_'+e[2]])/10)
    new[s]=np.array(b)
for c,v in CO.items():new[c]=sum(new[s] for s in v)
X=pd.read_csv(F).set_index(['stat','game_id','athlete_id']).boost;ix=pd.MultiIndex.from_arrays([R.game_id,R.athlete_id]);P0=json.load(open(PA));Q=[]
from scipy.stats import nbinom
for s in new:
    new[s]=np.array(new[s]*(R.loc[old,s].sum()/new[s][old.to_numpy()].sum()));b0=R['base_'+s].to_numpy(copy=True);mu=b0*np.exp(X.loc[s].reindex(ix).to_numpy());bo=np.log(mu/new[s]);Q.append(pd.DataFrame(dict(date=R.date,athlete_id=R.athlete_id,game_id=R.game_id,stat=s,boost=bo,adj_over=0.,adj_under=0.)));R['base_'+s]=new[s]
    r=np.exp(P0[s]['c0']+P0[s]['c1']*np.log(new[s]));K=np.arange(0,90)+.5;A=np.stack([nbinom.sf(np.floor(x),r,r/(r+new[s])) for x in K]);i=np.abs(A-.5).argmin(0);n=np.arange(len(R));lo=(A>=.72).sum(0)-1;hi=(A>.28).sum(0)
    R['line_'+s]=K[i];R['p_'+s]=A[i,n];R['easy_over_'+s]=np.where(lo>=0,K[lo],np.nan);R['p_easy_over_'+s]=np.where(lo>=0,A[lo,n],np.nan);R['easy_under_'+s]=K[hi];R['p_easy_under_'+s]=1-A[hi,n]
R.to_csv(O+'/rows.csv',index=False);pd.concat(Q).to_csv(O+'/all.csv',index=False)
