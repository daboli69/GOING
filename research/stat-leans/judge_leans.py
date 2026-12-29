# Single leans, shown leans and the game lean on held-back games. python3 judge_leans.py DATA_DIR ALL.csv AGENTS_DIR FROM TO GAMES_EDGE(3 csv)
import sys,json,subprocess,numpy as np,pandas as pd
from scipy.stats import norm
D,F,AG,Y0,Y1=sys.argv[1:4]+[int(x) for x in sys.argv[4:6]];ST=['pts','reb','ast','tpm','stl','blk','pra','pr','pa','ra']
code={'a':"import feats,sys;r,p,g=feats.load(sys.argv[1]);f=feats.build(r,p,g);o=r[['game_id','athlete_id']].copy();o['a1']=(f.pg_out_new>=5)&(f.rkav_ast==1);o['a2']=(f.star_out_new>=15)&(f.rkav_pts<=2);o['a3']=f.od_fga3>=.0428;o['a4']=r.team_spread>=8",
'b':"from core import *;import sys;r,g,p=load(sys.argv[1]);r,F=build(r,g,p);X=feat(r,F,pd.read_csv('posrates.csv',index_col=0));o=r[['game_id','athlete_id']].copy();o['b1']=np.asarray(X.rolemin<-.10);o['b2']=np.asarray(X.xpts_h7>.05);o['b3']=np.asarray(X.stl_h100>.10)",
'd':"import feats,sys;f=feats.build(*feats.load(sys.argv[1]));o=f[['game_id','athlete_id']].copy();o['d1']=f.back_min>=30"}
ps=[subprocess.Popen([sys.executable,'-B','-c',c+f";o.to_csv(sys.argv[2],index=False)",D,f'{AG}/out/lean-{k}.csv'],cwd=f'{AG}/{k}') for k,c in code.items()]
assert not any(p.wait() for p in ps)
R=pd.read_csv(D+'/rows.csv');n=len(R)
for k in code:R=R.merge(pd.read_csv(f'{AG}/out/lean-{k}.csv'),on=['game_id','athlete_id'],how='left')
assert len(R)==n;B=pd.read_csv(F,usecols=['stat','game_id','athlete_id','boost']).pivot(index=['game_id','athlete_id'],columns='stat',values='boost').add_prefix('x_').reset_index();R=R.merge(B,on=['game_id','athlete_id'],how='left');R=R[R.season.between(Y0,Y1)].copy()
def td(v,d):s=pd.Series(np.asarray(v,float)).groupby(np.asarray(d)).sum();return s.sum()/np.sqrt((s**2).sum())
def holm(ps):
    o=np.argsort(ps);out=np.zeros(len(ps));m=0
    for k,i in enumerate(o):m=max(m,(len(ps)-k)*ps[i]);out[i]=min(1,m)
    return out
L=[('Passer Inherits','ast','a1',1),('Next Scorers','pts','a2',1),('Regulars Back','pra','d1',-1),('Usual Minutes Lower','pra','b1',-1),('Getting More Shots','pts','b2',1),('Long-Run Steals','stl','b3',1),('Threes Allowed','tpm','a3',1),('Big Underdog Blocks','blk','a4',-1)];T=[]
for nm,s,c,g in L:
    lv=R['base_'+s]*R.season.map(R.groupby('season')[s].sum()/R.groupby('season')['base_'+s].sum());k=R[c].fillna(False).astype(bool);t=g*td((R[s]-lv)[k],R.date[k]);side=lambda k:((R[s]>R['line_'+s])==(g>0))[k].mean()
    T.append(dict(lean=nm,stat=s,way='over' if g>0 else 'under',n=int(k.sum()),ratio=R.loc[k,s].sum()/lv[k].sum(),by_season=' '.join('%.2f'%(R.loc[k&(R.season==y),s].sum()/lv[k&(R.season==y)].sum()) for y in sorted(R.season.unique())),t=t,hits=side(k),everyone=side(R[s]==R[s]),bar=(R['p_'+s] if g>0 else 1-R['p_'+s])[k].mean(),p=1-norm.cdf(t)))
T=pd.DataFrame(T);T['holm']=holm(T.p.to_numpy());print('SINGLE LEANS (half-point line)\n',T.round(3).to_string())
C=dict(pts=(.12,.21,0),reb=(.10,.16,0),ast=(.14,.23,1.5),tpm=(.12,.19,1.),stl=(.14,.21,.7),blk=(.17,9,.5),pra=(.11,.19,0),pr=(.11,.19,0),pa=(.12,.21,0),ra=(.10,.17,0));Q=[]
for s,(a,b,m) in C.items():
    x=R['x_'+s];ok=R['base_'+s]>=m;ov=R[s]>R['line_'+s]
    for nm,k in (('strong up',x>=b),('up',(x>=a)&(x<b)),('none',x.abs()<a),('down',(x<=-a)&(x>-b)),('strong down',x<=-b)):
        k=k&ok
        if k.sum()>20:Q.append(dict(stat=s,lean=nm,n=int(k.sum()),share=k.sum()/ok.sum(),average=R.loc[k,s].sum()/R.loc[k,'base_'+s].sum(),said=(R.loc[k,'base_'+s]*np.exp(x[k])).sum()/R.loc[k,'base_'+s].sum(),over=ov[k].mean(),by_season=' '.join('%.2f'%ov[k&(R.season==y)].mean() for y in sorted(R.season.unique())),bar=R.loc[k,'p_'+s].mean(),easy_over=(R.loc[k,s]>R.loc[k,'easy_over_'+s])[R.loc[k,'easy_over_'+s].notna()].mean(),easy_under=(R.loc[k,s]<R.loc[k,'easy_under_'+s]).mean()))
print('\nSHOWN LEANS\n',pd.DataFrame(Q).round(3).to_string())
g=pd.read_csv(D+'/games.csv').drop_duplicates('game_id').set_index('game_id');e=0
for f in sys.argv[6:9]:x=pd.read_csv(f).set_index('game_id').edge.reindex(g.index).fillna(0);e=e+x/x[(g.season<2025)&(x!=0)].std()/3
R['edge']=R.game_id.map(e);R['dev']=R.game_id.map(g.home_score+g.away_score-g.total_close);U=[]
for s in ST:
    m=R['base_'+s]*np.exp(R['x_'+s]);m*=R[s].sum()/m.sum();q=lambda k:R.loc[k,s].sum()/m[k].sum();U.append(dict(stat=s,went_over=q(R.dev>0),went_under=q(R.dev<0),leaned_over=q(R.edge>=.954),leaned_under=q(R.edge<=-.954),t=td((R[s]-m)/m.mean()*R.edge,R.date)))
U=pd.DataFrame(U).set_index('stat');U['holm']=np.nan;five=['pts','ast','tpm','reb','pra'];U.loc[five,'holm']=holm(1-norm.cdf(np.where(np.array(five)=='reb',-1,1)*U.loc[five,'t']));print('\nGAME TO PLAYER',int((R.edge>=.954).sum()),int((R.edge<=-.954).sum()),'\n',U.round(3).to_string())
