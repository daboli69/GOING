"""Search A: the frozen rule. Input as bar.rows() makes it."""
import os
os.environ["OMP_NUM_THREADS"]=os.environ["OPENBLAS_NUM_THREADS"]=os.environ["MKL_NUM_THREADS"]="1"
import json
import numpy as np,pandas as pd
import who_feats
from who_feats import B,COMB,STATS
PAR={'pts':(-1.893,1.378),'reb':(1.6501,.6124),'ast':(1.4989,.8954),'tpm':(1.3786,1.6515),'stl':(2.3794,1.0755),'blk':(1.9351,.4411),'pra':(-2.5465,1.5454),'pr':(-2.2034,1.4542),'pa':(-2.0242,1.4262),'ra':(.2541,1.1439),'sb':(2.0353,.7022)}
TEAM={'pts':113.,'reb':44.,'ast':25.,'tpm':12.5,'stl':7.5,'blk':4.8,'min':240.}
K={'pts':200,'reb':80,'ast':50,'tpm':40,'stl':40,'blk':40}; K1={'pts':100,'reb':40,'ast':30,'tpm':20,'stl':20,'blk':15}; K5={'pts':20,'reb':8,'ast':6,'tpm':4,'stl':4,'blk':4}
def themes(r,f,s):
    f=f.copy(); nh=(f['hist']==0).values
    for c in('m','m3','ms','lastmin'): f.loc[nh,c]=r.proj_min.values[nh]
    T={}; t=TEAM[s]; bench=(1-f.strt).values; lb=np.log(r['base_'+s].values); d={}
    f=f.fillna(0)
    # teammates
    fr=f['VF_'+s]/t; frs=f['VSF_'+s]/t; ln=(f['V_'+s]-f['VF_'+s])/t; rt=f['R_'+s]/t; rts=f['RS_'+s]/t
    T['mates_out']={'out_new':fr,'out_new_same':frs,'out_new_bench':fr*bench,'out_long':ln,'out_minutes':f.VF_min/240,'out_first':f['VO_'+s]/t,
       'bar_out':r['out_'+s]/t if 'out_'+s in r else r.out_min/240,'bar_out_bench':(r['out_'+s]/t if 'out_'+s in r else r.out_min/240)*bench}
    if s=='ast': T['mates_out']['pg_out_lead']=f.pg_out_new*(f.rkav_ast<=1)/10
    T['mates_back']={'back':rt,'back_same':rts,'back_bench':rt*bench,'back_minutes':f.R_min/240}
    T['own_return']={'miss1':(f.miss.between(1,2))*1.,'miss3':(f.miss.between(3,5))*1.,'miss6':(f.miss>=6)*1.,'newteam':f.newteam}
    A=np.log((f['oa_'+s]+K[s])/(f['ob_'+s]+K[s])); P=np.log((f['oag_'+s]+K[s])/(f['obg_'+s]+K[s]))
    o={'opp_allow':A,'opp_allow_pos':P,'opp_box':f['od_'+s]}
    ex={'pts':['oo_poss','od_poss','od_fta'],'reb':['oo_poss','od_poss','oo_miss','oo_oreb','od_fta'],'ast':['oo_poss','od_tpm','od_poss'],'tpm':['od_fga3','oo_poss'],'stl':['oo_poss','oo_tov'],'blk':['oo_poss','oo_miss','oo_two']}[s]
    for c in ex: o[c]=f[c]
    T['opp']=o
    T['opp_out']={'opp_out':f.ON_min/240,'opp_out_all':f.O_min/240,'opp_blk_out':f.ON_blk/4.8,'opp_back':f.OR_min/240}
    sp=r.team_spread.fillna(0); tot=(r.total.fillna(f.tot_avg)-f.tot_avg)/10
    sp=sp/10
    T['line']={'spread':sp,'big_spread':np.maximum(sp.abs()-.7,0),'fav_big_star':np.maximum(sp.abs()-.7,0)*f.strt,'spread_bench':sp*bench,'total':tot}
    b2=(f.trest==1)*1.
    T['rest']={'b2b':b2,'b2b_min':b2*(r.proj_min-28)/8,'opp_b2b':(f.orest==1)*1.,'altitude':((r.home==0)&r.opp.isin(['DEN','UTAH']))*1.,'home':r.home-.5}
    T['stage']={'late':np.maximum(f.tgn-60,0)/20,'late_tank_opp':np.maximum(f.tgn-60,0)/20*(f.owinp-.5)*4,'late_own':np.maximum(f.tgn-60,0)/20*(f.winp-.5)*4}
    T['level']={'lbase':lb,'lbase2':lb**2,'pmin':(r.proj_min-28)/8,'big':(f.grp==2)*1.,'guard':(f.grp==0)*1.}
    T['own_form']={'season_res':np.log((f['sr_'+s]+K1[s])/(f['sb_'+s]+K1[s])),'last5':np.log((f['q5_'+s]+K5[s])/(f['q5b_'+s]+K5[s]))}
    T['own_min']={'min_trend':np.log(f.m/r.proj_min),'m3':np.log(f.m3/r.proj_min),'last':np.log(np.maximum(f.lastmin,8)/r.proj_min),'srm':np.log((f.srm+50)/(f.srmb+50)),'ms':np.log(f.ms/r.proj_min)}
    return {k:pd.DataFrame({a:np.asarray(b,float) for a,b in v.items()}) for k,v in T.items()}
