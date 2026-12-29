"""Points, rebounds, assists, threes, steals, blocks and combinations: how far tonight should land above or below a player's projection.
Two frozen searches averaged and stretched by 1.15, with the safe-leg adjustments of the second (research/stat-leans/PREREG.md)."""
import warnings;warnings.filterwarnings('ignore')
import numpy as np,pandas as pd
import bar,who,legs
STATS=bar.STATS;STRETCH=1.15
# lean, strong lean, smallest projection a lean is shown for
CUTS=dict(pts=(.12,.21,0),reb=(.10,.16,0),ast=(.14,.23,1.5),tpm=(.12,.19,1.),stl=(.14,.21,.7),blk=(.17,None,.5),pra=(.11,.19,0),pr=(.11,.19,0),pa=(.12,.21,0),ra=(.10,.17,0))
def judge(box,games):
    """-> rows (projection and fair lines) with x_<stat> the log boost, over_/under_<stat> the safe-leg adjustment, and reasons {stat: [[(label, size)]]} in row order"""
    ids=lambda f,c:f.assign(**{k:f[k].astype('int64') for k in c})
    box=ids(box.dropna(subset=['athlete_id','game_id']),['game_id','athlete_id','season']);games=ids(games,['game_id','season'])
    box=box.sort_values(['game_date','game_id','athlete_id'],kind='stable').drop_duplicates(['game_id','athlete_id']).reset_index(drop=True)
    r=bar.rows(box,games).sort_values(['date','game_id','athlete_id'],kind='stable').reset_index(drop=True)
    A,wa=who.main(r,box,games);k,D,wd=legs.main(r,box,games);assert (k.to_numpy()==r[['game_id','athlete_id']].to_numpy()).all()
    for s in STATS:r['x_'+s]=STRETCH*(A[s]+D[s])/2;r['over_'+s]=D[s+'_over'];r['under_'+s]=D[s+'_under']
    return r,{s:[a+b for a,b in zip(wa[s],wd[s])] for s in STATS}
