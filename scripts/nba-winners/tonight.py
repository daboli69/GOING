"""GOING's own NBA winner forecast for tonight: three separate methods averaged (research/nba-winner), and the running record.
python3 -I tonight.py DATA RAW   DATA: site/data with nba-trends-games.json, live/slate-nba-*.json, live/injuries-nba.json, tracker/
                                 RAW: box-YYYY.csv of this season (sportsdataverse player box scores)
Writes DATA/tracker/nba-winners.json. A game's forecast is replaced until its tip and then never changed. No method reads tonight's line."""
import sys,os,json,math,glob,tempfile,hashlib
from datetime import datetime,timezone
HERE=os.path.dirname(os.path.abspath(__file__));sys.path[:0]=[HERE,os.path.join(HERE,'..','nba-totals')]
from concurrent.futures import ProcessPoolExecutor
import pandas as pd
import teams,players,market
from availability import expected,read
START='2026-12-30';LAST=2026     # last season in the stored history
COLS='game_id season date home away home_score away_score home_spread_close total_close overtimes'.split()
METHODS=dict(teams=teams,players=players,market=market)
logit=lambda p:math.log(p/(1-p))
clip=lambda p:min(.995,max(.005,p))
def history():
    return pd.read_csv(HERE+'/games-2019-2026.csv.xz',dtype=str),pd.read_csv(HERE+'/players-2019-2026.csv.xz',dtype=str,keep_default_na=False).assign(starter=lambda p:p.starter.map({'1':'true','0':'false'}))
def run(k,d): METHODS[k].main(d,f'{d}/{k}.csv')
def forecast(done,box,todays,pre):
    """done: this season's finished games (COLS), box: its box scores, todays: [id,date,home,away], pre: who should play"""
    G,P=history();season=LAST+1 if not len(done) else int(done.season.max())
    ahead=pd.DataFrame([[i,season,d,h,a,None,None,None,None,0] for i,d,h,a in todays],columns=COLS)
    rows=[dict(game_id=i,game_date=d,athlete_id=p,athlete_position_abbreviation=pos,team_abbreviation=t,home_away='home' if t==h else 'away',starter='true' if five else 'false',minutes='1')
        for i,d,h,a in todays for t in (h,a) for p,pos,_,five,_ in pre.get((i,t),[])]
    with tempfile.TemporaryDirectory() as d:
        pd.concat([G,done.astype(object),ahead.astype(object)]).to_csv(d+'/games.csv',index=False)
        pd.concat([P,box[[c for c in P if c in box]],pd.DataFrame(rows)]).to_csv(d+'/players.csv',index=False)
        out={}
        with ProcessPoolExecutor(3) as pool: list(pool.map(run,METHODS,[d]*3))
        for k in METHODS:
            out[k]=pd.read_csv(f'{d}/{k}.csv',dtype={'game_id':str}).set_index('game_id')
    r={}
    for i,*_ in todays:
        parts={k:clip(float(o.p_home[i])) for k,o in out.items()}
        r[i]=dict(p=round(1/(1+math.exp(-sum(map(logit,parts.values()))/3)),4),margin=round(sum(float(o.margin[i]) for o in out.values())/3,1),parts={k:round(p,4) for k,p in parts.items()})
    return r
def tally(rows):
    """winners picked and log loss, for the average and each method, on the games that are over"""
    ll=lambda p,y:-math.log(clip(p if y else 1-p));f=dict(all=lambda g:g['p'],**{k:(lambda g,k=k:g['parts'][k]) for k in METHODS})
    return {k:dict(won=sum((h(g)>=.5)==g['homeWon'] for g in rows),games=len(rows),logLoss=round(sum(ll(h(g),g['homeWon']) for g in rows)/len(rows),4)) for k,h in f.items()} if rows else {}
def main(data,raw,now=None):
    now=now or datetime.now(timezone.utc);stamp=now.isoformat(timespec='seconds').replace('+00:00','Z');store=data+'/tracker/nba-winners.json';file=read(store,{'games':{}})
    hist=[r for r in read(data+'/nba-trends-games.json') if r[5] is not None and r[6] is not None and r[1]>LAST]
    final={str(r[0]):r for r in hist}
    for i,g in file['games'].items():
        r=final.get(i)
        if r and r[5]!=r[6]: g.update(hs=r[5],**{'as':r[6]},homeWon=r[5]>r[6],close=r[7])
    tip=lambda g:datetime.fromisoformat(g['iso'].replace('Z','+00:00'));todays=[]
    for f in sorted(glob.glob(data+'/live/slate-nba-????-??-??.json')):
        day=f[-15:-5]
        for g in read(f,[]):
            if g.get('status') in ('FUT','PRE') and tip(g)>now and (tip(g)-now).total_seconds()<30*3600 and str(g['id']) not in final: todays.append((str(g['id']),day,g['h'],g['a'],g))
    first=min((t[1] for t in todays),default=None);todays=[t for t in todays if t[1]==first]     # one day at a time: tomorrow needs tonight's results
    if todays:
        done=pd.DataFrame([[str(r[0]),*r[1:9],0] for r in hist if r[2]<first],columns=COLS);season=int(done.season.max())
        B=pd.read_csv(f'{raw}/box-{season}.csv',dtype=str,keep_default_na=False);B=B[B.season_type=='2'];B=B[B.game_id.isin(done.game_id)]
        both=B[pd.to_numeric(B.minutes,errors='coerce')>0].groupby('game_id').team_abbreviation.nunique();B=B[B.game_id.isin(both[both==2].index)]
        pre=expected(B,season,[(i,h,a) for i,_,h,a,_ in todays],read(data+'/live/injuries-nba.json',{}))
        # Same results, box scores and lineups as last time: the forecast cannot change, so the 50 seconds are saved.
        seen=hashlib.md5(json.dumps([sorted(done.game_id),sorted(done.game_id[done.home_spread_close.notna()]),B.game_id.nunique(),sorted((i,t,p,f) for (i,t),x in pre.items() for p,_,_,f,_ in x)]).encode()).hexdigest()
        if file.get('seen')!=seen or any(t[0] not in file['games'] for t in todays):
            for i,x in forecast(done,B,[t[:4] for t in todays],pre).items():
                d,h,a,g=next(t[1:] for t in todays if t[0]==i);file['games'][i]=dict(date=d,tip=g['iso'],h=h,a=a,**x,at=stamp)
            file['seen']=seen
    over=[g for g in file['games'].values() if 'homeWon' in g]
    file.update(updated=stamp,since=START,record=tally(over));lined=[g for g in over if g.get('close')]
    if lined: file['record']['favorite']=dict(won=sum((g['close']<0)==g['homeWon'] for g in lined),games=len(lined))
    json.dump(file,open(store+'.tmp','w'),separators=(',',':'));os.replace(store+'.tmp',store)
    print(f'NBA winners: {len(todays)} games ahead, {len(over)} graded.')
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
