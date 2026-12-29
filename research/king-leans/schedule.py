"""Schedule and setting leans (team C). python3 predict.py DATA_DIR OUT.csv"""
import sys
import numpy as np,pandas as pd
from zoneinfo import ZoneInfo
CITY=dict(ATL=(33.76,-84.40,'E'),BKN=(40.68,-73.97,'E'),BOS=(42.37,-71.06,'E'),CHA=(35.23,-80.84,'E'),CHI=(41.88,-87.67,'C'),CLE=(41.50,-81.69,'E'),
DAL=(32.79,-96.81,'C'),DEN=(39.75,-105.01,'M'),DET=(42.34,-83.06,'E'),GS=(37.77,-122.39,'P'),HOU=(29.75,-95.36,'C'),IND=(39.76,-86.16,'E'),
LAC=(34.04,-118.27,'P'),LAL=(34.04,-118.27,'P'),MEM=(35.14,-90.05,'C'),MIA=(25.78,-80.19,'E'),MIL=(43.05,-87.92,'C'),MIN=(44.98,-93.28,'C'),
NO=(29.95,-90.08,'C'),NY=(40.75,-73.99,'E'),OKC=(35.46,-97.52,'C'),ORL=(28.54,-81.38,'E'),PHI=(39.90,-75.17,'E'),PHX=(33.45,-112.07,'A'),
POR=(45.53,-122.67,'P'),SA=(29.43,-98.44,'C'),SAC=(38.58,-121.50,'P'),TOR=(43.64,-79.38,'E'),UTAH=(40.77,-111.90,'M'),WSH=(38.90,-77.02,'E'))
TZ=dict(E='America/New_York',C='America/Chicago',M='America/Denver',P='America/Los_Angeles',A='America/Phoenix')
def city(t,s):
    return (27.94,-82.45,'E') if t=='TOR' and s==2021 else CITY.get(t,(39.8,-98.6,'C'))
def miles(a,b):
    p,q,r,s=map(np.radians,(a[0],a[1],b[0],b[1]))
    h=np.sin((r-p)/2)**2+np.cos(p)*np.cos(r)*np.sin((s-q)/2)**2
    return 3959*2*np.arcsin(np.sqrt(h))
def off(z,ts):  # hours behind UTC
    return ts.tz_convert(ZoneInfo(TZ[z])).utcoffset().total_seconds()/3600
HOL={(12,24),(12,25),(12,26),(12,31),(1,1)}
def team_table(D):
    """one row per team-game with what is known before tip"""
    g=pd.read_csv(f'{D}/games.csv')
    p=pd.read_csv(f'{D}/players.csv',usecols=['game_id','game_date_time']).drop_duplicates('game_id')
    g=g.merge(p,on='game_id',how='left').sort_values(['date','game_id']).reset_index(drop=True)
    g['ts']=pd.to_datetime(g.game_date_time,utc=True,errors='coerce')
    g['ts']=g.ts.fillna(pd.to_datetime(g.date).dt.tz_localize('UTC')+pd.Timedelta(hours=25))
    g['et']=[(t.tz_convert('America/New_York')) for t in g.ts]
    g['hr']=[t.hour+t.minute/60 for t in g.et]
    day=g.groupby('date'); g['ng']=day.game_id.transform('size'); g['lasttip']=(g.ts==day.ts.transform('max')).astype(int)
    g['slate_tot']=day.total_close.transform('mean')
    R=[];st={};meet={};lg={}
    for date,G in g.groupby('date',sort=True):
        d=pd.Timestamp(date);dn=d.toordinal();out=[]
        for x in G.itertuples():
            s=x.season
            for me,op,h in((x.home,x.away,1),(x.away,x.home,0)):
                S=st.setdefault((s,me),[]);O=st.setdefault((s,op),[])
                c=city(x.home,s);hm=city(me,s);r=dict(game_id=x.game_id,season=s,date=date,team=me,gno=len(S)+1)
                sp=x.home_spread_close if h else -x.home_spread_close
                r.update(hr=x.hr,ng=x.ng,lasttip=x.lasttip,dow=d.dayofweek,month=d.month,slate=x.total_close-x.slate_tot if x.ng>2 else np.nan)
                loc=off(c[2],x.ts);r['loc_hr']=x.hr+(loc-off('E',x.ts));r['body_hr']=x.hr+(off(hm[2],x.ts)-off('E',x.ts))
                r['tz_home']=loc-off(hm[2],x.ts)
                r['imp']=(x.total_close-sp)/2;r['opimp']=(x.total_close+sp)/2;r['sp']=sp;r['tot']=x.total_close
                def rest(L):return dn-L[-1]['d'] if L else np.nan
                r['rest'],r['orest']=rest(S),rest(O)
                for k,L in(('',S),('o',O)):
                    n4=1+sum(dn-z['d']<=3 for z in L);n6=1+sum(dn-z['d']<=5 for z in L);r[k+'n4']=n4;r[k+'n6']=n6
                    r[k+'win']=np.mean([z['m']>0 for z in L]) if len(L)>=10 else np.nan
                if S:
                    l=S[-1];r['mi']=miles(l['c'],c);r['tzs']=loc-l['off'];r['prevh']=l['h'];r['lastm']=l['m'];r['lastot']=l['ot'];r['lasthr']=l['hr']
                    r['hrs']=(x.ts-l['ts']).total_seconds()/3600
                    r['mi7']=r['mi']+sum(z['mi'] for z in S if dn-z['d']<=7)
                    k=0
                    for z in S[::-1]:
                        if z['h']==h:k+=1
                        else:break
                    r['stand']=k+1  # nth straight home (or road) game
                    k=0
                    if h and not l['h']:
                        for z in S[::-1]:
                            if z['h']==0:k+=1
                            else:break
                    r['aftertrip']=k
                    for w in(5,10):
                        r[f'actot{w}']=x.total_close-np.mean([z['pf']+z['pa'] for z in S[-w:]]) if len(S)>=w else np.nan
                        r[f'cltot{w}']=x.total_close-np.mean([z['tot'] for z in S[-w:]]) if len(S)>=w else np.nan
                        r[f'climp{w}']=r['imp']-np.mean([z['imp'] for z in S[-w:]]) if len(S)>=w else np.nan
                        r[f'acimp{w}']=r['imp']-np.mean([z['pf'] for z in S[-w:]]) if len(S)>=w else np.nan
                    if len(S)>=5:
                        r['cltot']=x.total_close-np.mean([z['tot'] for z in S]);r['climp']=r['imp']-np.mean([z['imp'] for z in S])
                        r['actot']=x.total_close-np.mean([z['pf']+z['pa'] for z in S]);r['acimp']=r['imp']-np.mean([z['pf'] for z in S])
                        r['spdev']=sp-np.mean([z['sp'] for z in S]);r['over5']=np.mean([z['pf']+z['pa']>z['tot'] for z in S[-5:]])
                        r['ats5']=np.mean([z['m']+z['sp'] for z in S[-5:]])
                        r['opimpd']=r['opimp']-np.mean([z['pa'] for z in S])
                L=lg.get(s)
                r['lgtot']=x.total_close-np.mean(L[-300:]) if L and len(L)>=30 else np.nan
                M=meet.get((s,me,op));r['rem']=dn-M[0] if M else np.nan;r['remm']=M[1] if M else np.nan
                r['showcase']=int((d.month,d.day) in HOL or(d.month==1 and d.dayofweek==0 and 15<=d.day<=21) or(d.month==11 and d.dayofweek==4 and 23<=d.day<=29))
                r['aftbreak']=int(not np.isnan(r['rest']) and r['rest']>=6)
                R.append(r)
                out.append(((s,me),op,dict(d=dn,h=h,c=c,off=loc,ts=x.ts,hr=x.hr,mi=r.get('mi',0),tot=x.total_close,imp=r['imp'],sp=sp,
                    pf=x.home_score if h else x.away_score,pa=x.away_score if h else x.home_score,m=(x.home_score-x.away_score)*(1 if h else -1),ot=x.overtimes)))
        for k,op,z in out:
            st[k].append(z);meet[(k[0],k[1],op)]=(z['d'],z['m'])
            if z['h']:lg.setdefault(k[0],[]).append(z['tot'])
    return pd.DataFrame(R)

