# Must a player have had a night near the winning number already this season? python3 been_there.py PLAYERS.csv TIERS.pkl  (tiers.py output: q = Final %)
import sys,math,numpy as np,pandas as pd
from scipy.optimize import minimize
p=pd.read_csv(sys.argv[1],usecols=['game_id','game_date','season','athlete_id','athlete_display_name','points','rebounds','assists','minutes'],low_memory=False)
for c in('points','rebounds','assists','minutes'):p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0)
p=p[p.minutes>0].copy();p['pra']=p.points+p.rebounds+p.assists;p=p.sort_values(['game_date','game_id'],kind='stable').drop_duplicates(['athlete_id','game_date'])
AVG={2:51.3,3:52.1,4:54.8,5:54.7,6:55,7:57.4,8:57.6,9:58.5,10:57.7,11:60.2,12:60.1};need=lambda n:AVG.get(n,58.8)
g=p.groupby(['season','athlete_id']).pra;p['high']=g.transform(lambda x:x.cummax().shift());p['gp']=g.cumcount()
ls=p.groupby(['athlete_id','season']).pra.max().reset_index();ls['season']+=1;p=p.merge(ls.rename(columns={'pra':'lasthigh'}),on=['athlete_id','season'],how='left')
n=p.groupby('game_date').game_id.nunique();p['n']=p.game_date.map(n);p=p[p.n>=2];p['need']=p.n.map(need);p['top']=p.groupby('game_date').pra.transform('max');p['won']=p.pra==p.top
W=p[p.won&(p.gp>=5)].copy();W['gap']=W.high-W.need;print('winners with 5+ games before',len(W),'of',int(p.won.sum()),'nights',W.game_date.nunique())
def line(d,t):print(f"{t:28} {len(d):5}  reached the average {100*(d.gap>=0).mean():.0f}% | within 5 {100*(d.gap>=-5).mean():.0f}% | within 10 {100*(d.gap>=-10).mean():.0f}% | within 15 {100*(d.gap>=-15).mean():.0f}% | median high {d.high.median():.0f}")
line(W,'all winners')
for a,l in((lambda d:d.season<2025,'to 2023-24'),(lambda d:d.season>=2025,'since October 2024')):line(W[a(W)],l)
for k,a,b in(('2-4',2,4),('5-7',5,7),('8-10',8,10),('11+',11,16)):line(W[W.n.between(a,b)],k+' games')
for k,a,b in(('5-14 games in',5,14),('15-29 games in',15,29),('30+ games in',30,99)):line(W[W.gp.between(a,b)],k)
W['set']=W.pra>W.high;print('winner set a new season high',round(100*W.set.mean()),'%; this year or last within 5',round(100*(W[['high','lasthigh']].max(axis=1)>=W.need-5).mean()),'%')
# Against everyone with the same chance.
T=pd.read_pickle(sys.argv[2]);k=p[['game_date','athlete_id','high','lasthigh','need','gp']].copy();k=k.dropna(subset=['athlete_id']);k['athlete_id']=k.athlete_id.astype(int).astype(str);T=T.merge(k.rename(columns={'game_date':'date'}),on=['date','athlete_id'],how='inner');T['gap']=T.high-T.need;T['sh']=T.led/T.groupby('date').led.transform('sum').clip(lower=1)
T['b']=pd.cut(T.gap,[-99,-20,-15,-10,-5,0,99],right=False,labels=['20+ short','15-20 short','10-15 short','5-10 short','under 5 short','reached it'])
for t,d in(('older',T[T.old]),('HELD BACK',T[~T.old])):
    d=d[d.date.isin(d[d.led>0].date)];nn=d.date.nunique();print('\n',t,nn,'nights');print(d.groupby('b',observed=True).agg(players=('led','size'),kings=('led','sum'),expected=('q','sum')).assign(rate=lambda x:(100*x.kings/x.players).round(2),share=lambda x:(100*x.kings/x.kings.sum()).round(0),per_night=lambda x:(x.players/nn).round(1),ratio=lambda x:(x.kings/x.expected).round(2)).round(1).to_string())
    e=d[d.q>=.04];print(' Top Target or Worth a Look');print(e.groupby('b',observed=True).agg(players=('led','size'),kings=('led','sum'),expected=('q','sum')).assign(rate=lambda x:(100*x.kings/x.players).round(1),ratio=lambda x:(x.kings/x.expected).round(2)).round(1).to_string())
# Does it add to Final %?
T['lq']=np.log(T.q.clip(1e-7));T['near']=(T.gap>=-5)*1.;T['been']=(T.gap>=0)*1.;T['far']=(T.gap<-15)*1.;T['g']=T.gap.clip(-25,10)/10
def nights(D,F):return [(d[F].to_numpy(float),(d.led/d.led.sum()).to_numpy(float)) for _,d in D.groupby('date') if d.led.sum()]
def ll(N,w):
    o=[]
    for X,y in N:z=X@w;z=z-z.max();o.append(-(y*(z-np.log(np.exp(z).sum()))).sum())
    return np.array(o)
O,H=T[T.old],T[~T.old]
for F in(['near'],['been'],['far'],['g'],['been','near','far']):
    f=['lq']+F;N=nights(O,f);M=nights(H,f);w=minimize(lambda w:ll(N,w).sum()+.5*((w-np.eye(len(f))[0])**2).sum(),np.eye(len(f))[0]).x;b=np.eye(len(f))[0];u=ll(M,b)-ll(M,w);uo=ll(N,b)-ll(N,w);print(F,'weights',w.round(3),'older gain t',round(uo.mean()/uo.std()*math.sqrt(len(uo)),2),'| held back',round(ll(M,b).mean(),4),'->',round(ll(M,w).mean(),4),'t',round(u.mean()/u.std()*math.sqrt(len(u)),2))
