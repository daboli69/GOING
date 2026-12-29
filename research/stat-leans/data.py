# Data for the stat searches. python3 data.py PLAYERS.csv GAMES.csv OUTDIR -> OUTDIR/find (to 2023-24) and OUTDIR/full (all)
# base_*: the site's projection (C1-D, research/nba-opportunity) times its home, rest and teammate-out effects; steals and blocks are made the same way.
import sys,json,math,os,numpy as np,pandas as pd
from scipy.stats import nbinom
from scipy.optimize import minimize
from scipy.special import gammaln
HERE=os.path.dirname(os.path.abspath(__file__));R=pd.read_csv(sys.argv[1],dtype=str);G=pd.read_csv(sys.argv[2],dtype={'game_id':str})
H=json.load(open(HERE+'/../nba-opportunity/frozen.json'))
EFF=dict(pts=(.9782,1.0206,.9922,1.0122,1.1364,.9979),reb=(.9874,1.0208,1.0007,1.0099,1.0914,1.0243),ast=(.9873,1.0094,.9976,1.0271,1.0631,1.1665),tpm=(.9856,1.0095,.989,1.0336,1.0763,1.0141))  # const,b2b,rest3,home,missing minutes/48,missing stat/10
d=R.dropna(subset=['athlete_id','game_id']).copy();d['athlete_id']=d.athlete_id.str.replace('.0','',regex=False);n=lambda c:pd.to_numeric(d[c],errors='coerce').fillna(0)
d['min']=n('minutes');d['played']=(d.did_not_play.str.upper()!='TRUE')&(d['min']>0);d['season']=d.season.astype(int)
for a,b in dict(pts='points',reb='rebounds',ast='assists',tpm='three_point_field_goals_made',stl='steals',blk='blocks',oreb='offensive_rebounds',dreb='defensive_rebounds',tpa='three_point_field_goals_attempted',fga='field_goals_attempted',fgm='field_goals_made',fta='free_throws_attempted',ftm='free_throws_made').items():d[a]=n(b)
d['p2a']=d.fga-d.tpa;d['p2m']=d.fgm-d.tpm;d['g']=d.athlete_position_abbreviation.fillna('G').str[0].map({'G':'G','F':'F','C':'C'}).fillna('F')
d=d.sort_values(['game_date','game_id','athlete_id'],kind='stable').drop_duplicates(['game_id','athlete_id']).reset_index(drop=True)
EV=['p2a','tpa','fta','oreb','dreb','ast','p2m','tpm','ftm','stl','blk'];p=d[d.played&(d.season<=2024)];q=p.groupby('g')[EV+['min']].sum();rate=q[EV].div(q['min'],axis=0);l=p[EV].sum();cv=(l.p2m/l.p2a,l.tpm/l.tpa,l.ftm/l.fta)
E=d[EV].to_numpy(float);M=d['min'].to_numpy(float);se=d.season.to_numpy();pl=d.played.to_numpy();gr=[rate.loc[x].to_numpy() for x in d.g];out=np.full((len(d),8),np.nan)
for ix in d.groupby('athlete_id',sort=False).indices.values():
    s=np.zeros(len(EV));sm=mw=mx=0.;last=None;c=0
    for t in ix:
        if se[t]!=last:
            if last is not None:s=s*H['carry'];sm*=H['carry'];mw*=H['carry'];mx*=H['carry']
            last=se[t];c=0
        if mw>0 and c>0:
            m=mx/mw;r=(s+H['k']*gr[t])/(sm+H['k']);p2=(s[6]+H['a2']*cv[0])/(s[0]+H['a2']);p3=(s[7]+H['a3']*cv[1])/(s[1]+H['a3']);pf=(s[8]+H['aft']*cv[2])/(s[2]+H['aft'])
            out[t]=[m*(2*r[0]*p2+3*r[1]*p3+r[2]*pf),m*(r[3]+r[4]),m*r[5],m*r[1]*p3,m*r[9],m*r[10],m,c]
        if pl[t]:s=s*H['decay']+E[t];sm=sm*H['decay']+M[t];mw=mw*H['decay_min']+1;mx=mx*H['decay_min']+M[t];c+=1
ST=['pts','reb','ast','tpm','stl','blk'];d[['c_'+s for s in ST]+['proj_min','gp']]=out;d['team']=d.team_abbreviation;d['opp']=d.opponent_team_abbreviation;d['home']=(d.home_away.str.lower()=='home').astype(int);d['date']=d.game_date
t=d.groupby(['team','game_id']).date.first().reset_index().sort_values(['team','date']);t['rest']=pd.to_datetime(t.date).groupby(t.team).diff().dt.days;d=d.merge(t[['team','game_id','rest']],on=['team','game_id'],how='left')
o=d[~d.played&(d.proj_min>=24)&(d.gp>=5)].groupby(['team','game_id']).agg(regulars_out=('gp','size'),out_min=('proj_min','sum'),out_pts=('c_pts','sum'),out_reb=('c_reb','sum'),out_ast=('c_ast','sum')).reset_index();d=d.merge(o,on=['team','game_id'],how='left')
for c in['regulars_out','out_min','out_pts','out_reb','out_ast']:d[c]=d[c].fillna(0)
for s in ST:
    e=EFF.get(s);d['base_'+s]=d['c_'+s] if not e else d['c_'+s]*e[0]*np.where(d.rest==1,e[1],1)*np.where(d.rest>=3,e[2],1)*np.where(d.home==1,e[3],1)*e[4]**(d.out_min/48)*e[5]**(d['out_'+('pts' if s=='tpm' else s)]/10)
