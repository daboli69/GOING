# The legs the page suggests: players leaning up, at the highest ordinary rung (10+, 15+ ...) with a 75% chance. Held-back nights. python3 ladder_legs.py ROWS.csv ALL.csv PARAMS.json
import sys,json,numpy as np,pandas as pd
from scipy.stats import nbinom
P=json.load(open(sys.argv[3]));I={'game_id':str,'athlete_id':str};R=pd.read_csv(sys.argv[1],dtype=I);R=R[R.season>=2025];X=pd.read_csv(sys.argv[2],dtype=I).pivot(index=['game_id','athlete_id'],columns='stat',values='boost').add_prefix('x_').reset_index();R=R.merge(X,on=['game_id','athlete_id'])
RUNG=dict(pts=range(5,45,5),reb=range(4,17,2),ast=range(2,15,2),tpm=range(1,8),pra=range(10,65,5));CUT=dict(pts=(.12,.21,0),reb=(.10,.16,0),ast=(.14,.23,1.5),tpm=(.12,.19,1.),pra=(.11,.19,0));sz=lambda s,m:np.exp(P[s]['c0']+P[s]['c1']*np.log(m))
def pool(up):
    L=[]
    for s,ls in RUNG.items():
        b=R['base_'+s];x=R['x_'+s];q=R[(b>=CUT[s][2])&((x>=CUT[s][0]) if up else True)];b=q['base_'+s].to_numpy();m=b*np.exp(q['x_'+s].to_numpy()) if up else b
        c=np.array([nbinom.sf(l-1,sz(s,m),sz(s,m)/(sz(s,m)+m)) for l in ls]);j=(c>=.75).sum(0)-1;ok=j>=0;k=np.arange(len(q));line=np.array(list(ls))[np.maximum(j,0)]
        L.append(pd.DataFrame(dict(date=q.date,season=q.season,game=q.game_id,who=q.athlete_id,stat=s,line=line,said=c[np.maximum(j,0),k],plain=nbinom.sf(line-1,sz(s,b),sz(s,b)/(sz(s,b)+b)),size=(q['x_'+s]/CUT[s][1]).to_numpy(),hit=(q[s].to_numpy()>=line)))[ok])
    return pd.concat(L)
U=pool(True);print('every leg',len(U),U[['said','plain','hit']].mean().round(3).to_dict());print(U.groupby('stat')[['said','plain','hit']].agg('mean').round(3))
for name,by in(('strongest lean first','size'),('likeliest first','said')):
    T=U.sort_values(['date',by],ascending=[True,False]).drop_duplicates(['date','who'])
    for n in(5,10):q=T.groupby('date').head(n);print(name,n,len(q),q[['said','plain','hit']].mean().round(3).to_dict(),q.groupby('season').hit.mean().round(3).to_dict())
    G=T.drop_duplicates(['date','game'])
    for n in(3,5):
        q=G.groupby('date').head(n);q=q[q.groupby('date').hit.transform('size')==n];g=q.groupby('date');print(' ticket of',n,'nights',g.ngroups,'hit',round(g.hit.min().mean(),3),'said',round(g.said.prod().mean(),3),'plain',round(g.plain.prod().mean(),3))
