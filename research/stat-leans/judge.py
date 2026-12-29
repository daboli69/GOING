# Grade rules as PREREG.md says. python3 judge.py ROWS.csv PARAMS.json FROM_SEASON NAME=OUT.csv ...
import sys,json,numpy as np,pandas as pd
from scipy.stats import nbinom,norm
from scipy.special import gammaln
SIX=['pts','reb','ast','tpm','stl','blk'];ALL=SIX+['pra','pr','pa','ra','sb'];LEG=ALL
P=json.load(open(sys.argv[2]));R=pd.read_csv(sys.argv[1],dtype={'game_id':str,'athlete_id':str});R=R[R.season>=int(sys.argv[3])].reset_index(drop=True)
size=lambda s,m:np.exp(P[s]['c0']+P[s]['c1']*np.log(m))
ll=lambda y,m,r:gammaln(y+r)-gammaln(r)-gammaln(y+1)+r*np.log(r/(r+m))+y*np.log(m/(r+m))
sf=lambda L,s,m:nbinom.sf(np.floor(L),size(s,m),size(s,m)/(size(s,m)+m))
lo=lambda p:np.log(p/(1-p));ex=lambda x:1/(1+np.exp(-x))
def t(x):x=np.asarray(x,float);x=x[~np.isnan(x)];return x.mean()/(x.std(ddof=1)/len(x)**.5)
def holm(ps):
    o=np.argsort(ps);out=np.zeros(len(ps));m=0
    for k,i in enumerate(o):m=max(m,(len(ps)-k)*ps[i]);out[i]=min(1,m)
    return out
nights=R.date;seas=R.season;rules={}
for a in sys.argv[4:]:
    n,f=a.split('=');o=pd.read_csv(f,dtype={'game_id':str,'athlete_id':str}).set_index(['stat','game_id','athlete_id'])[['boost','adj_over','adj_under']]
    assert o.index.is_unique;rules[n]={}
    for s in ALL:
        x=o.loc[s].reindex(pd.MultiIndex.from_arrays([R.game_id,R.athlete_id]));print(n,s,'missing',int(x.boost.isna().sum())) if x.boost.isna().any() else None
        rules[n][s]=x.fillna(0).to_numpy()
def bynight(v):return pd.Series(v).groupby(nights.values).mean()
print('nights',nights.nunique(),'player games',len(R));tot={}
for n,r in rules.items():
    print('\n==',n);gain=0;ps=[];tab={}
    for s in ALL:
        m=R['base_'+s].to_numpy();b=r[s][:,0];y=R[s].to_numpy();g=ll(y,m*np.exp(b),size(s,m*np.exp(b)))-ll(y,m,size(s,m));e=bynight(g)
        if s in SIX:gain=gain+g
        yr=[t(bynight(np.where(seas==k,g,np.nan)).dropna()) for k in sorted(seas.unique())]
        c=np.quantile(np.abs(b),.8);k=np.abs(b)>=max(c,1e-9);over=(y>R['line_'+s]).to_numpy();right=np.where(b>0,over,~over);bar=np.where(b>0,R['p_'+s],1-R['p_'+s])
        tab[s]=dict(gain=g.mean()*1000,t=t(e),seasons=' '.join('%.1f'%v for v in yr),strong=int(k.sum()),right=right[k].mean() if k.any() else np.nan,bar=bar[k].mean() if k.any() else np.nan,plus=right[k&(b>0)].mean() if (k&(b>0)).any() else np.nan,plusbar=bar[k&(b>0)].mean() if (k&(b>0)).any() else np.nan)
    d=pd.DataFrame(tab).T;d['holm']=np.nan;d.loc[SIX,'holm']=holm([1-norm.cdf(float(d.t[s])) for s in SIX]);print(d.to_string(float_format=lambda v:'%.3f'%v));tot[n]=t(bynight(gain));print('six stats together t %.2f'%tot[n])
h=holm([1-norm.cdf(v) for v in tot.values()]);print('\nHolm over rules',{k:round(float(v),4) for k,v in zip(tot,h)})
def legs(adj):   # every safe leg with a chance
    L=[]
    for s in LEG:
        m=R['base_'+s].to_numpy();a=adj[s] if adj else np.zeros((len(R),3));mm=m*np.exp(a[:,0]);eo=R['easy_over_'+s].to_numpy();eu=R['easy_under_'+s].to_numpy();ok=~np.isnan(eo)
        po=ex(lo(np.clip(sf(np.where(ok,eo,.5),s,mm),1e-4,.9999))+a[:,1]);pu=ex(lo(np.clip(1-sf(eu,s,mm),1e-4,.9999))+a[:,2]);y=R[s].to_numpy()
        for side,p,hit,k in(('over',po,y>np.nan_to_num(eo),ok),('under',pu,y<eu,np.ones(len(R),bool))):L.append(pd.DataFrame(dict(date=R.date,season=R.season,game=R.game_id,who=R.athlete_id,stat=s,side=side,p=p,hit=hit))[k])
    return pd.concat(L)
def night(L,filt=lambda L:L):
    L=filt(L).sort_values(['date','p'],ascending=[True,False],kind='stable').drop_duplicates(['date','who']);o={}
    for k in(5,10):x=L.groupby('date').head(k);x=x[x.groupby('date').hit.transform('size')==k];o[f'top{k}']=x.groupby('date').hit.mean()
    G=L.drop_duplicates(['date','game'])
    for k in(3,5,6):x=G.groupby('date').head(k);x=x[x.groupby('date').hit.transform('size')==k];o[f'all{k}']=x.groupby('date').hit.min().astype(float)
    return o,L.groupby('date').head(5)
print('\nSafe legs: likeliest five and ten a night, tickets from different games')
F={'any leg':lambda L:L,'overs, four main stats':lambda L:L[(L.side=='over')&L.stat.isin(['pts','reb','ast','tpm'])],'overs, any':lambda L:L[L.side=='over']}
B=legs(None);print('all safe legs hit %.3f'%B.hit.mean())
for fn,f in F.items():
    base,_=night(B,f);print('\n--',fn,'| bar',{k:round(float(v.mean()),4) for k,v in base.items()})
    for n,r in rules.items():
        o,top=night(legs(r),f);print(f'{n:9s}',{k:(round(float(v.mean()),4),'t %.1f'%t((v-base[k]).dropna()),len(v)) for k,v in o.items()},'said %.3f'%top.p.mean(),dict((top.stat+' '+top.side).value_counts().head(5)))
