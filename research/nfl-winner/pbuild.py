"""Players method, step 1: who should play, and for how many of the snaps. Rows: game, side, player, group, share, avail."""
import numpy as np,pandas as pd,warnings,sys
warnings.filterwarnings('ignore')
from core import *
GR={'QB':'QB','T':'OL','G':'OL','C':'OL','OL':'OL','OT':'OL','OG':'OL','RB':'RB','HB':'RB','FB':'RB','WR':'WR','TE':'TE','DE':'DL','DT':'DL','NT':'DL','DL':'DL','LB':'LB','ILB':'LB','OLB':'LB','MLB':'LB','CB':'DB','S':'DB','SS':'DB','FS':'DB','DB':'DB','SAF':'DB'}
def tables(D,ys):
    rd=lambda k:pd.concat([pd.read_csv(f'{D}/{k}{y}.csv',low_memory=False) for y in ys if y>2012 or k not in('sc',)])
    pl=pd.read_csv(D+'/players.csv',low_memory=False);m=pl.dropna(subset=['pfr_id']).drop_duplicates('pfr_id').set_index('pfr_id').gsis_id
    sc=rd('sc');sc['id']=sc.pfr_player_id.map(m);sc['share']=sc.offense_pct.fillna(0)+sc.defense_pct.fillna(0);sc=sc[sc.id.notna()]
    ro=rd('ro')[['season','week','team','gsis_id','position','status','draft_number','years_exp']].rename(columns={'gsis_id':'id'});ro=ro[ro.id.notna()]
    inj=rd('inj')[['season','week','team','gsis_id','report_status']].rename(columns={'gsis_id':'id'});inj=inj[inj.report_status.notna()]
    sp=rd('sp')
    for t in(sc,ro,inj,sp):t['team']=t.team.replace(OLD)
    return sc,ro.drop_duplicates(['season','week','team','id']),inj.drop_duplicates(['season','week','team','id']),sp
def build(g,sc,ro,inj,hl=3.):
    """share: average of the player's shares in his earlier games (recent count more); avail: on the active list and not ruled out"""
    W=lambda t:(t.season-FIRST)*30+t.week
    s=sc[['season','week','id','share']].copy();s['w']=W(s);s=s.groupby(['id','w']).share.sum().reset_index().sort_values(['id','w'])
    a=1-.5**(1/hl);s['e']=s.groupby('id').share.transform(lambda x:x.ewm(alpha=a).mean())
    L=pd.concat([g[['game_id','season','week','w',x]].rename(columns={x:'team'}).assign(side=k) for x,k in(('home',1),('away',-1))])
    r=L.merge(ro,on=['season','week','team']);r['grp']=r.position.map(GR);r=r[r.grp.notna()]
    r=r.merge(inj,on=['season','week','team','id'],how='left')
    r=pd.merge_asof(r.sort_values('w'),s[['id','w','e']].sort_values('w').rename(columns={'w':'lw'}),left_on='w',right_on='lw',by='id',allow_exact_matches=False)
    r['share']=r.e.where(r.w-r.lw<45,0).fillna(0);r['out']=(~r.status.isin(['ACT','INA']))|r.report_status.isin(['Out','Doubtful'])
    return r[(r.share>.05)].reset_index(drop=True)
if __name__=='__main__':
    D='../d';g=games(D);sc,ro,inj,sp=tables(D,range(2012,2027))
    # does the weekly roster know the future? a player marked reserve who played that week was hurt IN the game
    x=ro.merge(sc.assign(team=sc.team)[['season','week','team','id','share']],on=['season','week','team','id'])
    x=x[x.share>.1];print('played though marked not active, by season',(~x.status.isin(['ACT','INA'])).groupby(x.season).mean().round(4).to_dict())
    r=build(g,sc,ro,inj);n=r.merge(sc[['season','week','id','share']].rename(columns={'share':'real'}),on=['season','week','id'],how='left');n['real']=n.real.fillna(0)
    print('regulars: share played when available / out',n[(n.share>.5)].groupby(['season','out']).real.mean().unstack().round(2).to_string())
    print(r.groupby('season').size().to_dict(),n[(n.share>.5)].groupby('out').size().to_dict())
    print('sum of shares per side',r[~r.out].groupby(['game_id','side']).share.sum().describe().round(1).to_dict())
    r.to_pickle('r.pkl')
    q=sp[['season','week','player_id','attempts','sacks_suffered','passing_epa','rushing_epa','carries','position']];q=q[(q.attempts.fillna(0)>0)|(q.position=='QB')];q.to_pickle('qb.pkl')
    ro[ro.position=='QB'][['season','id','draft_number','years_exp']].drop_duplicates(['season','id']).to_pickle('qbro.pkl')
