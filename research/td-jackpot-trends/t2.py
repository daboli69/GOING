# Test 2: which spots score more than the player's own record says, 2018-2026
import pandas as pd,numpy as np,sys,warnings;warnings.filterwarnings('ignore')
S='data/'
g=pd.read_csv(S+'tt/games.csv',low_memory=False);g=g[(g.season>=2018)&(g.game_type=='REG')&g.result.notna()]
C=['player_id','player_display_name','position','season','week','season_type','game_id','team','opponent_team','carries','targets','attempts','rushing_tds','receiving_tds','special_teams_tds','fumble_recovery_tds']
W=pd.concat([pd.read_csv(S+('nfl/new-stats_player_week_2026.csv' if y==2026 else f'nfl/week-{y}.csv'),usecols=C,low_memory=False) for y in range(2018,2027)])
W=W[(W.season_type=='REG')&W.position.isin(['QB','RB','FB','WR','TE'])].fillna({'carries':0,'targets':0,'attempts':0});W['position']=W.position.replace('FB','RB')
W['td']=(W[['rushing_tds','receiving_tds','special_teams_tds','fumble_recovery_tds']].fillna(0).sum(axis=1)>0)*1
W['tdn']=W[['rushing_tds','receiving_tds']].fillna(0).sum(axis=1)
W=W.merge(g[['game_id','gameday','weekday','gametime','home_team','spread_line','total_line','away_rest','home_rest','div_game','roof','temp','wind']],on='game_id').sort_values(['player_id','season','week'])
W['u']=W.carries+W.targets
G=W.groupby(['player_id','season']);n=G.cumcount();W['n']=n
for c in('carries','targets','tdn','u'):W['a_'+c]=(G[c].cumsum()-W[c])/n.replace(0,np.nan)
W['l3']=G.u.transform(lambda s:s.shift().rolling(3).mean());W['lt']=G.td.shift(1);W['t3']=G.td.transform(lambda s:s.shift().rolling(3).sum());W['gap']=W.week-G.week.shift(1)
# defense: TDs (rush+rec) allowed a game before this week, vs league
d=W.groupby(['season','week','opponent_team','game_id']).tdn.sum().reset_index().sort_values(['season','week']);q=d.groupby(['season','opponent_team']);d['dn']=q.cumcount();d['da']=(q.tdn.cumsum()-d.tdn)/d.dn.replace(0,np.nan)
for pos in('RB','WR','TE'):
    e=W[W.position==pos].groupby(['season','week','opponent_team']).tdn.sum().rename('x'+pos).reset_index();d=d.merge(e,how='left').fillna({'x'+pos:0});d['d'+pos]=(d.groupby(['season','opponent_team'])['x'+pos].cumsum()-d['x'+pos])/d.dn.replace(0,np.nan)
W=W.merge(d[['game_id','opponent_team','dn','da','dRB','dWR','dTE']],on=['game_id','opponent_team'],how='left')
# team regulars: players at 8+ touches/targets a game over 4+ games (within last 3 weeks) who have no row this week
R=W[(W.n>=3)][['player_id','team','season','week','position','a_u']].copy()
reg={}
for r in W.itertuples():
    if r.n>=3 and r.a_u>=6:reg.setdefault((r.season,r.team),{}).setdefault(r.player_id,[]).append((r.week,r.position,r.a_u))
played={(r.season,r.week,r.team):set() for r in W.itertuples()}
for r in W.itertuples():played[(r.season,r.week,r.team)].add(r.player_id)
miss={}
for (s,w,t),P in played.items():
    o=[]
    for pid,L in reg.get((s,t),{}).items():
        if pid in P:continue
        b=[x for x in L if x[0]<w]
        if b and w-b[-1][0]<=4:o.append((b[-1][1],b[-1][2]))
    miss[s,w,t]=o
W['mi']=[miss[r.season,r.week,r.team] for r in W.itertuples()]
home=W.team==W.home_team;W['sp']=np.where(home,W.spread_line,-W.spread_line);W['itt']=W.total_line/2+W.sp/2;W['home']=home;W['rest']=np.where(home,W.home_rest,W.away_rest)
D=W[(W.n>=4)&(W.a_u+0*W.n>=3)|((W.position=='QB')&(W.n>=4)&(W.a_carries>=3))].copy();D=D[D.spread_line.notna()&D.total_line.notna()]
import statsmodels.api as sm
def X(D):
    p=pd.DataFrame({'c':1,'lt':np.log(.15+D.a_tdn),'c1':np.sqrt(D.a_carries),'t1':np.sqrt(D.a_targets),'l3':np.sqrt(D.l3.clip(0))},index=D.index)
    for q in('QB','WR','TE'):p[q]=(D.position==q)*1.
    p['nlt']=p['lt']*np.log(D['n']);return p.astype(float)
