# One call per player from everything on the page: chance to lead (projection, trends, spread, total, injuries), the four leans and his game's over/under lean.
# Weights and cutoffs are set on 2018-19 to 2023-24, then counted on the nights since, by slate size. python3 tiers.py CANDIDATES.csv OU_A.csv OU_B.csv OU_C.csv A B C D
import sys,math,numpy as np,pandas as pd
from scipy.optimize import minimize
K=['date','athlete_id','game_id'];T={'athlete_id':str,'game_id':str};P=pd.read_csv(sys.argv[1],dtype=T)
ou={}
for n,f,s in zip('abc',sys.argv[2:5],(.7929,.8492,.8079)):e=pd.read_csv(f,dtype=T).set_index('game_id').edge;ou[n]=P.game_id.map(e).fillna(0)/s/3
P['ou']=sum(ou.values());P['x']=0.
for f,s in zip(sys.argv[5:9],(.6088,1.6766,.6551,1.2174)):P=P.merge(pd.read_csv(f,dtype=T).drop_duplicates(K)[K+['edge']],on=K,how='left');P['x']+=P.pop('edge').fillna(0)/s/4
P['lc']=np.log(P.chance.clip(1e-5));P=P[P.games_tonight>=2];P['old']=P.season<2025;n=P.groupby('date').led.transform('sum');P=P[n>0].reset_index(drop=True)
P['deep']=(P.place>10).astype(float)*np.minimum(P.x,0)
F=['lc','x','deep','ou']
def fit(D,F):
    ix=[(D.loc[i,F].to_numpy(float),D.loc[i,'led'].to_numpy(float)) for i in D.groupby('date').groups.values()]
    def f(w):
        t=0;g=np.zeros(len(F))
        for X,y in ix:z=X@w;p=np.exp(z-z.max());p/=p.sum();y=y/y.sum();t-=(y*np.log(p)).sum();g-=X.T@(y-p)
        return t+.5*np.sum((w-np.eye(len(F))[0])**2),g
    return minimize(f,np.eye(len(F))[0],jac=True).x
def score(D,w,F):z=D[F].to_numpy(float)@w;s=pd.Series(z,index=D.index);e=np.exp(s-s.groupby(D.date).transform('max'));return e/e.groupby(D.date).transform('sum')
def loss(D,q):y=D.led/D.groupby('date').led.transform('sum');return (-(y*np.log(q.clip(1e-9)))).groupby(D.date).sum()
O,H=P[P.old],P[~P.old]
for c in(['lc'],['lc','x'],['lc','x','deep'],F):
    w=fit(O,c);a,b=loss(H,H.chance/H.groupby('date').chance.transform('sum')),loss(H,score(H,w,c));u=a-b;print(c,w.round(3),'held-back loss',round(a.mean(),4),round(b.mean(),4),'t',round(u.mean()/u.std()*math.sqrt(len(u)),2))
w=fit(O,F);P['q']=score(P,w,F);P['r']=P.groupby('date').q.rank(ascending=False,method='first');P['size']=pd.cut(P.games_tonight,[1,4,7,10,16],labels=['2-4','5-7','8-10','11+'])
cal=lambda D:D.groupby(pd.cut(D.q,[0,.005,.01,.02,.04,.07,.1,.15,.2,.3,1]),observed=True).agg(n=('q','size'),q=('q','mean'),led=('led','mean')).round(3)
print(cal(P[~P.old]).to_string())
for lab,cuts in(('chance 15/6/2',(.15,.06,.02)),('chance 12/5/1.5',(.12,.05,.015)),('chance 10/4/1',(.1,.04,.01))):
    P['tier']=np.select([P.q>=c for c in cuts],['1 target','2 consider','3 long shot'],'4 avoid')
    for l,D in(('older',P[P.old]),('HELD BACK',P[~P.old])):
        print('\n',lab,l)
        for z,d in [('all',D)]+list(D.groupby('size',observed=True)):
            n=d.date.nunique();print(f"  {z:5} {n:4} nights",' | '.join(f"{t[2:]}: {len(v)/n:.1f} a night, {100*v.led.sum()/d.led.sum():.0f}% of kings, {100*v.led.mean():.1f}% each" for t,v in d.groupby('tier')))
if len(sys.argv)>9:P.to_pickle(sys.argv[9])
