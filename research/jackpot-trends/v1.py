from lib import *
S='/tmp/claude-0/s/827694363349/scratchpad/'
D=pd.read_pickle(S+'jt/D2.pkl');print(list(D.columns));D=D[D.result.isin(['won','lost','void'])].copy()
f=[c for c in D.columns if 'first' in c.lower()];print(f,D[f].head(2).to_dict())
t=pd.to_datetime(D.tip,utc=True,format='mixed');D['last']=(t-pd.to_datetime(D.observedAt,utc=True,format='mixed')).dt.total_seconds()/3600
fc=1
D['fst']=(t-pd.to_datetime(D.firstSeen,utc=True,format='mixed')).dt.total_seconds()/3600
V=D.groupby(['date','game','player']).agg(v=('result',lambda s:(s=='void').all()),last=('last','min'),fst=('fst','max'),rest=('rest','first'),t4=('third4','first'),m=('n','first')).reset_index()
V['b2b']=V.rest==1;V['spot']=np.where(V.b2b,'b2b',np.where(V.t4==True,'3in4',np.where(V.rest.between(4,8),'rest','other')))
for T in (8,5,3,1.5,.75,.4):
    k=(V.fst>=T)&(V['last']<=T+.5)&(V['last']>=0);k2=(V.fst>=T)
    # posted at T: first seen before T, and last seen at or after T (or later than T)
    P=V[(V.fst>=T)&(V['last']<=T)]
    print(T,len(P),P.groupby('spot').v.agg(['size','mean']).round(4).to_dict('index'))
