import pandas as pd,numpy as np,json
S='data/'
use=['game_id','season','season_type','game_date','athlete_id','athlete_display_name','athlete_position_abbreviation','team_abbreviation','opponent_team_abbreviation','home_away','minutes','points','rebounds','assists','three_point_field_goals_made','starter']
B=pd.concat([pd.read_csv(f'{S}kt/raw/box-{y}.csv',usecols=lambda c:c in use,dtype={'game_id':str,'athlete_id':str}) for y in range(2019,2028)])
B=B[(B.season_type==2)&~B.game_date.between('2020-03-12','2020-10-31')&B.team_abbreviation.notna()].rename(columns={'points':'Points','rebounds':'Rebounds','assists':'Assists','three_point_field_goals_made':'Threes','team_abbreviation':'team','opponent_team_abbreviation':'opp','athlete_id':'player','game_id':'game','game_date':'date'})
for c in ['minutes','Points','Rebounds','Assists','Threes']:B[c]=pd.to_numeric(B[c],errors='coerce').fillna(0)
cnt=B.groupby('team').game.nunique();B=B[B.team.isin(cnt[cnt>50].index)]
B=B[B.minutes>0].drop_duplicates(['game','player']).sort_values(['date','game'])
L=json.load(open(S+'kt/old-lines.json'));J=json.load(open(S+'kt/trg.json'))
for r in (J if isinstance(J,list) else J['games']):L.setdefault(str(r[0]),[r[7],r[8]])
g=B.groupby(['game','team','opp','home_away','date','season'],as_index=False).agg(pts=('Points','sum'))
hs=lambda i,k:(L.get(i) or [None]*2)[k]
g['hspread']=pd.to_numeric(g.game.map(lambda i:hs(i,0)),errors='coerce');g['total']=pd.to_numeric(g.game.map(lambda i:hs(i,1)),errors='coerce')
g['home']=g.home_away=='home';g['spread']=np.where(g.home,g.hspread,-g.hspread)
m=g.merge(g[['game','team','pts']],left_on=['game','opp'],right_on=['game','team'],suffixes=('','_o'));print('spread check corr',(m.pts-m.pts_o).corr(m.spread), 'line cover',g.groupby('season').spread.apply(lambda s:s.notna().mean()).round(3).to_dict(),B.date.max())
D=pd.to_datetime(g.date);g['d']=D;g=g.sort_values(['team','season','d'])
g['rest']=g.groupby(['team','season']).d.diff().dt.days
g['third4']=(g.d-g.groupby(['team','season']).d.shift(2)).dt.days.le(3)
g['slate']=g.groupby('date').game.transform('nunique');g['dow']=g.d.dt.day_name()
day=g.groupby('d').total.mean();roll=day.rolling('14D',closed='left').mean();g['tdiff']=g.total-g.d.map(roll)
# regulars: players with 24+ min over their last ten games, who played for the team within its last 5 games
P=B.sort_values(['player','date']);gr=P.groupby(['player','season'])
P['n']=gr.cumcount();P['m10']=gr.minutes.transform(lambda s:s.shift().rolling(10,min_periods=3).mean());P['m3']=gr.minutes.transform(lambda s:s.shift().rolling(3,min_periods=3).mean())
P['pra']=P.Points+P.Rebounds+P.Assists;P['pra10']=gr.pra.transform(lambda s:s.shift().rolling(10,min_periods=3).mean())
g['tn']=g.groupby(['team','season']).cumcount();P=P.merge(g[['game','team','tn']],on=['game','team'])
P['lastn']=P.groupby(['player','season','team']).tn.shift();P['missed']=(P.tn-P.lastn-1).fillna(0)
out=[]
for (t,s),x in P.groupby(['team','season']):
    st={};games=x.groupby('tn')
    for n in range(int(x.tn.max())+1):
        if n not in games.groups:continue
        now=games.get_group(n);here=set(now.player)
        o=[(p,v) for p,v in st.items() if p not in here and v[0]>=n-12 and v[1]>=24]
        out.append((now.game.iloc[0],t,len(o),sum(v[2]>=30 for _,v in o),sum(v[0]==n-1 for _,v in o),any(v[3]=='C' for _,v in o)))
        for r in now.itertuples():
            m=[r.minutes]+(st[r.player][4] if r.player in st else []);q=[r.pra]+(st[r.player][5] if r.player in st else [])
            m,q=m[:10],q[:10];st[r.player]=(n,np.mean(m) if len(m)>=3 else 0,np.mean(q),r.athlete_position_abbreviation,m,q)
O=pd.DataFrame(out,columns=['game','team','out','star','new','cout']);g=g.merge(O,on=['game','team'],how='left')
o=g[['game','team','rest','out','star','cout']].rename(columns={'team':'opp','rest':'orest','out':'oout','star':'ostar','cout':'ocout'});g=g.merge(o,on=['game','opp'],how='left')
G=g[['game','team','opp','date','season','home','spread','total','tdiff','rest','orest','third4','slate','dow','out','star','new','oout','ostar','ocout']]
def conds(x):
    a=x.spread.abs();c={}
    for d in ['Wednesday','Friday','Monday','Tuesday','Thursday','Saturday','Sunday']:c[d]=x.dow==d
    c['Wed or Fri']=x.dow.isin(['Wednesday','Friday'])
    c['Slate 5 or fewer']=x.slate<=5;c['Slate 9 or more']=x.slate>=9
    c['Spread under 3.5']=a<3.5;c['Spread 3.5-7']=a.between(3.5,7);c['Spread 7.5-9.5']=a.between(7.5,9.5);c['Spread 10+']=a>=10
    c['Favorite by 7.5+']=x.spread<=-7.5;c['Underdog by 7.5+']=x.spread>=7.5
    c['Total high (+5)']=x.tdiff>=5;c['Total low (-5)']=x.tdiff<=-5;c['Close and high total']=(a<=5)&(x.tdiff>=3)
    c['Own b2b']=x.rest==1;c['Opp b2b']=(x.orest==1)&(x.rest!=1);c['Both b2b']=(x.rest==1)&(x.orest==1);c['Third in four nights']=x.third4.astype(bool);c['Rest 3+ days']=x.rest.between(4,8)
    c['Home']=x.home.astype(bool);c['Away']=~x.home.astype(bool)
    c['One regular out']=x.out==1;c['Two+ regulars out']=x.out>=2;c['Star teammate out']=x.star>=1;c['Teammate newly out']=x.new>=1;c['No regular out']=x.out==0
    c['Opp regular out']=x.oout>=1;c['Opp star out']=x.ostar>=1;c['Opp center out']=x.ocout==True
    c['Back from absence']=x.missed>=2;c['Minutes rising']=x.m3-x.m10>=3;c['Minutes falling']=x.m3-x.m10<=-3
    return pd.DataFrame(c).fillna(False).astype(bool)
if __name__=='__main__':
    P.to_pickle(S+'jt/P.pkl');G.to_pickle(S+'jt/G.pkl');print(len(P),len(G));print(G.tail(2).T)
