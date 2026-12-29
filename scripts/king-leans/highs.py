"""Who is about to set a new season high in points + rebounds + assists (research/king-leans/HIGHS-PREREG.md): the mean of two frozen searches,
the player's own range (high_range.py) and machine learning (high_drivers.py), on top of how far away his high is. Nothing here is fitted."""
import numpy as np, pandas as pd
import high_range,high_drivers
MARK=.5                                                     # boost that earns the mark
NEED={2:51.3,3:52.1,4:54.8,5:54.7,6:55.0,7:57.4,8:57.6,9:58.5,10:57.7,11:60.2,12:60.1}  # average winning PRA by games on the slate
W=[-.554826,-1.461638,-.058603,.085405,.013168,-.85741]     # baseline chance: distance to the high, its square, games played, projection, distance / projection

def add(c,box):
    """Season high before the game, games played, last season's high and the baseline chance."""
    b=box[['season','game_date','game_id','athlete_id','minutes','points','rebounds','assists']].copy();b['season']=b.season.astype(int)
    for k in('minutes','points','rebounds','assists'):b[k]=pd.to_numeric(b[k],errors='coerce').fillna(0)
    b=b[b.minutes>0].sort_values(['game_date','game_id'],kind='stable').drop_duplicates(['athlete_id','game_date']);b['v']=b.points+b.rebounds+b.assists;g=b.groupby(['season','athlete_id']).v
    b['high']=g.transform(lambda x:x.cummax().shift());b['gp']=g.cumcount();l=b.groupby(['athlete_id','season']).v.max().reset_index().rename(columns={'v':'last_high'});l['season']+=1
    c=c.assign(season=c.season.astype(int)).merge(b.merge(l,on=['athlete_id','season'],how='left')[['game_id','athlete_id','high','gp','last_high']],on=['game_id','athlete_id'],how='inner');c['need']=c.games_tonight.map(NEED).fillna(58.8);c['final']=.01
    d=(c.high-c.proj)/10;c['base']=1/(1+np.exp(-(W[0]+W[1]*d+W[2]*d**2+W[3]*np.log(c.gp)+W[4]*c.proj/10+W[5]*(c.high-c.proj)/c.proj.clip(lower=5))));return c

def judge(folder):
    """candidates.csv (with add), games.csv and players.csv -> everyone projected at 20+ with 10+ games: boost, chance of a new high, reasons"""
    k=['date','athlete_id','game_id'];f=high_range.features(folder);r=high_range.run(f,high_range.json.load(open(high_range.os.path.join(high_range.HERE,'high_range.json'))));e=high_drivers.build(folder);x=high_drivers.predict(e)
    out=f[k+['season','name','team','opp','proj','high','gp','base','out_new','out_mid']].merge(r[k+['boost']],on=k).merge(x[k+['boost']],on=k,suffixes=('_a','_b')).merge(e[k+['out_n','o_us']],on=k)
    out['boost']=(out.boost_a+out.boost_b)/2;out['mark']=out.boost>=MARK;out['chance']=1/(1+(1/out.base-1)*np.exp(-out.boost))
    def why(p):   # only the reasons that held up on their own
        n=int(p.out_n) if p.out_n==p.out_n else 0;w=[f'{n} Regulars Out'] if n>=2 else []
        if p.out_new+p.out_mid>=40:w.append('Big Hole in the Lineup')
        if n>=2 and p.o_us>=1:w.append('Fast Opponent')
        return w
    out['why']=[why(p) for p in out.itertuples()];return out
