"""Who should play tonight, from this season's box scores and the injury report. Shared by the over/under leans and scripts/king-leans."""
import os,re,json,unicodedata
from collections import defaultdict
import pandas as pd

KEEP=['game_id','game_date','season','athlete_id','athlete_display_name','athlete_position_abbreviation','team_abbreviation','opponent_team_abbreviation','home_away','starter','did_not_play','minutes','points','field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','rebounds','assists','steals','blocks','turnovers','fouls']
OUT=re.compile(r'^(out|doubtful|inactive|injured reserve|suspended|suspension|not with team)$',re.I)
name=lambda s:re.sub(r'[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()))
read=lambda p,d=None:json.load(open(p)) if os.path.exists(p) else d

def expected(box,season,todays,report):
    """Who should play tonight and start: this season's players of each team, less those listed out."""
    b=box[(box.season.astype(int)==season)].copy();b['min']=pd.to_numeric(b.minutes,errors='coerce').fillna(0);b=b[b['min']>0].sort_values(['game_date','game_id'],kind='stable')
    status={name(p['name']):p.get('status') or '' for t in report.values() for p in t}
    latest={};avg=defaultdict(float);games=defaultdict(list);starts={}
    for gid,t,a,n,pos,mi,s in zip(b.game_id,b.team_abbreviation,b.athlete_id,b.athlete_display_name,b.athlete_position_abbreviation,b['min'],b.starter):
        if not games[t] or games[t][-1]!=gid: games[t].append(gid);starts[t]=[]
        latest[a]=(t,n,pos,len(games[t]));avg[a]+=.15*(mi-avg[a]) if avg[a] else mi
        if str(s).lower()=='true': starts[t].append(a)
    pre={}
    for gid,h,a in todays:
        for t in (h,a):
            on={}
            for p,(team,n,pos,seen) in latest.items():
                if team!=t: continue
                st=status.get(name(n))
                # Not on the report but absent for three games: not in the rotation, so he is not expected back tonight.
                if (st and OUT.match(st.strip())) or (st is None and len(games[t])-seen>=3): continue
                on[p]=pos
            five=[p for p in starts.get(t,[]) if p in on];five=(five+sorted((p for p in on if p not in five),key=lambda p:-avg[p]))[:5]
            if on: pre[gid,t]=[(p,pos,avg[p],p in five,0) for p,pos in on.items()]
    return pre