D=D[D.l3.notna()];tr=D.season<=2023;m=sm.Logit(D.td[tr],X(D[tr])).fit(disp=0);D['e']=m.predict(X(D));D['r']=D.td-D.e;D['r']-=D.groupby(tr).r.transform('mean')   # newer seasons score a little more overall: compare with the same period
hr=pd.to_numeric(D.gametime.str[:2]);dome=D.roof.isin(['dome','closed'])
has=lambda p:np.array([any(a==p for a,_ in x) for x in D.mi])
Spots={'Favorite by 3+':D.sp>=3,'Favorite by 7+':D.sp>=7,'Underdog by 3+':D.sp<=-3,'Underdog by 7+':D.sp<=-7,'Spread under 3':D.sp.abs()<3,'Total 47+':D.total_line>=47,'Total 41 or less':D.total_line<=41,
'Team points 26+':D.itt>=26,'Team points 24-26':(D.itt>=24)&(D.itt<26),'Team points 20 or less':D.itt<=20,'Home':D.home,'Dome':dome,'Wind 15+':(~dome)&(D.wind>=15),'Cold, 35 or less':(~dome)&(D.temp<=35),
'Short week':D.rest<=5,'Extra rest (9+)':D.rest>=9,'Division game':D.div_game==1,'Thursday':D.weekday=='Thursday','Sunday 1 PM':(D.weekday=='Sunday')&(hr<16),'Sunday 4 PM':(D.weekday=='Sunday')&(hr>=16)&(hr<19),'Sunday night':(D.weekday=='Sunday')&(hr>=19),'Monday':D.weekday=='Monday','December on':D.week>=14,
'Weak TD defense (top third)':D.da>=D.da.quantile(.667),'Strong TD defense (bottom third)':D.da<=D.da.quantile(.333),
'RB vs D weak to RBs':(D.position=='RB')&(D.dRB>=D.dRB.quantile(.667)),'WR vs D weak to WRs':(D.position=='WR')&(D.dWR>=D.dWR.quantile(.667)),'TE vs D weak to TEs':(D.position=='TE')&(D.dTE>=D.dTE.quantile(.667)),
'RB, another RB out':(D.position=='RB')&has('RB'),'WR or TE, a WR out':D.position.isin(['WR','TE'])&has('WR'),'WR or TE, TE out':D.position.isin(['WR','TE'])&has('TE'),'RB, WR or TE out':(D.position=='RB')&(has('WR')|has('TE')),
'Touches rising (1.25x)':D.l3>=1.25*D.a_u,'Touches falling (.75x)':D.l3<=.75*D.a_u,'Back after 2+ weeks away':D.gap>=3,'Scored last game':D['lt']==1,'No TD in last 3':D.t3==0,
'RB favorite by 7+':(D.position=='RB')&(D.sp>=7),'RB underdog by 7+':(D.position=='RB')&(D.sp<=-7),'RB':D.position=='RB','WR':D.position=='WR','TE':D.position=='TE','QB (rushing)':D.position=='QB'}
def st(k):
    x=D[k];
    if len(x)<150:return len(x),np.nan,np.nan
    # against everyone else, errors by game
    o=D[~k & (D.season.isin(x.season.unique()))];df=x.r.mean()-0;s=(x.r-x.r.mean()).groupby(x.game_id).sum();return len(x),100*df,df/(np.sqrt((s**2).sum())/len(x))
from scipy.stats import norm
if __name__=='__main__':
    print(len(D),D.groupby(tr).agg(n=('td','size'),td=('td','mean'),e=('e','mean')))
    out=[]
    for k,b in Spots.items():
        b=pd.Series(np.asarray(b,dtype=bool),index=D.index);a=st(b&tr);c=st(b&~tr);out.append([k,*a,*c,100*D.td[b].mean()])
    o=pd.DataFrame(out,columns=['spot','n1','d1','t1','n2','d2','t2','hit']);p=2*norm.sf(o.t1.abs());r=pd.Series(p).rank();o['bh']=p<=(.05*r/len(o));
    mx=pd.Series(p)[p<=.05*r/len(o)].max();o['bh']=p<=mx;o['holds']=o.bh&(np.sign(o.d1)==np.sign(o.d2))&(o.t2.abs()>=2.4)
    print(o.round(1).to_string());D.to_pickle('D.pkl')
