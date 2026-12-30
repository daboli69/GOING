import sys,numpy as np,pandas as pd
sys.path.insert(0,'../f4');import lib;from lib import logit,sig
from concurrent.futures import ProcessPoolExecutor

B=pd.read_pickle('H.pkl');B=B[B.decimal.between(1.25,5)&(B.start-B.groupby('date').start.transform('min')>=0)].copy().reset_index(drop=True)
P=B.drop_duplicates(['date','athlete_id']).copy();P['u']=P.base_pts+1.5*P.base_ast;P['r']=P.groupby(['date','team']).u.rank(ascending=False);P['stud']=(P.r<=2)|(P.base_pts>=24)
B=B.merge(P[['date','athlete_id','stud']],on=['date','athlete_id'])
B['c']=pd.concat([B.kclose,B.nclose],axis=1).mean(axis=1).fillna(pd.concat([B.kalshi,B.novig],axis=1).mean(axis=1)).fillna(.2*B.dk+.8*B.own_chance).fillna(B.own_chance)*(1-B.void)
sgn=np.where(B.side=='Over',1,-1);need=B.own
g=np.c_[B.kalshi-need,B.novig-need,B.pinnacle-need];n=(~np.isnan(g)).sum(1);B['strong']=(n>=2)&(np.nanmin(np.where(np.isnan(g),9,g),1)>=.02)&(np.nanmax(np.where(np.isnan(g),-9,g),1)<=.10)
def chance(N,k):
    kl=k.startswith('KL ');k=k[3:] if kl else k
    K,V,Pn=N.kalshi,N.novig,N.pinnacle;o=logit(N.own_chance)
    f={'now':K,'novig fills':K.fillna(V),'mean':pd.concat([K,V],axis=1).mean(axis=1),'novig first':(.3*K+.7*V).fillna(V).fillna(K),'+EV fair (K,N,P)':pd.concat([K,V,Pn],axis=1).mean(axis=1)}
    q=f['mean' if 'strong' in k else k]
    if k=='now+strong':q=K
    l=np.where(q.notna(),.87*logit(q)+.13*o,np.where(N.dk.notna(),.2*logit(N.dk)+.8*o,o))
    x=np.nan_to_num(logit(N.model_plain)-l)*N.model_plain.notna();l=l+.184*x+.708*N.lean*np.where(N.side=='Over',1,-1)+(.12*N.strong if 'strong' in k else 0)
    listed=(K.notna() if kl or k in('now','now+strong') else (K.notna()|V.notna())).groupby(N.athlete_id).transform('any').to_numpy()
    s=.012*np.where(N.rest==1,3,1)*np.where(N.missed_last>0,4,1);return pd.Series(sig(l)*(1-np.where(~listed,np.maximum(s,.15),s)),N.index)
W=['now','now+strong','novig fills','mean','novig first','+EV fair (K,N,P)','mean+strong']


D=sorted(B.date.unique())
def job(x):
    k,tau,d,step=x;Q=B[B.date==d];used=set();out=[]
    if tau==9:hours=[60]
    else:hours=range(600,59,-step)
    for lead in hours:
        N=Q[(Q.lead==lead)&~Q.athlete_id.isin(used)]
        if len(N)<20:continue
        p=chance(Q[Q.lead==lead],k)[N.index]
        while len(out)<5:
            t=lib.tickets(N,p[N.index].to_numpy(),entries=1,step=.01)
            if not t:break
            t=t[0];said=p[t].prod()
            if lead>60 and said<tau:break
            out.append(dict(m=k,tau=tau,date=d,lead=lead,said=said,c=B.c[t].prod(),strong=B.strong[t].sum(),n=len(t),void=B.void[t].max(),won=B.won[t].min()*(1-B.void[t].max()),lh=B.won[t][B.void[t]==0].sum(),lp=B.c[t][B.void[t]==0].sum()))
            used|=set(B.athlete_id[t]);N=N[~N.athlete_id.isin(used)]
        if len(out)==5:break
    return out
if __name__=='__main__':
    X=[(k,t,d,60) for k in sys.argv[1].split(',') for t in map(float,sys.argv[2].split(',')) for d in D]
    with ProcessPoolExecutor(4) as e:Z=pd.DataFrame(sum(e.map(job,X,chunksize=2),[]))
    Z.to_csv('pl_'+sys.argv[3]+'.csv',index=False);print('done',len(Z))