# Frozen on seasons 2019-2024 (ridge, then shrunk by 0.8). Never refitted.
SHRINK=.8
def bigs(D):
    """player's rebounds per game this season before today"""
    p=pd.read_csv(f'{D}/players.csv',usecols=['game_id','game_date','season','athlete_id','minutes','rebounds'])
    p=p[p.minutes>0].sort_values(['game_date','game_id'],kind='stable')
    q=p.groupby(['season','athlete_id'],sort=False).rebounds.shift()
    k=q.groupby([p.season,p.athlete_id],sort=False)
    p['s_reb']=k.cumsum()/k.cumcount().clip(lower=1)
    return p[['game_id','athlete_id','s_reb']]
def main(D,out):
    c=pd.read_csv(f'{D}/candidates.csv');c=c[c.proj>=25]
    x=c.merge(team_table(D).drop(columns=['season','date']),on=['game_id','team'],how='left').merge(bigs(D),on=['game_id','athlete_id'],how='left')
    big=((x.spot=='C')|((x.spot=='PF')&(x.s_reb>=7.5))).astype(float)
    tot=x.actot.clip(-22,22).fillna(1.19);imp=(big*x.acimp.clip(-14,14)).fillna(.27)
    ow=(x.owin.clip(.15,.85)-.5).fillna(0.)
    P={}  # label (+, -) -> points
    P['game total well above team average','game total well below team average']=.0527*(tot-1.19)
    P['big man, team should score more than usual','big man, team should score less than usual']=.0815*(imp-.27)
    P['at home','on the road']=.5245*(x.home-.5)
    P['weak opponent record','strong opponent record']=-2.44*ow
    P['','favored by 10+']=-1.126*((-x.team_spread>=10)-.107)
    P['','team played overtime last game']=-.8465*((x.lastot>0)-.057)
    P['team lost last game by 20+','']=.7125*((x.lastm<=-20)-.076)
    P['late season, losing team','']=1.523*(((x.gno>=60)&(x.win<.35))-.027)
    M=np.stack([SHRINK*np.asarray(v,float) for v in P.values()],1);K=list(P);e=M.sum(1)
    S=M*np.sign(e)[:,None];S=np.where(np.array([[bool(k[0]) for k in K],[bool(k[1]) for k in K]])[(e<0).astype(int)],S,-1.);j=S.argmax(1)
    why=[K[a][int(v<0)] if abs(v)>=.2 else '' for a,v in zip(j,e)]
    # leading the night: only the total and big-man parts showed anything, half strength
    lead=np.clip(.0045*(tot-1.19)+.0095*(imp-.27),-.2,.2)
    r=x[['date','athlete_id','game_id']].copy();r['edge']=e.round(3);r['lead']=lead.round(4);r['why']=why
    r.to_csv(out,index=False)
if __name__=='__main__':main(sys.argv[1],sys.argv[2])
