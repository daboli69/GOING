"""Tonight's over/under leans: three frozen methods averaged (research/nba-totals), and the running record.
python3 -I tonight.py DATA RAW   DATA: site/data with nba-trends.json, nba-trends-games.json, live/injuries-nba.json, tracker/
                                 RAW: box-YYYY.csv of this season and the last one (sportsdataverse player box scores)
Writes DATA/tracker/nba-totals.json. Nothing here is fitted: weights, cutoffs and spreads were set on 2018-19 to 2023-24."""
import sys,os,json,re,tempfile,unicodedata,math
from datetime import datetime,timezone
from collections import defaultdict
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np, pandas as pd
import score,players,schedule

SPREAD=dict(score=.7929,players=.8492,schedule=.8079)   # each method's usual size
LEAN,STRONG=.954,1.251                                   # strongest 20% and 10% of the older games
START='2026-12-29'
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

def edges(games,box,pre):
    """edge of each method for the games without a score"""
    out={};want=set(games[games.home_score.isna()].game_id)
    with tempfile.TemporaryDirectory() as d:
        cols='game_id,season,date,home,away,home_score,away_score,home_spread_close,total_close,overtimes'.split(',')
        games[cols].to_csv(d+'/games.csv',index=False);schedule.main(d,d+'/c.csv',want)
        # The box scores can be a day late. A game without one would look as if everybody had sat out.
        full=box[pd.to_numeric(box.minutes,errors='coerce')>0].groupby('game_id').team_abbreviation.nunique();ok=games.game_id.isin(full[full==2].index)|games.game_id.isin(want)
        games[ok&(games.season>=games.season.max()-1)][cols].to_csv(d+'/games.csv',index=False);box.to_csv(d+'/players.csv',index=False)
        score.main(d,d+'/a.csv');players.main(d,d+'/b.csv',pre)
        for k,f in (('score','a'),('players','b'),('schedule','c')):
            e=pd.read_csv(f'{d}/{f}.csv',dtype={'game_id':str}).set_index('game_id').edge;out[k]={g:float(e.get(g,0)) for g in want}
    return out

def lean(parts):
    x=sum(parts[k]/SPREAD[k] for k in SPREAD)/3
    return x,('Over' if x>0 else 'Under') if abs(x)>=LEAN else None,abs(x)>=STRONG

def tally(rows):
    w=sum(r['won'] is True for r in rows);l=sum(r['won'] is False for r in rows);return dict(w=w,l=l,units=round(w*100/110-l,2))

def main(data,raw,now=None):
    now=now or datetime.now(timezone.utc);store=data+'/tracker/nba-totals.json';file=read(store,{'games':{}})
    trends=read(data+'/nba-trends.json');hist=[r for r in read(data+'/nba-trends-games.json') if r[5] is not None and r[8] is not None]
    # Settle what is over.
    final={r[0]:r for r in hist}
    for i,g in file['games'].items():
        r=final.get(i)
        if r and 'points' not in g:
            g['points']=r[5]+r[6];d=g['points']-g['total'];g['won']=None if d==0 or not g['lean'] else (d>0)==(g['lean']=='Over');g['close']=r[8]
    tip=lambda g:datetime.fromisoformat(g['tip'].replace('Z','+00:00'))
    todays=[g for g in (trends.get('tonight') or {}).get('games',[]) if g.get('tot') and g.get('sp') is not None and tip(g)>now]
    if todays:
        season=max(g['season'] for g in todays);cols='game_id season date home away home_score away_score home_spread_close total_close'.split()
        ids={str(g['id']) for g in todays}
        G=pd.DataFrame([r[:9] for r in hist if r[0] not in ids and r[7] is not None]+[[str(g['id']),g['season'],g['date'],g['h'],g['a'],None,None,g['sp'],g['tot']] for g in todays],columns=cols)
        for c in cols[5:]: G[c]=pd.to_numeric(G[c])
        G['overtimes']=0
        B=pd.concat([pd.read_csv(f'{raw}/box-{y}.csv',dtype=str,usecols=KEEP+['season_type']) for y in (season-1,season)]);B=B[B.season_type=='2'].drop(columns='season_type')
        pre=expected(B,season,[(str(g['id']),g['h'],g['a']) for g in todays],read(data+'/live/injuries-nba.json',{}))
        e=edges(G,B,pre)
        for g in todays:
            i=str(g['id']);p={k:round(e[k][i],3) for k in e};x,side,strong=lean(p)
            file['games'][i]=dict(id=i,date=g['date'],tip=g['tip'],h=g['h'],a=g['a'],total=g['tot'],spread=g['sp'],parts=p,size=round(x,3),lean=side,strong=strong,at=now.isoformat(timespec='seconds').replace('+00:00','Z'))
    done=[g for g in file['games'].values() if g.get('won') is not None and g['date']>=START]
    file.update(updated=now.isoformat(timespec='seconds').replace('+00:00','Z'),since=START,cut=LEAN,strong=STRONG,record=dict(all=tally(done),strong=tally([g for g in done if g['strong']]),over=tally([g for g in done if g['lean']=='Over']),under=tally([g for g in done if g['lean']=='Under'])))
    json.dump(file,open(store+'.tmp','w'),separators=(',',':'));os.replace(store+'.tmp',store)
    print(f"NBA totals: {len(todays)} games ahead, {sum(1 for g in todays if file['games'][str(g['id'])]['lean'])} leans; {len(done)} settled.")
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
