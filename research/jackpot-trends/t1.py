import sys;from lib import *;from feat import conds
S='data/jt/'
P=pd.read_pickle(S+'P.pkl');G=pd.read_pickle(S+'G.pkl')
P=P[(P.n>=8)&(P.m10>=20)].copy() if False else P
gr=P.sort_values(['player','date']).groupby(['player','season'])
rows=[]
for st in ['Points','Rebounds','Assists','Threes']:
    s=gr[st];avg=s.transform(lambda x:.5*x.shift().expanding(8).mean()+.5*x.shift().rolling(15,min_periods=8).mean());sd=s.transform(lambda x:x.shift().expanding(8).std())
    k=(P.n>=8)&(P.m10>=20)&avg.notna()&(avg>=(.8 if st=='Threes' else 1.5))
    x=P[k][['game','team','player','date','season','m3','m10','missed']].copy();x['stat']=st;x['v']=P.loc[k,st];x['avg']=avg[k];x['sd']=sd[k].clip(lower=.5)
    for name,z in (('main',0),('long',.6),('safe',-.6)):
        y=x.copy();y['kind']=name;y['line']=np.floor(y.avg+z*y.sd)+.5;y=y[y.line>=.5];rows.append(y)
X=pd.concat(rows);X['w']=(X.v>X.line)*1.
X=X.merge(G.drop(columns=['date','season','opp']),on=['game','team'])
for st in X.stat.unique():
    i=X.stat==st;F=np.c_[(X.avg-X.line)/np.sqrt(X.avg),np.log(X.avg),(X.sd/np.sqrt(X.avg))][i];F=np.c_[F,F[:,0]**2,F[:,0]*F[:,1]];b=logit(F[(X.season<=2024)[i]],X.w[i&(X.season<=2024)].values);X.loc[i,'p']=pred(b,F)
X['e']=X.w-X.p;X['cl']=X.game.factorize()[0];X['old']=X.season<=2024
# level drift between periods removed, so only differences between spots count
X['e']-=X.groupby(['season','stat','kind']).e.transform('mean')
X.to_pickle(S+'X1.pkl')
C=conds(X);out=[]
for c in C:
    for st in ['All','Points','Rebounds','Assists','Threes']:
        k=C[c]&((X.stat==st)|(st=='All'));a=eff(X.e[k&X.old].values,X.cl[k&X.old].values);b=eff(X.e[k&~X.old].values,X.cl[k&~X.old].values);out.append([c,st,*a,*b])
R=pd.DataFrame(out,columns=['trend','stat','n1','g1','e1','t1','n2','g2','e2','t2']);R.to_pickle(S+'R1.pkl')
from math import erfc
R['pv']=R.t1.abs().map(lambda t:erfc(t/2**.5));r=R.pv.rank();R['bh']=R.pv<=.05*r/len(R);bar=R.pv[R.pv<=.05*r/len(R)].max();R['ok']=(R.pv<=bar)&(np.sign(R.e1)==np.sign(R.e2))&(R.t2.abs()>=2.4)
pd.set_option('display.width',200);A=R[R.stat=='All'];print(len(X),X.date.nunique());print(A.round(2)[['trend','g1','e1','t1','g2','e2','t2','ok']].to_string(index=False));print(R[(R.stat!='All')&R.ok].round(2)[['trend','stat','e1','t1','e2','t2']].to_string(index=False))
R.to_json(S+'r1.json',orient='records')
