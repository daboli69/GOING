"""The starting projection every lean is measured against: projected minutes x per-minute rates (C1-D, research/nba-opportunity) with its home, rest and
teammate-out effects, for eleven stats, and its fair lines. The live copy of research/stat-leans/data.py; constants in base.json."""
import os,json
import numpy as np,pandas as pd
import nb
C=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'base.json')));H=C['settings'];PAR=C['curve'];RATE={k:np.array(v) for k,v in C['rates'].items()};P2,P3,PF=C['makes']
SIX=['pts','reb','ast','tpm','stl','blk'];COMBO=dict(pra=('pts','reb','ast'),pr=('pts','reb'),pa=('pts','ast'),ra=('reb','ast'),sb=('stl','blk'));STATS=SIX+list(COMBO)
BOX=dict(pts='points',reb='rebounds',ast='assists',tpm='three_point_field_goals_made',stl='steals',blk='blocks',oreb='offensive_rebounds',dreb='defensive_rebounds',tpa='three_point_field_goals_attempted',fga='field_goals_attempted',fgm='field_goals_made',fta='free_throws_attempted',ftm='free_throws_made')
EV=['p2a','tpa','fta','oreb','dreb','ast','p2m','tpm','ftm','stl','blk'];K=np.arange(0,90)+.5
size=lambda s,m:np.exp(PAR[s]['c0']+PAR[s]['c1']*np.log(m))

def rows(box,games):
    """box: player box scores of last season and this one (strings), tonight's expected players included with 1 minute; games: spreads and totals."""
    d=box.dropna(subset=['athlete_id','game_id']).copy();num=lambda c:pd.to_numeric(d[c],errors='coerce').fillna(0)
    d['min']=num('minutes');d['played']=(d.did_not_play.astype(str).str.upper()!='TRUE')&(d['min']>0);d['season']=d.season.astype(int)
    for a,b in BOX.items():d[a]=num(b)
    d['p2a']=d.fga-d.tpa;d['p2m']=d.fgm-d.tpm;d['g']=d.athlete_position_abbreviation.fillna('G').str[0].map({'G':'G','F':'F','C':'C'}).fillna('F')
    d=d.sort_values(['game_date','game_id','athlete_id'],kind='stable').drop_duplicates(['game_id','athlete_id']).reset_index(drop=True)
    E=d[EV].to_numpy(float);M=d['min'].to_numpy(float);se=d.season.to_numpy();pl=d.played.to_numpy();gr=[RATE[x] for x in d.g];out=np.full((len(d),8),np.nan)
    for ix in d.groupby('athlete_id',sort=False).indices.values():
        s=np.zeros(len(EV));sm=mw=mx=0.;last=None;c=0
        for t in ix:
            if se[t]!=last:
                if last is not None:s=s*H['carry'];sm*=H['carry'];mw*=H['carry'];mx*=H['carry']
                last=se[t];c=0
            if mw>0 and c>0:
                m=mx/mw;r=(s+H['k']*gr[t])/(sm+H['k']);p2=(s[6]+H['a2']*P2)/(s[0]+H['a2']);p3=(s[7]+H['a3']*P3)/(s[1]+H['a3']);pf=(s[8]+H['aft']*PF)/(s[2]+H['aft'])
                out[t]=[m*(2*r[0]*p2+3*r[1]*p3+r[2]*pf),m*(r[3]+r[4]),m*r[5],m*r[1]*p3,m*r[9],m*r[10],m,c]
            if pl[t]:s=s*H['decay']+E[t];sm=sm*H['decay']+M[t];mw=mw*H['decay_min']+1;mx=mx*H['decay_min']+M[t];c+=1
    d[['c_'+s for s in SIX]+['proj_min','gp']]=out;d['team']=d.team_abbreviation;d['opp']=d.opponent_team_abbreviation;d['home']=(d.home_away.str.lower()=='home').astype(int);d['date']=d.game_date
    t=d.groupby(['team','game_id']).date.first().reset_index().sort_values(['team','date']);t['rest']=pd.to_datetime(t.date).groupby(t.team).diff().dt.days;d=d.merge(t[['team','game_id','rest']],on=['team','game_id'],how='left')
    o=d[~d.played&(d.proj_min>=24)&(d.gp>=5)].groupby(['team','game_id']).agg(regulars_out=('gp','size'),out_min=('proj_min','sum'),out_pts=('c_pts','sum'),out_reb=('c_reb','sum'),out_ast=('c_ast','sum')).reset_index();d=d.merge(o,on=['team','game_id'],how='left')
    for c in ['regulars_out','out_min','out_pts','out_reb','out_ast']:d[c]=d[c].fillna(0)
    for s in SIX:
        e=C['effects'].get(s);d['base_'+s]=d['c_'+s] if not e else d['c_'+s]*e[0]*np.where(d.rest==1,e[1],1)*np.where(d.rest>=3,e[2],1)*np.where(d.home==1,e[3],1)*e[4]**(d.out_min/48)*e[5]**(d['out_'+('pts' if s=='tpm' else s)]/10)
    for k,v in COMBO.items():d[k]=sum(d[x] for x in v);d['base_'+k]=sum(d['base_'+x] for x in v)
    g=games.drop_duplicates('game_id').set_index('game_id');d=d[d.played&(d.gp>=5)&(d.proj_min>=18)&d.game_id.isin(g.index)].copy()
    sp=d.game_id.map(g.home_spread_close).astype(float);d['team_spread']=np.where(d.home==1,sp,-sp);d['total']=d.game_id.map(g.total_close).astype(float);n=np.arange(len(d))
    for s in STATS:
        m=(d['base_'+s]*PAR[s]['level']).clip(lower=.03).to_numpy();d['base_'+s]=m.round(4);r=size(s,m);P=np.empty((len(K),len(m)));q=m/(r+m);p=np.exp(-r*np.log1p(m/r));c=p.copy();P[0]=1-c
        for y in range(len(K)-1):p=p*(y+r)/(y+1)*q;c=c+p;P[y+1]=1-c
        i=np.abs(P-.5).argmin(0);lo=(P>=.72).sum(0)-1;hi=(P>.28).sum(0);ok=lo>=0;j=np.where(ok,lo,0)
        d['line_'+s]=K[i];d['p_'+s]=P[i,n].round(4);d['easy_over_'+s]=np.where(ok,K[j],np.nan);d['p_easy_over_'+s]=np.where(ok,P[j,n],np.nan).round(4);d['easy_under_'+s]=K[hi];d['p_easy_under_'+s]=(1-P[hi,n]).round(4)
    for x in ['proj_min','out_min','out_pts','out_reb','out_ast']:d[x]=d[x].round(4)
    keep=['season','date','game_id','athlete_id','athlete_display_name','g','team','opp','home','rest','gp','proj_min','team_spread','total','regulars_out','out_min','out_pts','out_reb','out_ast']+[f'{x}{s}' for s in STATS for x in('base_','line_','p_','easy_over_','p_easy_over_','easy_under_','p_easy_under_')]+['min']+STATS
    return d[keep].reset_index(drop=True)
