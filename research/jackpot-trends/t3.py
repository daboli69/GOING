import sys;from lib import *;from feat import conds
S='data/'
src=sys.argv[1];rng=np.random.default_rng(7)
if src=='price':
    X=pd.read_pickle(S+'jt/X2.pkl');X['pr']=X.q;X=X[X.p.between(.2,.72)]
    X=X.sort_values('provider',ascending=False).drop_duplicates(['game','player','stat','side','line'])   # Kalshi first
else:
    X=pd.read_pickle(S+'jt/X1.pkl');X['pr']=(X.w-X.e).clip(.05,.95);U=X.copy();U['w']=1-U.w;U['pr']=1-U.pr;X['side']='Over';U['side']='Under';X=pd.concat([X,U]);X=X[X.pr.between(.2,.72)]
X=X.reset_index(drop=True);C=conds(X)
lp=-np.log(X.pr.values);w=X.w.values.astype(bool);lo,hi=np.log(21),np.log(27)
def tickets(k,side,tries=600):
    idx=np.where(k)[0]
    if side!='Mixed':idx=idx[(X.side.values[idx]==side)]
    out=[]
    d=X.date.values[idx]
    order=np.argsort(d,kind='stable');idx=idx[order];d=d[order];cut=np.r_[0,np.where(d[1:]!=d[:-1])[0]+1,len(d)]
    for a,b in zip(cut[:-1],cut[1:]):
        I=idx[a:b];g=pd.factorize(X.game.values[I])[0];G=g.max()+1
        if G<3:continue
        by=[I[g==j] for j in range(G)];n=0;won=0;ex=0.
        # one random leg per game, games in random order, legs added until the price is long enough
        pick=np.stack([x[rng.integers(0,len(x),tries)] for x in by],1);perm=rng.random(pick.shape).argsort(1);pick=np.take_along_axis(pick,perm,1)[:,:7]
        c=np.cumsum(lp[pick],1);ok=(c>=lo)&(c<=hi);ok[:,:2]=False;first=np.where(ok.any(1),ok.argmax(1),-1);r=np.where(first>=0)[0]
        if len(r)<20:continue
        cw=np.cumprod(w[pick],1).astype(bool);out.append((d[a],len(r),cw[r,first[r]].mean(),np.exp(-c[r,first[r]]).mean()))
    return pd.DataFrame(out,columns=['date','n','won','exp'])
def line(name,T):
    if len(T)<12:print(f'{name:34} nights {len(T)}: too few');return
    r=T.won.sum()/T.exp.sum();e=(T.won-r*T.exp);se=np.sqrt((e**2).sum())/T.exp.sum();print(f'{name:34} nights {len(T):5} win {100*T.won.mean():.2f}% fair {100*T.exp.mean():.2f}% ratio {r:.3f} +-{se:.3f} t {(r-1)/se:.1f} nights at zero {(T.won==0).mean():.2f}')
al=pd.Series(True,index=X.index);keep={}
for sd in ['Over','Under','Mixed']:
    T=tickets(al,sd,1500);keep[sd]=T;line('All legs, '+sd,T)
    dow=pd.to_datetime(T.date).dt.day_name()
    for n,k in (('Wednesday',dow=='Wednesday'),('Friday',dow=='Friday'),('Other days',~dow.isin(['Wednesday','Friday']))):line('  '+n,T[k])
for c in (list(C) if src=='price' else ['Spread 10+','Spread under 3.5','Total high (+5)','Total low (-5)','Two+ regulars out','Star teammate out','Teammate newly out','Own b2b','Opp b2b','Opp center out','Home','Minutes rising']):
    for sd in ['Over','Under']:line(c+', '+sd,tickets(C[c],sd,400))
# if the pool is split, a win on a night with few winners is worth more. The crowd mostly bets Overs.
M=keep['Over'].merge(keep['Under'],on='date',suffixes=('_o','_u'))
for mix in (.8,.9):
    R=mix*M.won_o+(1-mix)*M.won_u
    sh=lambda w:(w/(R+.002)).sum()/w.sum()
    print('crowd',mix,'share when an Under ticket wins / when an Over ticket wins',round(sh(M.won_u)/sh(M.won_o),3),'night corr',round(M.won_o.corr(M.won_u),3))
if src=='price':
    D=pd.read_pickle(S+'jt/D2.pkl');D=D[D.result.isin(['won','lost','void'])];V=D.groupby(['date','game','player']).agg(v=('result',lambda s:(s=='void').all())).reset_index()
    V=D.drop_duplicates(['date','game','player']).merge(V,on=['date','game','player']);CV=conds(V);print('players',len(V),'void %',round(100*V.v.mean(),2))
    for c in CV:
        k=CV[c]
        if k.sum()>150:print(f'   {c:24}{int(k.sum()):6} {100*V.v[k].mean():.2f}% vs {100*V.v[~k].mean():.2f}%')
