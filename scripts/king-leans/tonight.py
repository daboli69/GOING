"""Leans for tonight's King of the Court (most points, rebounds and assists of the slate): four frozen searches averaged (research/king-leans).
python3 -I tonight.py DATA RAW   as scripts/nba-totals/tonight.py. Writes DATA/tracker/nba-leans.json: tonight's players and the running record.
Nothing here is fitted: weights, spreads and cutoffs were set on 2018-19 to 2023-24."""
import sys,os,json,tempfile,importlib.util
from datetime import datetime,timezone,timedelta
from collections import defaultdict
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import numpy as np, pandas as pd
import matchup,roster,schedule,player,highs
_s=importlib.util.spec_from_file_location('totals_tonight',os.path.join(HERE,'..','nba-totals','availability.py'));avail=importlib.util.module_from_spec(_s);_s.loader.exec_module(avail)

SPREAD=dict(matchup=.6088,roster=1.6766,schedule=.6551,player=1.2174)  # each search's usual size
UP,DOWN=.4766,-.4344                                                    # strongest fifth each way of the older nights
START='2026-12-29'
# The reasons that held up on the unseen nights: [short label, +1 good for him / -1 bad].
WHY={'regular team-mates out, more of the ball':('Regulars Out, More of the Ball',1),'team-mates back or fuller squad than lately':('Teammates Back',-1),'coming off the bench':('Off the Bench',-1),
 "has done well without tonight's missing men":('Does Well Shorthanded',1),'recent minutes cut short, should bounce back':('Minutes Due to Rise',1),'recent minutes higher than his normal':('Minutes Due to Drop',-1),
 'shares the ball with strong team-mates':('Shares the Ball With Stars',-1),'first game back after missing games':('First Game Back',-1),'strong opponent record':('Strong Opponent',-1),'weak opponent record':('Weak Opponent',1),
 'soft opponent':('Soft Defense',1),'long form above projection':('Better Over a Longer Stretch',1),'long form below projection':('Worse Over a Longer Stretch',-1),'shooting below his norm, due to rise':('Shooting Due to Rise',1)}
NUM=['minutes','points','rebounds','assists']

def project(box,dates=None):
    """Our projection from earlier games of the season, as the page makes it without betting lines (site/nba-king-core.mjs)."""
    b=box[['season','game_date','game_id','athlete_id','athlete_display_name','athlete_position_abbreviation','team_abbreviation','opponent_team_abbreviation','home_away','tonight']+NUM].copy()
    for c in NUM:b[c]=pd.to_numeric(b[c],errors='coerce').fillna(0)
    b=b[b.minutes>0].sort_values(['game_date','game_id'],kind='stable');b['pra']=b.points+b.rebounds+b.assists;out=[]
    for _,s in b.groupby('season'):
        aid,A=pd.factorize(s.athlete_id);opp,O=pd.factorize(s.opponent_team_abbreviation);day=s.game_date.to_numpy();mi=s.minutes.to_numpy(float);pra=s.pra.to_numpy(float);reb=s.rebounds.to_numpy(float);ast=s.assists.to_numpy(float)
        n=len(A);N=np.zeros(n);M=np.zeros(n);R=np.zeros(n);AS=np.zeros(n);PR=np.zeros(n);last=[[] for _ in range(n)];pos=[None]*n
        AM=np.zeros((n,len(O)));AP=np.zeros((n,len(O)));cut=np.r_[np.flatnonzero(np.r_[True,day[1:]!=day[:-1]]),len(s)];rec=s.to_dict('list')
        for a,z in zip(cut[:-1],cut[1:]):
            for i in range(a,z):pos[aid[i]]=rec['athlete_position_abbreviation'][i]
            if (dates is None or day[a] in dates) and N.any():
                spot=np.array([('PG' if N[j] and AS[j]/N[j]>=3.2 else 'SG') if pos[j] in('G','PG','SG') else ('PF' if N[j] and R[j]/N[j]>=5 else 'SF') if pos[j] in('F','PF','SF') else str(pos[j]) for j in range(n)])
                al={k:(AM[spot==k].sum(0),AP[spot==k].sum(0)) for k in set(spot)}
                for i in range(a,z):
                    j=aid[i]
                    if N[j]<5 or M[j]/N[j]<12:continue
                    m,p=al[spot[j]];o=opp[i];ease=(p[o]/m[o])/(p.sum()/m.sum()) if m[o]>400 else 1
                    pr=PR[j]/M[j]*(.5*np.mean(last[j])+.5*M[j]/N[j])*(1+.3*(min(1.15,max(.85,ease))-1))
                    out.append(dict(season=rec['season'][i],date=day[a],game_id=rec['game_id'][i],athlete_id=rec['athlete_id'][i],name=rec['athlete_display_name'][i],team=rec['team_abbreviation'][i],opp=rec['opponent_team_abbreviation'][i],home=int(rec['home_away'][i]=='home'),spot=spot[j],proj=pr,pra=pra[i],pts=rec['points'][i],reb=reb[i],ast=ast[i]))
            for i in range(a,z):
                j=aid[i];N[j]+=1;M[j]+=mi[i];R[j]+=reb[i];AS[j]+=ast[i];PR[j]+=pra[i];last[j]=last[j][-4:]+[mi[i]];AM[j,opp[i]]+=mi[i];AP[j,opp[i]]+=pra[i]
    c=pd.DataFrame(out);c['chance']=.01;c['led']=0;c['place']=c.groupby('date').proj.rank(ascending=False,method='first').astype(int);c['games_tonight']=c.groupby('date').game_id.transform('nunique');return c