def pred(M,X):
    mu,sd,w=M; return np.clip((X-mu)/sd,-5,5)*w[1:]
USE={'pts':['mates_out','mates_back','own_return','opp','line','rest','own_form','own_min','rank'],
 'reb':['mates_out','mates_back','own_return','opp','opp_out','rest','level','own_form','own_min','rank','rates'],
 'ast':['mates_out','mates_back','own_return','opp','opp_out','own_form','own_min','rank'],
 'tpm':['mates_out','mates_back','opp','level','own_form','own_min'],
 'stl':['mates_out','mates_back','opp','level','own_form','own_min','rates'],
 'blk':['mates_out','mates_back','opp','opp_out','line','level','own_form','own_min','rates']}
def design(r,f,s):
    T=themes(r,f,s); fz=f.fillna(0); t=TEAM[s]; k=s if s in('pts','reb','ast') else 'pts'
    top=(fz['rkav_'+k]==1)*1.;sec=(fz['rkav_'+k]==2)*1.;v=fz['VF_'+s]/t;R=fz['R_'+s]/t;pm=(r.proj_min-28)/8; lb=np.log(r['base_'+s])
    T['rank']=pd.DataFrame({'top':top,'second':sec,'top_out':top*v,'second_out':sec*v,'top_back':top*R,'second_back':sec*R,'min_out':v*pm,'min_back':R*pm,'lbase_out':v*lb,'lbase_back':R*lb})
    T['rates']=pd.DataFrame({'rate_'+c:np.log(fz['pr_'+c]+.3) for c in B})
    X=pd.concat([T[c] for c in USE[s]],axis=1); X.attrs['th']=[c for c in USE[s] for _ in T[c].columns]
    return X
def combine(r,o):
    out=dict(o)
    for c,ix in COMB.items():
        n=sum(r['base_'+B[k]].values*np.exp(o[B[k]]) for k in ix); d=sum(r['base_'+B[k]].values for k in ix); out[c]=np.log(n/d)
    return out
SHRINK=.95;CAP=.6
LAB={'mates_out':('regulars out tonight','little extra room: regulars available'),'mates_back':('no regulars coming back','regulars back after missing time'),
 'own_return':('not coming off an absence','just back from own absence or new team'),'opp':('opponent gives up a lot of this','opponent gives up little of this'),
 'opp_out':('opponent regulars out','opponent close to full strength'),'line':('spread and total favor it','spread and total hurt it'),'rest':('rest or schedule helps','tired legs or altitude'),
 'level':('projection runs low for this type of player','projection runs high for this type of player'),'own_form':('beating own projection lately','below own projection lately'),
 'own_min':('minutes likely above projection','minutes likely below projection')}
LAB['rates']=LAB['level']
def cth(X):
    out=[]
    for c,t in zip(X.columns,X.attrs['th']):
        if t=='rank': t='mates_out' if c.endswith('_out') else 'mates_back' if c.endswith('_back') else 'level'
        out.append('level' if t=='rates' else t)
    return np.array(out)
def main(r,p,g):
    """-> {stat: log boost} for the rows of r and {stat: the three biggest reasons a row, best first}"""
    W=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'who.json')));f=who_feats.build(r,p,g).reindex(r.index);O={};G={}
    names=['mates_out','mates_back','own_return','opp','opp_out','line','rest','level','own_form','own_min']
    for s in B:
        X=design(r,f,s);w=W['stats'][s];assert w['cols']==list(X.columns)
        c=pred((np.array(w['mu']),np.array(w['sd']),np.array(w['w'])),X.values);th=cth(X);O[s]=np.clip(SHRINK*(w['w'][0]+c.sum(1)),-CAP,CAP);G[s]=np.column_stack([c[:,th==t].sum(1) for t in names])
    O=combine(r,O);why={}
    for s in STATS:
        ix=COMB.get(s);C=G[s] if ix is None else sum(G[B[k]]*r['base_'+B[k]].values[:,None] for k in ix)/sum(r['base_'+B[k]].values for k in ix)[:,None]
        why[s]=[[(LAB[names[j]][0 if v[j]>0 else 1],float(v[j])) for j in np.argsort(-np.abs(v))[:4]] for v in C]
    return O,why
