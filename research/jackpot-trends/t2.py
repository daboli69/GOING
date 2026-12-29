from lib import *;from feat import conds
S='data/'
D=pd.read_pickle(S+'week/nba-tracker/d.pkl');P=pd.read_pickle(S+'jt/P.pkl');G=pd.read_pickle(S+'jt/G.pkl')
D=D[(D.observedAt<=D.tip)&(D.date<'2026-12-28')&D.stat.isin(['Points','Rebounds','Assists','Threes'])].drop_duplicates(['game','player','stat','side','line','provider'],keep='last').copy()
o=pd.to_numeric(D.price,errors='coerce');D=D[o.notna()].copy();o=o[o.notna()];D['p']=np.where(o>0,100/(o+100),-o/(100-o))
D['game']=D.game.astype(str);D['player']=D.player.astype(str)
print(D.provider.value_counts().to_dict(),D.date.nunique(),D.result.value_counts(dropna=False).to_dict())
i=P[P.season==2027].set_index(['game','player']);t=P[P.season==2027].groupby(['game','team']).size().reset_index()[['game','team']]
D=D.merge(G[G.season==2027].drop(columns=['date','season','opp']),on=['game','team'],how='left',suffixes=('_x',''))
D=D.merge(P[P.season==2027][['game','player','m3','m10','missed','n']],on=['game','player'],how='left')
print('no context',D.dow.isna().mean());D=D[D.dow.notna()]
D.to_pickle(S+'jt/D2.pkl')
X=D[D.result.isin(['won','lost'])&D.p.between(.15,.8)].copy();X['w']=(X.result=='won')*1.;X['l']=np.log(X.p/(1-X.p))
X['q']=np.nan
for k,x in X.groupby(['provider','side']):b=logit(np.c_[x.l],x.w.values);X.loc[x.index,'q']=pred(b,np.c_[x.l])
X['e']=X.w-X.q;X['cl']=X.game.factorize()[0];X['night']=X.date.factorize()[0];X['old']=X.date<='2026-12-05';X.to_pickle(S+'jt/X2.pkl')
C=conds(X);out=[]
for c in C:
    for sd in ['Over','Under']:
        k=C[c]&(X.side==sd);r=[c,sd]
        for h in (k&X.old,k&~X.old,k):r+=eff(X.e[h].values,X.cl[h].values)
        out.append(r)
R=pd.DataFrame(out,columns=['trend','side','n1','g1','e1','t1','n2','g2','e2','t2','n','g','e','t']);R['ok']=(np.sign(R.e1)==np.sign(R.e2))&(R.t.abs()>=2.4)
pd.set_option('display.width',200);print(X.groupby(['provider','side']).agg(n=('w','size'),w=('w','mean'),p=('p','mean')).round(3));print(R.round(2)[['trend','side','g1','e1','t1','g2','e2','t2','n','g','e','t','ok']].to_string(index=False));R.to_json(S+'jt/r2.json',orient='records')