def judge(games,box):
    """games.csv and players.csv rows, tonight's included -> average edge and reasons for everyone projected at 25 or more, and the chances of a new season high"""
    c=project(box);g=games.set_index('game_id');c=c[c.game_id.isin(g.index)];sp=c.game_id.map(g.home_spread_close);c['team_spread']=np.where(c.home==1,sp,-sp);c['total']=c.game_id.map(g.total_close);c['proj']=c.proj.round(3)
    with tempfile.TemporaryDirectory() as d:
        ids=lambda f:f.assign(game_id=f.game_id.astype('int64'))
        ids(c).assign(athlete_id=c.athlete_id.astype('int64')).to_csv(d+'/candidates.csv',index=False);ids(games).to_csv(d+'/games.csv',index=False);ids(box.drop(columns='tonight')).to_csv(d+'/players.csv',index=False)
        roster.main(d,d+'/roster.csv');schedule.main(d,d+'/schedule.csv');player.main(d,d+'/player.csv')
        matchup.predict(d)[['date','athlete_id','game_id','edge','lead','why']].to_csv(d+'/matchup.csv',index=False)
        r=c[c.proj>=25].copy()
        for k in SPREAD:
            e=pd.read_csv(f'{d}/{k}.csv',dtype={'athlete_id':str,'game_id':str}).drop_duplicates(['athlete_id','game_id']).rename(columns={'edge':k,'why':'why_'+k})[['athlete_id','game_id',k,'why_'+k]];r=r.merge(e,on=['athlete_id','game_id'],how='left')
        r[list(SPREAD)]=r[list(SPREAD)].fillna(0);r['size']=sum(r[k]/SPREAD[k] for k in SPREAD)/4
        try:c=highs.add(c,box);ids(c).assign(athlete_id=c.athlete_id.astype('int64')).to_csv(d+'/candidates.csv',index=False);h=highs.judge(d)
        except Exception as e:print(f'::warning::Season-high marks could not refresh: {e!r}');h=pd.DataFrame(columns=['date','game_id'])
    return r,h

def tonights(box,season,todays,report):
    """A box-score row for everyone expected to play tonight. Only that he plays and whether he starts is used, never the numbers."""
    pre=avail.expected(box,season,[(str(g['id']),g['h'],g['a']) for g in todays],report);b=box[box.season.astype(int)==season];b=b[pd.to_numeric(b.minutes,errors='coerce')>0].sort_values(['game_date','game_id'],kind='stable')
    starts=b.assign(s=b.starter.astype(str).str.lower()=='true').groupby('athlete_id').s.apply(lambda x:x.tail(10).mean()).to_dict();names=b.drop_duplicates('athlete_id',keep='last').set_index('athlete_id').athlete_display_name.to_dict();rows=[]
    for g in todays:
        for t,o,side in((g['h'],g['a'],'home'),(g['a'],g['h'],'away')):
            on=pre.get((str(g['id']),t),[]);five={p[0] for p in sorted(on,key=lambda p:(-(starts.get(p[0],0)>=.5),-p[2]))[:5]}
            for p,pos,av,_,_ in on:rows.append(dict(game_id=str(g['id']),game_date=g['date'],season=str(season),athlete_id=p,athlete_display_name=names[p],athlete_position_abbreviation=pos,team_abbreviation=t,opponent_team_abbreviation=o,home_away=side,starter='true' if p in five else 'false',did_not_play='false',minutes=av or 1,game_date_time=g['tip'],tonight=True))
    return pd.DataFrame(rows)

def record(days):
    """Players leaning up or down who went on to lead their slate, for the ten highest projected and for the rest."""
    r={k:dict(players=0,led=0) for k in('up','mid','down','restUp','restDown')}
    for d in days:
        for p in d['players']:
            k={1:'up',0:'mid',-1:'down'}[p['lean']]
            if p['place']>10:
                if k=='mid':continue
                k='rest'+k.capitalize()
            r[k]['players']+=1;r[k]['led']+=p['id'] in d['won']
    return r

def high_record(days):
    """New season highs among players who played, with the mark and without, against the baseline; and slates won."""
    r={k:dict(players=0,beat=0,expected=0.,won=0) for k in('marked','rest')}
    for d in days:
        on,beat=set(d['played']),set(d['beat'])
        for p in d['highs']:
            if p['id'] in on:x=r['marked' if p['mark'] else 'rest'];x['players']+=1;x['beat']+=p['id'] in beat;x['expected']=round(x['expected']+p['base'],4);x['won']+=p['id'] in d['won']
    return r

