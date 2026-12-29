# How often is the night's PRA leader in our first 1, 3, 5 with and without the leans? python3 leaders.py CANDIDATES.csv LINES.json A.csv B.csv C.csv D.csv
import sys,json,math,numpy as np,pandas as pd
from scipy.optimize import minimize_scalar
from scipy.stats import norm
K=['date','athlete_id','game_id'];P=pd.read_csv(sys.argv[1],dtype={'athlete_id':str,'game_id':str});LN=json.load(open(sys.argv[2]))
for n,f in zip('ABCD',sys.argv[3:7]):P=P.merge(pd.read_csv(f,dtype={'athlete_id':str,'game_id':str}).drop_duplicates(K)[K+['edge','lead']].rename(columns={'edge':'e'+n,'lead':'l'+n}),on=K,how='left')
P=P.fillna({c+n:0 for c in'el' for n in'ABCD'});old=P.season<2025
sd={n:P.loc[old&(P['e'+n]!=0),'e'+n].std() for n in'ABCD'};P['x']=sum(P['e'+n]/sd[n] for n in'ABCD')/4;P['l']=sum(P['l'+n] for n in'ABCD')
NI=[(d.season.iloc[0],k,d.reset_index(drop=True)) for k,d in P[P.games_tonight>=3].groupby('date') if len(d)>=40 and d.led.sum()]
def run(N,z):
    L=[];H=[]
    for _,_,d in N:
        v=z(d);q=np.exp(v-v.max());q/=q.sum();y=d.led.values;L.append(-(np.log(q)*y).sum()/y.sum());o=np.argsort(-q,kind='stable');H.append([y[o[:k]].max() for k in(1,3,5,8)])
    return np.array(L),np.array(H)
b=lambda d:np.log(d.chance.clip(1e-6).values)
O=[n for n in NI if n[0]<2025];H=[n for n in NI if n[0]>=2025]
w=minimize_scalar(lambda w:run(O,lambda d:b(d)+w*d.x.values)[0].mean(),bounds=(0,3),method='bounded').x;print('weight on the average edge, fitted on the older nights',round(w,3),'spreads',{k:round(v,3) for k,v in sd.items()})
def show(t,N,f,g=b):
    a,h=run(N,g);c,i=run(N,f);u=a-c;print(f"{t:44} {len(N)} nights loss {a.mean():.3f} -> {c.mean():.3f} t {u.mean()/(u.std(ddof=1)/math.sqrt(len(u))):+.2f} | first 1/3/5/8: {' '.join(f'{100*v:.1f}' for v in h.mean(0))} -> {' '.join(f'{100*v:.1f}' for v in i.mean(0))} | first pick won {int(h[:,0].sum())} -> {int(i[:,0].sum())}, top three {int(h[:,1].sum())} -> {int(i[:,1].sum())}")
M=dict(edge=lambda d:b(d)+w*d.x.values,leads=lambda d:b(d)+d.l.values)
for m,f in M.items():
    show(m+' older',O,f);show(m+' HELD BACK',H,f)
    for y in(2025,2026,2027):show(f'{m} {y}',[n for n in H if n[0]==y],f)
# With betting lines in the projection, as the page has them: 3/4 line, 1/4 ours. Each player's chance by adding up over the winning number.
def lined(d):
    l=[LN.get(a+'|'+i) or {} for a,i in zip(d.date,d.athlete_id)];s=np.array([x['Points']+x['Rebounds']+x['Assists'] if len([k for k in('Points','Rebounds','Assists') if x.get(k) is not None])==3 else np.nan for x in l])
    d['lines']=np.isfinite(s).sum();mu=np.where(np.isfinite(s),.75*s+.25*d.proj,d.proj);sg=np.maximum(4,1.65*np.sqrt(np.maximum(1,mu)));g=np.linspace(15,110,400);F=norm.logcdf((g[:,None]-mu)/sg);p=(np.exp(F.sum(1,keepdims=True)-F)*norm.pdf((g[:,None]-mu)/sg)/sg).sum(0);d['base']=np.log(np.maximum(1e-6,p/p.sum()));return d
V=[(a,k,lined(d)) for a,k,d in H if a==2027 and k>='2026-11-17'];V=[n for n in V if n[2].lines.iloc[0]>=12]
bl=lambda d:.85*d.base.values
for q in(.25,.5,1):show(f'with lines, edge x{q}',V,lambda d:bl(d)+q*w*d.x.values,bl)
for q in(.25,.5,1):show(f'with lines, leads x{q}',V,lambda d:bl(d)+q*d.l.values,bl)
show('same nights, no lines, edge',V,M['edge'])
# Winners by lean size, among all at 25+ projected
P['f']=pd.cut(P.x,[-9,-.434,0,.477,9],labels=['well below','below','above','well above']);h=P[(~old)&(P.proj>=25)&(P.games_tonight>=3)]
for t,d in(('all',h),('top ten',h[h.place<=10]),('11th or lower',h[h.place>10])):print(t,{k:(len(v),int(v.led.sum()),round(v.chance.sum(),1),f"{100*v.led.mean():.1f}%") for k,v in d.groupby('f',observed=True)})
