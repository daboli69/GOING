"""Search D: the frozen rule."""
import os
os.environ["OMP_NUM_THREADS"]="1";os.environ["OPENBLAS_NUM_THREADS"]="1"
import numpy as np,pandas as pd,json
import legs_feats as feats
import nb
S=feats.STATS
COMP={'pra':['pts','reb','ast'],'pr':['pts','reb'],'pa':['pts','ast'],'ra':['reb','ast'],'sb':['stl','blk']}
def pover(line,mu,p):
    r=np.exp(p['c0']+p['c1']*np.log(mu)); return nb.sf(line,mu,r)
COM=['home','b2b','rest','gp','early','late','proj_min','team_spread','absspr','fav','dog','total','ttl_dev','regulars_out','o_regulars_out','min_l3','min_l10','min_last','min_cv','min_low','foul_rate','foul5','start_l5','start_last','start_chg','usage_l5','tpa_l5','tpa_rate','tp_luck','fg_luck','missed_last','missed5','newteam','has_prev','is_C','is_G']
PER=['l5','l20','res','prev','opp','oppos','tm','hr10_line','lbase']
def cols(s):
    c=COM+[f'{p}_{s}' for p in PER]+[f'opp_{x}' for x in S[:6] if x!=s]
    b=COMP.get(s,[s]); 
    for x in b:
        x=x if x in('pts','reb','ast','tpm') else 'min'
        c+=[f'out_{x}' if x!='tpm' else 'out_min',f'back_{x}',f'back10_{x}',f'crowd_{x}']
    c+=['out_min','back_min','back10_min','crowd_min','o_out_min','back_pos','back10_pos','back_x','crowd_x']
    return list(dict.fromkeys(c))
def prep(o):
    for s in S:
        o['lbase_'+s]=np.log(o['base_'+s]); o['hr10_line_'+s]=o['hr10_line_'+s].fillna(.5)-o['p_'+s]
    for c in [c for c in o if c.startswith('out_') or c.startswith('back') or c.startswith('o_out')]: o[c]=o[c].astype(float)
    return o
def design(o,cs,st=None):
    X=o[cs].astype(float).values
    if st is None:
        X_=np.where(np.isfinite(X),X,np.nan); m=np.nanmean(X_,0); sd=np.nanstd(X_,0)+1e-9; st=(m,sd)
    m,sd=st; X=np.where(np.isfinite(X),X,m); return np.clip((X-m)/sd,-4,4),st
logit=lambda p:np.log(p/(1-p))
W=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'legs.json')));PR=W['par'];SHR,CAP=.92,.4
AF=['lp','min_cv','min_low','vol','hr20x','proj_min','foul_rate','is_C','is_G','lbase','start_last']
def grp(c,s):
    if c.startswith('crowd'): return 'how many regulars play beside him'
    if c.startswith('back'): return 'regulars coming back'
    if c.startswith(('out_','regulars_out')): return 'regulars out'
    if c.startswith(('o_out','o_reg')): return 'opponent regulars out'
    if c.startswith('opp'): return 'opponent allows more or less'
    if c in('team_spread','absspr','fav','dog'): return 'spread'
    if c in('total','ttl_dev'): return 'game total'
    if c.startswith('start'): return 'starting role changed'
    if c.startswith(('min_','foul','missed','proj_min','role')): return 'minutes pattern'
    if c.startswith('prev') or c=='has_prev': return 'last season rate'
    if c.startswith(('l5','l20','res','usage','tpa','tp_','fg_','hr10','lbase')): return 'own season and recent form'
    if c.startswith('tm_'): return 'team running hot or cold'
    return 'schedule and role'
def adjX(o,s,sd,p):
    p0=o[f'p_easy_{sd}_{s}'].values
    d={'lp':logit(np.clip(p,.02,.98)),'min_cv':o.min_cv,'min_low':o.min_low,'vol':o['vol_'+s],'hr20x':o[f'hr20_{sd}_{s}']-p0,'proj_min':(o.proj_min-28)/5.5,'foul_rate':o.foul_rate-2.9,'is_C':o.is_C,'is_G':o.is_G,'lbase':o['lbase_'+s],'start_last':o.start_last}
    return np.column_stack([np.asarray(d[c],float) for c in AF])
def main(R,P,G):
    """-> {stat: log boost, stat+'_over'/'_under': extra log odds on the safe leg} and the biggest reasons, in the order of R sorted by date, game and player"""
    o=prep(feats.build(R,P,G));assert len(o)==len(R);O={};why={}
    for s in S:
        f=W['boost'][s];X,_=design(o,f['cols'],(np.array(f['m']),np.array(f['sd'])));w=np.array(f['w']);C=X*w[1:];b=np.clip(SHR*(w[0]+C.sum(1)),-CAP,CAP);O[s]=b
        g=np.array([grp(c,s) for c in f['cols']]);u=np.unique(g);Gs=np.column_stack([C[:,g==k].sum(1) for k in u]);why[s]=[[(u[j],float(v[j])) for j in np.argsort(-np.abs(v))[:4]] for v in Gs]
        for sd in('over','under'):
            a=np.zeros(len(o));k=W['adj'].get(f'{sd}_{s}')
            if k:
                l=o[f'easy_{sd}_{s}'].values;ok=np.isfinite(l);p=pover(np.where(ok,l,.5),o['base_'+s].values*np.exp(b),PR[s]);p=np.clip(p if sd=='over' else 1-p,.005,.995)
                Z=adjX(o,s,sd,p);Z=np.clip(np.where(np.isfinite(Z),(Z-np.array(k['m']))/np.array(k['sd']),0),-4,4);v=np.array(k['w']);a=np.where(ok,.9*(v[0]+Z@v[1:]),0)
            O[s+'_'+sd]=a
    return o[['game_id','athlete_id']],O,why
