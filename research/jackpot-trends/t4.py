from lib import *;from feat import conds
S='data/'
D=pd.read_pickle(S+'jt/D2.pkl');D=D[D.result.isin(['won','lost','void'])].copy()
D['mins']=(pd.to_datetime(D.tip,utc=True,format='mixed')-pd.to_datetime(D.observedAt,utc=True,format='mixed')).dt.total_seconds()/60
def voids(D,t):
    V=D.groupby(['date','game','player']).result.apply(lambda s:(s=='void').all()).rename('v').reset_index()
    V=D.drop_duplicates(['date','game','player']).merge(V,on=['date','game','player']);k0=V.v
    # a voided player is among his own team's missing regulars: count only the others in the game
    vt=V[V.v].groupby(['game','team']).size().rename('vt').reset_index();V=V.merge(vt,on=['game','team'],how='left').fillna({'vt':0})
    print(t,'players',len(V),'void',round(100*V.v.mean(),2));C=conds(V);cl=V.date.factorize()[0]
    for c in ['Wednesday','Friday','Wed or Fri','Spread under 3.5','Spread 10+','Favorite by 7.5+','Underdog by 7.5+','Own b2b','Third in four nights','Rest 3+ days','Home','Slate 9 or more']:
        k=C[c].values;y=V.v.values*1.;b=y[~k].mean();e=np.where(k,y-y[k].mean(),0)/k.sum()-np.where(~k,y-b,0)/(~k).sum();se=np.sqrt((np.bincount(cl,weights=e)**2).sum())
        h=[f"{100*y[k&(V.date<='2026-12-05')].mean():.1f}/{100*y[k&(V.date>'2026-12-05')].mean():.1f}"];print(f'  {c:22}{k.sum():5} {100*y[k].mean():5.2f}% vs {100*b:5.2f}%  t {(y[k].mean()-b)/se:5.1f}  halves {h[0]}')
print(D.mins.describe().round(0).to_dict())
voids(D,'VOIDS all');voids(D[D.mins<=60],'VOIDS last seen within 60 min of tip')
F=pd.read_pickle(S+'week/nba-tracker/fan.pkl');F['game']=F.game.astype(str);F['player']=F.player.astype(str);print(F.stat.unique(),F.date.min(),F.date.max(),len(F))
P=pd.read_pickle(S+'jt/P.pkl');G=pd.read_pickle(S+'jt/G.pkl');P=P[P.season==2027]
F=F[F.stat.isin(['Points','Rebounds','Assists','Threes'])&F.w.notna()].sort_values('lead').drop_duplicates(['game','player','stat','side','line'])
F=F.merge(P[['game','player','team','m3','m10','missed']],on=['game','player']).merge(G[G.season==2027].drop(columns=['date','season','opp']),on=['game','team']);F=F[F.p.between(.15,.8)]
F['q']=np.nan;F['l']=np.log(F.p/(1-F.p))
for sd,x in F.groupby('side'):b=logit(np.c_[x.l],x.w.values.astype(float));F.loc[x.index,'q']=pred(b,np.c_[x.l])
F['e']=F.w-F.q;cl=F.game.factorize()[0];C=conds(F);print('FANATICS legs',len(F),'games',F.game.nunique(),F.groupby('side').agg(w=('w','mean'),p=('p','mean')).round(3).to_dict())
for c in C:
    r=''
    for sd in ['Over','Under']:
        k=(C[c]&(F.side==sd)).values
        if k.sum()>=50:a=eff(F.e[k].values,cl[k]);r+=f' {sd} n {a[0]} g {a[1]} {a[2]:.2f} t {a[3]:.1f} |'
    print(f'  {c:22}',r)
# exploratory: does the EARLY price include the injury?
g=pd.read_pickle(S+'week/nba-tracker/g.pkl');g['game']=g.game.astype(str);g['player']=g.player.astype(str);x=g[g.stat.isin(['Points','Rebounds','Assists','Threes'])&g.fp.between(.15,.8)&g.p.between(.05,.95)]
x=x.merge(G[G.season==2027].drop(columns=['date','season','opp','spread'],errors='ignore'),on=['game','team'],suffixes=('_x',''));print('FIRST vs LAST price')
for sd in ['Over','Under']:
    y=x[x.side==sd]
    for n,k in (('newly out',y.new>=1),('star out',y.star>=1),('two+ out',y.out>=2),('nobody out',y.out==0)):
        cl=y.game.factorize()[0]
        r=[eff((y.w-p-(y.w-p).mean())[k].values,cl[k]) for p in (y.fp,y.p)];print(f'  {sd} {n:11} n {k.sum()} first {r[0][2]:.2f} t {r[0][3]:.1f} | last {r[1][2]:.2f} t {r[1][3]:.1f}')
