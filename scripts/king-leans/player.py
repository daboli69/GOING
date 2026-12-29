"""Search D, the player himself. python3 predict.py DATA_DIR OUT.csv
Weights W were fitted on seasons 2020-2024 and are frozen here; every feature uses only the player's earlier games."""
import os,sys
os.environ['OMP_NUM_THREADS']='1';os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np,pandas as pd
W={'F': ['d_e10', 'proj', 's_luck_m3', 's_luck_m2', 's_luck_ftm', 'last', 'tr_use', 's_use'], 'lo': [-8.049909, 25.01, -2.71182, -2.846703, -1.245917, -28.5388, -0.069083, 0.154176], 'hi': [5.984518, 53.58326, 2.48171, 2.630599, 1.092776, 30.406, 0.082116, 0.392716], 'm': [-0.027041, 32.665705, 0.060247, 0.09339, 0.066775, 0.652789, 0.001933, 0.264113], 's': [1.864624, 5.968634, 0.676619, 0.865436, 0.25524, 9.217988, 0.02359, 0.046487], 'w': [0.914177, -0.38039, -0.39494, -0.189892, -0.17019, 0.370117, 0.309034, 0.309622], 'b0': 0.1081, 'lead': [0.1439, 0.6003, 0.0589, 0.05053, 0.07803]}
SHRINK=.9
def features(D):
    c=pd.read_csv(f'{D}/candidates.csv')
    col=dict(minutes='min',points='pts',field_goals_made='fgm',field_goals_attempted='fga',three_point_field_goals_made='m3',three_point_field_goals_attempted='a3',free_throws_made='ftm',free_throws_attempted='fta',rebounds='reb',assists='ast',turnovers='tov')
    p=pd.read_csv(f'{D}/players.csv',low_memory=False,usecols=['game_id','game_date','season','athlete_id','team_abbreviation']+list(col)).rename(columns={**col,'game_date':'date','team_abbreviation':'team'})
    for k in col.values():p[k]=pd.to_numeric(p[k],errors='coerce')
    p=p[p['min']>0].fillna({k:0 for k in col.values()})
    p['usev']=p.fga+.44*p.fta+p.tov
    t=p.groupby(['game_id','team'])[['min','usev']].transform('sum')
    p['use']=(p.usev/t.usev.clip(lower=1)/(p['min']/(t['min'].clip(lower=1)/5)).clip(lower=.05)).clip(0,.8)
    p['pra']=p.pts+p.reb+p.ast;p['a2']=p.fga-p.a3;p['m2']=p.fgm-p.m3
    p=p.merge(c[['game_id','athlete_id','proj']].drop_duplicates(['game_id','athlete_id']),on=['game_id','athlete_id'],how='left')
    p=p.sort_values(['athlete_id','date','game_id'],kind='stable').drop_duplicates(['athlete_id','date']).reset_index(drop=True)
    A=p.athlete_id;S=[p.athlete_id,p.season]
    before=lambda x,by:x.groupby(by).cumsum()-x          # sum over earlier games only
    one=pd.Series(1.,index=p.index);n=before(one,S);N=before(one,A)
    e=p.groupby('athlete_id').pra.ewm(halflife=10).mean().reset_index(level=0,drop=True).sort_index()
    f=p[['game_id','athlete_id']].copy();f['e10']=e.groupby(A).shift(1)
    f['last']=(p.pra-p.proj).groupby(S).shift(1)
    u=before(p.use,S);f['s_use']=u/n.clip(lower=1)
    l5=(u-u.groupby(S).shift(5).fillna(0))/n.clip(1,5);f['tr_use']=l5.where(n>=3)-f.s_use
    for m,a,lg,K,v in(('m2','a2',.52,150,2),('m3','a3',.355,250,3),('ftm','fta',.77,80,1)):
        ms,as_=before(p[m],S),before(p[a],S);pc=(before(p[m],A)-ms+K*lg)/(before(p[a],A)-as_+K)
        f['s_luck_'+m]=v*(ms-pc*as_)/n.clip(lower=1)
    f['sh50']=before((p.pra>=50)*1.,A)/(N+20)
    o=c.merge(f,on=['game_id','athlete_id'],how='left');o['d_e10']=o.e10-o.proj
    return o
NAMES=dict(d_e10=('long form above projection','long form below projection'),proj=('modest projection','very high projection'),last=('big last game','poor last game'))
def label(k,x):
    if k in NAMES:return NAMES[k][0 if x>0 else 1]
    if 'luck' in k:return 'shooting below his norm, due to rise' if x>0 else 'shooting above his norm, due to cool'
    return 'bigger share of the offense' if x>0 else 'smaller share of the offense'
def main(D,out):
    o=features(D);F=W['F'];lo,hi,m,s,w=(np.array(W[k]) for k in('lo','hi','m','s','w'))
    C=(np.clip(o[F].fillna(0).values,lo,hi)-m)/s*w*SHRINK
    edge=C.sum(1)+W['b0']*SHRINK;k=(o.proj>=25).values
    a,b,q,vm,vs=W['lead'];lc=np.log(o.chance.clip(lower=1e-9)).values
    z=(1+a)*lc+k*(b*(edge/5)+q*((o.sh50.fillna(vm).values-vm)/vs).clip(-3,3))
    z=pd.Series(z);e=np.exp(z-z.groupby(o.date).transform('max'));pr=e/e.groupby(o.date).transform('sum')
    r=o[['date','athlete_id','game_id']].copy();r['edge']=edge.round(3);r['lead']=(np.log(pr.clip(lower=1e-12))-lc).round(4)
    # one label for each family of reasons: shooting luck and usage are summed first
    g=pd.DataFrame(C,columns=F);G=pd.DataFrame({'d_e10':g.d_e10,'proj':g.proj,'luck':g.filter(like='luck').sum(axis=1),'last':g['last'],'use':g.tr_use+g.s_use})
    same=G.where(np.sign(G).eq(np.sign(edge),axis=0),0);j=same.abs().values.argmax(1);v=same.values[np.arange(len(G)),j]
    r['why']=[label(G.columns[i],x) if abs(d)>=.5 and abs(x)>=.3 else '' for i,x,d in zip(j,v,edge)]
    r[k].to_csv(out,index=False)
if __name__=='__main__':main(sys.argv[1],sys.argv[2])