def main(data,raw,now=None):
    now=now or datetime.now(timezone.utc);read=avail.read;store=data+'/tracker/nba-leans.json';file=read(store,{'days':{}})
    hist=[r for r in read(data+'/nba-trends-games.json') if r[5] is not None and r[8] is not None and r[7] is not None]
    tip=lambda g:datetime.fromisoformat(g['tip'].replace('Z','+00:00'));night=(read(data+'/nba-trends.json').get('tonight') or {}).get('games',[]);todays=[g for g in night if g.get('tot') and g.get('sp') is not None and tip(g)>now]
    et=now-timedelta(hours=5);season=max([g['season'] for g in night],default=et.year+(et.month>=9))
    B=pd.concat([pd.read_csv(f'{raw}/box-{y}.csv',dtype=str,usecols=avail.KEEP+['season_type','game_date_time']) for y in(season-1,season)]);B=B[B.season_type=='2'].drop(columns='season_type');B['tonight']=False
    # Settle: the highest total of the night, once every game of it is in the box scores.
    b=B.assign(pra=sum(pd.to_numeric(B[c],errors='coerce').fillna(0) for c in NUM[1:]))
    for d,x in file['days'].items():
        n=b[b.game_date==d]
        if 'won' not in x and len(n) and set(x['games'])<=set(n.game_id):top=n.pra.max();x['won']=sorted(n[n.pra==top].athlete_id);x['pra']=int(top);x['who']=sorted(n[n.pra==top].athlete_display_name)
        if 'won' in x and 'highs' in x and 'beat' not in x and len(n):got=n[pd.to_numeric(n.minutes,errors='coerce')>0].groupby('athlete_id').pra.max();x['played']=[p['id'] for p in x['highs'] if p['id'] in got.index];x['beat']=[p['id'] for p in x['highs'] if got.get(p['id'],0)>p['high']]
    if todays:
        ids={str(g['id']) for g in todays};cols='game_id season date home away home_score away_score home_spread_close total_close'.split()
        G=pd.DataFrame([r[:9] for r in hist if r[0] not in ids and r[1]>=season-1]+[[str(g['id']),g['season'],g['date'],g['h'],g['a'],None,None,g['sp'],g['tot']] for g in todays],columns=cols)
        for c in cols[5:]:G[c]=pd.to_numeric(G[c])
        G['overtimes']=G.game_id.map(overtimes(B)).fillna(0)
        J,H=judge(G,pd.concat([B[~B.game_id.isin(ids)],tonights(B,season,todays,read(data+'/live/injuries-nba.json',{}))],ignore_index=True))
        for d in sorted({g['date'] for g in todays}):
            day=file['days'].setdefault(d,{'games':[],'players':[]});live={str(g['id']) for g in todays if g['date']==d};keep=[p for p in day['players'] if p['game'] not in live]
            for r in J[(J.date==d)&J.game_id.isin(live)].to_dict('records'):
                why=[[WHY[w][0],WHY[w][1]] for w in(r['why_'+k] for k in('roster','matchup','schedule','player')) if w in WHY]
                keep.append(dict(id=str(r['athlete_id']),name=r['name'],team=r['team'],opp=r['opp'],game=r['game_id'],proj=round(r['proj'],1),size=round(r['size'],3),lean=1 if r['size']>=UP else -1 if r['size']<=DOWN else 0,parts={k:round(r[k],2) for k in SPREAD},why=why))
            keep.sort(key=lambda p:-p['proj']);day['games']=sorted(set(day['games'])|{str(g['id']) for g in night if g['date']==d})
            for i,p in enumerate(keep):p['place']=i+1
            day['players']=keep;day['at']=stamp(now);near=[p for p in day.get('highs',[]) if p['game'] not in live]
            for r in H[(H.date.astype(str)==d)&H.game_id.astype(str).isin(live)].to_dict('records'):near.append(dict(id=str(r['athlete_id']),name=r['name'],team=r['team'],opp=r['opp'],game=str(r['game_id']),proj=round(r['proj'],1),high=int(r['high']),base=round(r['base'],4),chance=round(r['chance'],4),boost=round(r['boost'],2),mark=bool(r['mark']),why=r['why']))
            near.sort(key=lambda p:-p['chance']);day['highs']=near
    done=[x for d,x in file['days'].items() if d>=START and 'won' in x and len(x['games'])>=3];file.update(updated=stamp(now),since=START,cut=[DOWN,UP],nights=len(done),record=record(done),highs=high_record([x for x in done if 'beat' in x]))
    json.dump(file,open(store+'.tmp','w'),separators=(',',':'));os.replace(store+'.tmp',store)
    print(f"King leans: {len(todays)} games ahead, {len(done)} nights settled.")
stamp=lambda t:t.isoformat(timespec='seconds').replace('+00:00','Z')
def overtimes(box):
    """Overtimes of each game from the minutes played: 240 for a team, 25 more each overtime."""
    m=pd.to_numeric(box.minutes,errors='coerce').groupby([box.game_id,box.team_abbreviation]).sum().groupby('game_id').max();return ((m-240)/25).round().clip(0).to_dict()
if __name__=='__main__':main(sys.argv[1],sys.argv[2])
