# Shared games.csv and players.csv for the three methods: S has kt/ (inputs of research/king-trends) and ou/ (output). S=folder/ python3 data.py
import csv,json,os
S=os.environ['S'];box=json.load(open(S+'kt/box.json'));old=json.load(open(S+'kt/old-lines.json'));t=json.load(open(S+'kt/trg.json'));t=t if isinstance(t,list) else t['games'];T={r[0]:r for r in t}
from collections import Counter,defaultdict
C=Counter(g[2] for g in box['g'].values())
G={i:g for i,g in box['g'].items() if C[g[2]]>50 and C[g[3]]>50}
score=defaultdict(int);mins=defaultdict(float)
P={'find':[],'full':[]};head=None
keep=['game_id','game_date','game_date_time','season','athlete_id','athlete_display_name','athlete_position_abbreviation','team_abbreviation','opponent_team_abbreviation','home_away','starter','did_not_play','minutes','points','field_goals_made','field_goals_attempted','three_point_field_goals_made','three_point_field_goals_attempted','free_throws_made','free_throws_attempted','offensive_rebounds','defensive_rebounds','rebounds','assists','steals','blocks','turnovers','fouls']
for y in range(2019,2028):
    for r in csv.DictReader(open(f'{S}kt/raw/box-{y}.csv')):
        if r['game_id'] not in G or r['season_type']!='2':continue
        head=head or [k for k in keep if k in r];row=[r[k] for k in head]
        try:score[r['game_id'],r['team_abbreviation']]+=int(float(r['points'] or 0));mins[r['game_id'],r['team_abbreviation']]+=float(r['minutes'] or 0)
        except ValueError:pass
        P['full'].append(row)
        if y<2025:P['find'].append(row)
rows=[]
for i,(y,d,h,a) in sorted(G.items(),key=lambda x:(x[1][1],x[0])):
    o=T.get(i);hs,as_=(o[5],o[6]) if o else (score[i,h],score[i,a]);sp,tot=(o[7],o[8]) if o else (old.get(i) or [None,None])[:2]
    if not hs or not as_:continue
    ot=max(0,round((mins[i,h]-240)/25));rows.append([i,y,d,h,a,hs,as_,sp,tot,ot])
for n in P:
    with open(f'{S}ou/{n}/games.csv','w') as f:
        w=csv.writer(f);w.writerow('game_id,season,date,home,away,home_score,away_score,home_spread_close,total_close,overtimes'.split(','));w.writerows(r for r in rows if n=='full' or r[1]<2025)
    with open(f'{S}ou/{n}/players.csv','w') as f:w=csv.writer(f);w.writerow(head);w.writerows(P[n])
import statistics as st
for y in range(2019,2028):
    q=[r for r in rows if r[1]==y];l=[r for r in q if r[8]];d=[r[5]+r[6]-r[8] for r in l];print(y,len(q),'lines',len(l),'over',round(sum(x>0 for x in d)/max(1,sum(x!=0 for x in d)),3),'mean',round(st.mean(d),2),'sd',round(st.pstdev(d),1),'OT',sum(r[9]>0 for r in q))
