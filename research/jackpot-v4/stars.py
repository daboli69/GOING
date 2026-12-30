import sys,numpy as np,pandas as pd
sys.path.insert(0,'../f4');import lib
from concurrent.futures import ProcessPoolExecutor
L=[]
for f in ('../f4/data/legs.csv.gz','../f4_judge/held.csv.gz'):
    x=lib.board(f);L.append(x)
B=pd.concat(L,ignore_index=True);B=B[(B.real==0)|(B.price_age_min<=90)].copy();B['c']=lib.close(B)
P=B.drop_duplicates(['date','athlete_id']).copy();P['u']=P.base_pts+1.5*P.base_ast;P['r']=P.groupby(['date','team']).u.rank(ascending=False)
P['stud']=(P.r<=2)|(P.base_pts>=24);P['star']=(P.base_pts>=20)|((P.r<=1)&(P.proj_min>=30))
B=B.merge(P[['date','athlete_id','stud','star','r']],on=['date','athlete_id'])
O=B.side=='Over'
sg=np.where(O,1,-1)*B.lean.fillna(0)
main=B.assign(k=(B.own_chance-.5).abs()).sort_values('k').drop_duplicates(['date','athlete_id','stat']).set_index(['date','athlete_id','stat']).line
B['main']=pd.MultiIndex.from_frame(B[['date','athlete_id','stat']]).map(main)
R={'all':B.stud|True,'28min':B.proj_min>=28,'stud':B.stud,'stud over':B.stud&O,'stud over+lean':B.stud&O&(sg>0),'stud over lean>-.05':B.stud&O&(sg>-.05),'stud over below main':B.stud&O&(B.line<=B.main),'stud over above main':B.stud&O&(B.line>=B.main),'stud over 28':B.stud&O&(B.proj_min>=28)}
ok=B[B.proj_min.notna()].date.unique();B=B[B.date.isin(ok)]
R={k:v[B.index] for k,v in R.items()}
W=['Everyone','Regulars','Stars']
def job(x):
    k,d=x;A=B[B.date==d];cur=pd.Series(lib.current(A),A.index);sgn=np.where(A.side=='Over',1,-1)*A.lean.fillna(0)
    out=[]
    for blank in (0,1):   # 1: a sitter's blank minutes count as 28+, so sitters are not dropped by the data flaw
        reg=(A.proj_min>=28)|(bool(blank)&A.proj_min.isna());st=reg&A.stud&(A.side=='Over')
        pools=[A] if k=='Everyone' else [A[reg]] if k=='Regulars' else [A[st&(sgn>0)],A[st],A[reg]]
        got=[];used=set()
        for p in pools:
            if len(got)>=5:break
            p=p[~p.athlete_id.isin(used)]
            if not len(p):continue
            for t in lib.tickets(p,cur[p.index].to_numpy(),entries=5-len(got)):got.append(t);used|=set(B.loc[t].athlete_id)
        for t in got:
            q=B.loc[t];out.append(dict(m=k,blank=blank,date=d,real=q.real.min(),n=len(t),stars=(q.stud&(q.side=='Over')).all(),c=q.c.prod(),void=q.void.max(),won=q.won.min()*(1-q.void.max())))
    return out
if __name__=='__main__':
    with ProcessPoolExecutor(4) as e:Z=pd.DataFrame(sum(e.map(job,[(k,d) for k in W for d in sorted(B.date.unique())],chunksize=4),[]))
    n=Z.groupby(['real','blank','m','date']).agg(any=('c',lambda c:1-(1-c).prod()),w=('won','max')).reset_index()
    print(n.groupby(['real','blank','m']).agg(nights=('any','size'),any=('any','mean'),hit=('w','sum')).round(3));print(n.groupby(['blank','m']).agg(nights=('any','size'),any=('any','mean'),hit=('w','sum')).round(3))
    print(Z.groupby(['real','blank','m']).agg(k=('c','size'),legs=('n','mean'),c=('c','mean'),sat=('void','mean'),won=('won','sum'),stars=('stars','mean')).round(3))
    u=n.pivot_table(index=['blank','date'],columns='m',values='any');z=u.sub(u.Everyone,axis=0);print(z.groupby('blank').agg(['mean','sem']).round(4).to_string())
