"""Test B6 of PREREG.md, Addendum 1. Needs data/rows.csv (written by test.py) and data/player_games.csv."""
import os,json
import numpy as np,pandas as pd
from test import D,V,H,DEV,HOLD,cmp,fit
df=pd.read_csv(os.path.join(D,'rows.csv'),dtype={'id':str,'homeId':str,'awayId':str})
u=pd.read_csv(os.path.join(D,'player_games.csv'),dtype={'game_id':str,'pos_team_id':str,'player_id':str});u=u[u.kind=='passer'].copy()
for c in('game_id','pos_team_id','player_id'):u[c]=u[c].str.replace(r'\.0$','',regex=True)
g=pd.read_csv(os.path.join(V,'games.csv'),dtype=str);u['t']=u.game_id.map(dict(zip(g.id,pd.to_datetime(g.start,utc=True))));u=u.dropna(subset=['t']).sort_values('t')
lg=u.groupby('season').epa.sum()/u.groupby('season').plays.sum();u['over']=u.epa-u.plays*u.season.map(lg)
c=u.groupby('player_id')[['plays','over']].cumsum()-u[['plays','over']];u['cp'],u['co']=c.plays,c.over
top=u.sort_values('plays').groupby(['game_id','pos_team_id']).tail(1).set_index(['game_id','pos_team_id'])
b=df[df.post==1].dropna(subset=['h_qb','a_qb']).copy()
def backup(i,t,out):
    return (top.cp[(i,t)],top.co[(i,t)],top.over[(i,t)],top.plays[(i,t)]) if out and (i,t) in top.index else (np.nan,)*4
R={s:np.array([backup(i,t,o) for i,t,o in zip(b.id,b[k],b[s+'_qb'])]) for s,k in(('h','homeId'),('a','awayId'))}
dv=b.season.isin(DEV).values;al=np.r_[R['h'][dv],R['a'][dv]];al=al[~np.isnan(al[:,0])];base=al[:,2].sum()/al[:,3].sum()
for s in 'ha':b[s+'_bval']=np.nan_to_num(((R[s][:,1]+60*base)/(R[s][:,0]+60))*30)
K=['qb','skill','qbval','bval']
for k in K:b['d_'+k]=b['h_'+k]-b['a_'+k]
X=lambda q,k:q[['d_'+x for x in k]].values
d,h=b[dv],b[b.season.isin(HOLD)];o=json.load(open(os.path.join(H,'results.json')));old=o['B1']['bowls']['coef']
c4,t4=fit(X(d,K),(d.margin-d.v2).values);r=lambda q:q.margin-q.v2
e0=r(h)-X(h,K[:3])@np.array([old[k] for k in K[:3]]);e1=r(h)-X(h,K)@c4;q=((h.h_qb+h.a_qb)>0).values
o['B6']=dict(typical_backup=round(float(base),3),development_backups=len(al),coef=dict(zip(K,c4.round(2))),t=dict(zip(K,t4.round(1))),qb_out=cmp(e1[q],e0[q]),bowls=cmp(e1,e0),qb_out_vs_v2=cmp(e1[q],r(h)[q]))
json.dump(o,open(os.path.join(H,'results.json'),'w'),indent=1,default=float);print(json.dumps(o['B6'],default=float,indent=0))
hq=h[q];print('mean effect',(-(hq.d_bval*hq.d_qb)).describe().round(2).to_dict())
