# Held-back nights with what was known before betting for everybody, sitters included.
import sys,json,re,numpy as np,pandas as pd
sys.path.insert(0,'/tmp/claude-0/s/827694363349/scratchpad/fj');S='/tmp/claude-0/s/827694363349/scratchpad/'
from scipy.stats import nbinom
I={'game_id':str,'athlete_id':str,'game':str};H=pd.read_csv('legs.csv.gz',dtype=I,low_memory=False);F=pd.read_csv(S+'fj/find/legs.csv.gz',dtype=I,low_memory=False)
R=pd.read_csv(S+'st/full/rows.csv',dtype=I);R=R[R.season==2027].sort_values('date');A=pd.read_csv(S+'st/out/all-full.csv',dtype=I);K=['pts','reb','ast','tpm','pra'];base=['base_'+s for s in K]
P=pd.read_csv(S+'st/full/players.csv',dtype=str);P=P[P.season=='2027'];P['d']=P.game_date.str[:10];P['played']=pd.to_numeric(P.minutes,errors='coerce').fillna(0)>0
legs=pd.concat([F,H]);play=legs[legs.void==0].groupby(['date','team']).athlete_id.agg(set).to_dict()
team={};[team.setdefault(t,{}).setdefault(d,set()) for t,d in zip(P.team_abbreviation,P.d)]
for a,t,d,ok in zip(P.athlete_id,P.team_abbreviation,P.d,P.played):
    if ok:team[t][d].add(a)
for (d,t),s in play.items():team.setdefault(t,{}).setdefault(d,set()).update(s)
pj=json.load(open(S+'st/params.json'));ex=json.load(open('trk/nba-stat-leans.json'))['days'].get('2026-12-29',{}).get('players',[]);l29={(str(p['id']),s):p['s'][s][1] for p in ex for s in p['s'] if s in K}
info={}
for d,a,t in H[['date','athlete_id','team']].drop_duplicates().itertuples(index=False):
    last=R[(R.athlete_id==a)&(R.date<d)].tail(1);days=sorted(x for x in team.get(t,{}) if x<d);r=(pd.Timestamp(d)-pd.Timestamp(days[-1])).days if days else np.nan
    # missed his team's last game; players never seen this season are unknown
    info[d,a]=(last[base].iloc[0].to_dict() if len(last) else {},r,int(bool(days) and a not in team[t][days[-1]]))
rows=[]
for i,(d,a,s) in enumerate(zip(H.date,H.athlete_id,H.s)):rows.append(info[d,a])
H['rest2']=[x[1] for x in rows];H['missed_last']=[x[2] for x in rows];gap=H.base_pts.isna()
for b in base:H.loc[gap,b]=[x[0].get(b,np.nan) for x,g in zip(rows,gap) if g]
H['rest']=H.rest.where(H.rest.notna(),H.rest2);H['lean']=[l29.get((a,s),0) if (d=='2026-12-29') else (0 if pd.isna(l) else l) for d,a,s,l in zip(H.date,H.athlete_id,H.s,H['lean'])]
m=sum((H['base_'+s].where(H.s==s,0) for s in K[:4]),0);c0=H.s.map(lambda s:pj[s]['c0']);c1=H.s.map(lambda s:pj[s]['c1'])
for n,mm in(('model_plain',m),('model_lean',m*np.exp(H['lean']))):
    z=np.exp(c0+c1*np.log(np.maximum(mm,.02)));o=nbinom.sf(np.floor(H.line),z,z/(z+mm));H[n]=np.where(m.isna(),np.nan,np.where(H.side=='Over',o,1-o))
H.to_csv('legs2.csv.gz',index=False);p=H.drop_duplicates(['date','athlete_id']);print(p.groupby(['missed_last',p.rest==1]).agg(n=('void','size'),sat=('void','mean')));print(p.groupby('date').agg(n=('void','size'),games=('game','nunique'),sat=('void','mean'),proj=('base_pts',lambda x:x.notna().mean())))
