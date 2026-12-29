# Test 3: do the spots beat the last pregame price? 2026, Nov 15 to Dec 26
import pandas as pd,numpy as np,glob,json,truth
import statsmodels.api as sm,sys
from t1 import CP
D=pd.read_pickle('D.pkl');import t2
Sp=t2.Spots;D=t2.D;D=D[D.season==2026].copy();D['k']=D.player_display_name.map(truth.N)
T=pd.read_pickle('T.pkl');T['day']=T.ko.map(truth.day);T['px']=T.d5.fillna(T.d30).fillna(T.d90)
P=T[(T.res!='void')&T.px.notna()][['p','day','book','px','res']]
L=[]
for f in glob.glob('../pm/tr/nfl-parlay-legs-2026-*.json'):
    j=json.load(open(f));j=j if isinstance(j,list) else j.get('legs',j.get('rows',[]))
    L+=[x for x in j if x.get('stat')=='Anytime TD' and x.get('side') in('Over','Yes') and x.get('price')]
print(len(L),L[0])
rows=[]
for x in L:
    a=float(x['price']);d=1/a if 0<a<1 else (1+a/100 if a>0 else 1+100/-a);rows.append((truth.N(x['name']),x['date'],x.get('provider','kalshi').lower(),d,'won' if (truth.N(x['name']),x['date']) in truth.TD else 'lost'))
Q=pd.DataFrame(rows,columns=['p','day','book','px','res']);print(Q.groupby('book').agg(n=('px','size'),a=('day','min'),b=('day','max')))
have=set(zip(P.p,P.day,P.book));Q=Q[[(a,b,c) not in have for a,b,c in zip(Q.p,Q.day,Q.book)]].drop_duplicates(['p','day','book'],keep='last')
Q=Q[[(a,b) in truth.PL for a,b in zip(Q.p,Q.day)]]
A=pd.concat([P,Q[Q.book.isin(['kalshi','fanatics','draftkings'])]])
idx=D.reset_index().rename(columns={'index':'ix'})[['ix','k','gameday','game_id']]
A=A.merge(idx,left_on=['p','day'],right_on=['k','gameday']);A['y']=(A.res=='won')*1;A['q']=1/A.px;A=A[A.q.between(.03,.97)]
A['r']=np.nan
for b,i in A.groupby('book').groups.items():
    s=A.loc[i];x=sm.add_constant(np.log(s.q/(1-s.q)));A.loc[i,'r']=s.y-sm.Logit(s.y,x).fit(disp=0).predict(x)
print(A.groupby('book').agg(n=('y','size'),g=('game_id','nunique'),y=('y','mean'),q=('q','mean')))
def st(x):
    if x.game_id.nunique()<10:return '%4d g%2d   few'%(len(x),x.game_id.nunique())
    s=(x.r-x.r.mean()).groupby(x.game_id).sum();return '%4d g%2d %+5.1f t%+4.1f'%(len(x),x.game_id.nunique(),100*x.r.mean(),x.r.mean()/(np.sqrt((s**2).sum())/len(x)))
mid=sorted(A.gameday.unique())[len(A.gameday.unique())//2]
for k,b in Sp.items():
    b=pd.Series(np.asarray(b,dtype=bool),index=t2.D.index);z=A[A.ix.map(b)]
    print(f'{k:32s}',*[st(z[z.book==c]) for c in('fanatics','draftkings','kalshi')],'| halves F %+.1f %+.1f'%tuple(100*z[(z.book=='fanatics')&h].r.mean() for h in(z.gameday<mid,z.gameday>=mid)))