CO=dict(pra=('pts','reb','ast'),pr=('pts','reb'),pa=('pts','ast'),ra=('reb','ast'),sb=('stl','blk'))
for k,v in CO.items():d[k]=sum(d[x] for x in v);d['base_'+k]=sum(d['base_'+x] for x in v)
d=d[d.played&(d.gp>=5)&(d.proj_min>=18)&d.season.between(2020,2027)].copy();g=G.drop_duplicates('game_id').set_index('game_id');d=d[d.game_id.isin(g.index)];sp=d.game_id.map(g.home_spread_close).astype(float);d['team_spread']=np.where(d.home==1,sp,-sp);d['total']=d.game_id.map(g.total_close).astype(float)
AL=ST+list(CO);old=d.season<=2024;par={}
ll=lambda y,m,r:gammaln(y+r)-gammaln(r)-gammaln(y+1)+r*np.log(r/(r+m))+y*np.log(m/(r+m))
for s in AL:   # level and spread on the older seasons only, so every base starts fair
    k=d.loc[old,s].sum()/d.loc[old,'base_'+s].sum();d['base_'+s]=(d['base_'+s]*k).clip(lower=.03);y,m=d.loc[old,s].to_numpy(),d.loc[old,'base_'+s].to_numpy();f=lambda c:-ll(y,m,np.exp(c[0]+c[1]*np.log(m))).mean();c=minimize(f,[1.,.8],method='Nelder-Mead').x;par[s]=dict(level=round(float(k),5),c0=round(float(c[0]),4),c1=round(float(c[1]),4))
    m=d['base_'+s].to_numpy();r=np.exp(c[0]+c[1]*np.log(m));sf=lambda L:nbinom.sf(np.floor(L),r,r/(r+m));K=np.arange(0,90)+.5;P=np.stack([sf(x) for x in K]);i=np.abs(P-.5).argmin(0);lo=np.where((P>=.72).any(0),(P>=.72).sum(0)-1,-1);hi=(P>.28).sum(0);a=np.arange(len(m))
    d['line_'+s]=K[i];d['p_'+s]=P[i,a].round(4);d['easy_over_'+s]=np.where(lo>=0,K[lo],np.nan);d['p_easy_over_'+s]=np.where(lo>=0,P[lo,a],np.nan).round(4);d['easy_under_'+s]=K[hi];d['p_easy_under_'+s]=(1-P[hi,a]).round(4)
json.dump(par,open(sys.argv[3]+'/params.json','w'),indent=1);print(json.dumps(par))
C=['season','date','game_id','athlete_id','athlete_display_name','g','team','opp','home','rest','gp','proj_min','team_spread','total','regulars_out','out_min','out_pts','out_reb','out_ast']+[f'{x}{s}' for s in AL for x in('base_','line_','p_','easy_over_','p_easy_over_','easy_under_','p_easy_under_')]+['min']+AL
for x in C:
    if x.startswith('base_') or x in('proj_min','out_min','out_pts','out_reb','out_ast'):d[x]=d[x].round(4)
gs=pd.to_datetime(G.date).map(lambda t:t.year+(t.month>=9))
for k,z in(('find',lambda s:s<=2024),('full',lambda s:s>0)):d.loc[z(d.season),C].to_csv(f'{sys.argv[3]}/{k}/rows.csv',index=False);R[z(R.season.astype(int))].to_csv(f'{sys.argv[3]}/{k}/players.csv',index=False);G[z(gs)].to_csv(f'{sys.argv[3]}/{k}/games.csv',index=False)
for lab,x in(('older',d[old]),('HELD BACK',d[~old])):
    print(lab,len(x),x.date.nunique());print(pd.DataFrame({s:dict(mean=x[s].mean(),base=x['base_'+s].mean(),over=(x[s]>x['line_'+s]).mean(),said=x['p_'+s].mean(),easy_over=(x[s]>x['easy_over_'+s])[x['easy_over_'+s].notna()].mean(),said_o=x['p_easy_over_'+s].mean(),easy_under=(x[s]<x['easy_under_'+s]).mean(),said_u=x['p_easy_under_'+s].mean(),share=x['easy_over_'+s].notna().mean()) for s in AL}).T.round(3).to_string())
