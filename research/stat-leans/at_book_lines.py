# Does the chance hold at the lines sportsbooks really post? Graded legs of this season (Nov 13 on). python3 at_book_lines.py LEGS_DIR ROWS.csv ALL.csv PARAMS.json
import sys,json,glob,numpy as np,pandas as pd
from concurrent.futures import ProcessPoolExecutor
from scipy.stats import nbinom
from scipy.optimize import minimize
def one(f):
    o=[]
    for l in json.load(open(f)):
        r=l.get('result') or l.get('status') or l.get('outcome');r=r if isinstance(r,str) else (r or {}).get('result') if isinstance(r,dict) else r
        if l.get('price') and l.get('stat') and r is not None:o.append((l['date'],l['game'],l['player'],l['stat'],l['side'],l['line'],l['price'],l.get('pairedPrice'),l['provider'],str(r).lower()))
    return o
if __name__=='__main__':
    with ProcessPoolExecutor(4) as x:L=pd.DataFrame(sum(x.map(one,sorted(glob.glob(sys.argv[1]+'/*.json'))),[]),columns='date game player stat side line price pair book result'.split())
    print(L.result.value_counts().to_dict(),L.book.value_counts().to_dict());L=L[L.result.isin(['win','loss','hit','miss','won','lost'])];L['hit']=L.result.isin(['win','hit','won']).astype(float)
    imp=lambda a:np.where(a>0,100/(a+100),-a/(100-a));a=pd.to_numeric(L.price.astype(str).str.replace('+',''),errors='coerce').to_numpy(float);b=pd.to_numeric(L.pair.astype(str).str.replace('+',''),errors='coerce').to_numpy(float);p,q=imp(a),imp(b);L['book_p']=np.where(np.isfinite(q),p/(p+q),p*.97)
    P=json.load(open(sys.argv[4]));K={'Points':'pts','Rebounds':'reb','Assists':'ast','Threes':'tpm'};R=pd.read_csv(sys.argv[2],dtype={'game_id':str,'athlete_id':str});R=R[R.season==2027].set_index(['game_id','athlete_id']);X=pd.read_csv(sys.argv[3],dtype={'game_id':str,'athlete_id':str});X=X[X.date>='2026-10']
    B=pd.concat([R['base_'+s].rename('base').to_frame().assign(stat=s) for s in K.values()]).reset_index().merge(X[['game_id','athlete_id','stat','boost']],on=['game_id','athlete_id','stat']);L['s']=L.stat.map(K);L=L.dropna(subset=['s']).merge(B,left_on=['game','player','s'],right_on=['game_id','athlete_id','stat'])
    for c,m in(('old',L.base),('new',L.base*np.exp(L.boost))):
        c0,c1=L.s.map(lambda s:P[s]['c0']),L.s.map(lambda s:P[s]['c1']);r=np.exp(c0+c1*np.log(m));o=nbinom.sf(np.floor(L.line),r,r/(r+m));L[c]=np.clip(np.where(L.side=='Over',o,1-o),.01,.99)
    L['up']=L.boost*np.where(L.side=='Over',1,-1);L=L[L.side=='Over'].drop_duplicates(['game','player','s','line','book']);lo=lambda p:np.log(np.clip(p,.01,.99)/(1-np.clip(p,.01,.99)));ll=lambda y,p:-(y*np.log(p)+(1-y)*np.log(1-p))
    print('graded overs',len(L),L.date.min(),L.date.max(),L.date.nunique())
    print('log loss: starting projection %.4f, with leans %.4f, the price %.4f'%tuple(ll(L.hit,np.clip(L[c],.01,.99)).mean() for c in('old','new','book_p')))
    for c in('new',):print(L.groupby(pd.cut(L[c],[0,.2,.3,.4,.5,.6,.7,.8,.9,1])).agg(n=('hit','size'),said=(c,'mean'),price=('book_p','mean'),hit=('hit','mean')).round(3))
    mid=L[(L.book_p>.42)&(L.book_p<.58)];print('lines near even, by lean');print(mid.groupby(pd.cut(mid.boost,[-1,-.2,-.12,-.05,.05,.12,.2,1])).agg(n=('hit','size'),said=('new','mean'),price=('book_p','mean'),hit=('hit','mean')).round(3))
    d=sorted(L.date.unique());h=d[len(d)//2];A,T=L[L.date<h],L[L.date>=h]
    f=lambda w,D:1/(1+np.exp(-(w[0]+w[1]*lo(D.book_p)+w[2]*lo(D.new))));w=minimize(lambda w:ll(A.hit,np.clip(f(w,A),1e-4,1-1e-4)).mean(),[0,1,0]).x;g=ll(T.hit,T.book_p.clip(.01,.99))-ll(T.hit,f(w,T));n=g.groupby(T.date).sum();print('mix fitted on the first half',w.round(3),'gain over the price on the second half %.5f t %.1f'%(g.mean(),n.sum()/np.sqrt((n**2).sum())))
