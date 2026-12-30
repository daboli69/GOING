import sys,re,json,unicodedata,numpy as np,pandas as pd
sys.path.insert(0,'../f4');import lib
from scipy.stats import nbinom
C='date lead game start name s side line price own age kalshi novig pinnacle dk fd mgm kclose nclose void value'.split()
B=pd.concat([pd.read_csv(f'b{i}.csv',names=C,dtype={'game':str}) for i in range(4)],ignore_index=True)
nm=lambda x:re.sub(r'[^a-z]','',re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?','',unicodedata.normalize('NFKD',str(x)).encode('ascii','ignore').decode().lower()))
B['k']=B.name.map(nm)
L=[pd.read_csv(f,dtype={'game':str,'athlete_id':str},low_memory=False) for f in('../f4/data/legs.csv.gz','../f4_judge/held.csv.gz')]
L=pd.concat(L);L['k']=L.name.map(nm);cols=['base_pts','base_reb','base_ast','base_tpm','lean_pts','lean_reb','lean_ast','lean_tpm','proj_min','rest','missed_last','team']
P=L.drop_duplicates(['date','k'])[['date','k','athlete_id']+cols]
B=B.merge(P,how='left',on=['date','k']);print('matched',B.athlete_id.notna().mean(),B[B.athlete_id.isna()].groupby('date').size().to_dict())
B['athlete_id']=B.athlete_id.fillna(B.k)
m=sum((B['base_'+s].where(B.s==s,0) for s in('pts','reb','ast','tpm')),0);pj=json.load(open('../st/params.json'))if __import__('os').path.exists('../st/params.json') else json.load(open('../f4/data/params.json'))
z=np.exp(B.s.map(lambda s:pj[s]['c0'])+B.s.map(lambda s:pj[s]['c1'])*np.log(np.maximum(m,.02)));o=nbinom.sf(np.floor(B.line),z,z/(z+m));B['model_plain']=np.where(m.isna(),np.nan,np.where(B.side=='Over',o,1-o))
B['lean']=sum((B['lean_'+s].where(B.s==s,0).fillna(0) for s in('pts','reb','ast','tpm')),0)
v=pd.to_numeric(B.value,errors='coerce');B['won']=np.where(B.void==1,0,((v>B.line)==(B.side=='Over')).astype(int));B['decimal']=lib.dec(B.price)
# the page's own-price chance: Fanatics' margin by price band, two-sided lines by pair
F=B.set_index(['date','lead','game','k','s','side','line']).own
opp=pd.Series(F.reindex(pd.MultiIndex.from_arrays([B.date,B.lead,B.game,B.k,B.s,np.where(B.side=='Over','Under','Over'),B.line])).to_numpy())if F.index.is_unique else None
mk=np.array([next(1/r if 0 else r for hi,r in lib.MARK if q<hi) for q in B.own]);B['own_chance']=B.own/mk
B=B.sort_values('price',ascending=False).drop_duplicates(['date','lead','game','k','s','side','line']);B=B[(B.price<1e5)]
B.to_pickle('B.pkl');print(len(B),B.groupby('lead').size())
Q=B[(B.lead==60)&B.decimal.between(1.25,5)]
print('coverage',Q[['kalshi','novig','pinnacle','dk','fd','mgm']].notna().mean().round(3).to_dict(),'K|N',(Q.kalshi.notna()|Q.novig.notna()).mean());print(Q.groupby(['s','side'])[['kalshi','novig','pinnacle','dk']].agg(lambda x:x.notna().mean()).round(2).assign(n=Q.groupby(['s','side']).size()))
