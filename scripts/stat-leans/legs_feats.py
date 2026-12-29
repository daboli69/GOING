"""Search D, backwards from legs that missed: steadiness, role, who plays beside him, opponent. Frozen Dec 29, 2026 (research/stat-leans)."""
import os
os.environ["OMP_NUM_THREADS"]="1";os.environ["OPENBLAS_NUM_THREADS"]="1"
"""Features known before tip. Everything about earlier games uses date < D only."""
import warnings; warnings.filterwarnings('ignore')
import numpy as np, pandas as pd, json, os
STATS=['pts','reb','ast','tpm','stl','blk','pra','pr','pa','ra','sb']
BOX={'pts':'points','reb':'rebounds','ast':'assists','tpm':'three_point_field_goals_made','stl':'steals','blk':'blocks'}
LAGS=20
def tobool(s): return s.astype(str).str.upper().eq('TRUE')
def add_combo(d):
    d['pra']=d.pts+d.reb+d.ast; d['pr']=d.pts+d.reb; d['pa']=d.pts+d.ast; d['ra']=d.reb+d.ast; d['sb']=d.stl+d.blk
    return d
def prior_sum(df,keys,cols):
    """sum over rows of same keys with strictly earlier date; df sorted by date; one value per (keys,date)"""
    a=df.groupby(keys+['date'],sort=True)[cols].sum().reset_index()
    c=a.groupby(keys)[cols].cumsum()-a[cols]
    a[cols]=c
    return a
def build(R,P,G):
    POS=P.sort_values(['game_date','game_id'],kind='stable').drop_duplicates('athlete_id').set_index('athlete_id').athlete_position_abbreviation.astype(str)
    P=P[~tobool(P.did_not_play)].copy()
    for c in ['minutes','points','rebounds','assists','steals','blocks','fouls','three_point_field_goals_made','three_point_field_goals_attempted','field_goals_made','field_goals_attempted','free_throws_attempted','free_throws_made','offensive_rebounds','turnovers']:
        P[c]=pd.to_numeric(P[c],errors='coerce')
    P=P[P.minutes>0]
    H=pd.DataFrame({'season':P.season,'date':P.game_date,'game_id':P.game_id,'athlete_id':P.athlete_id,'team':P.team_abbreviation,
      'pos':P.athlete_position_abbreviation,'min':P.minutes,'pf':P.fouls,'fga':P.field_goals_attempted,'fgm':P.field_goals_made,'tpa':P.three_point_field_goals_attempted,'fta':P.free_throws_attempted,
      'start':tobool(P.starter).astype(float),**{k:P[v] for k,v in BOX.items()}}).fillna({'pf':0,'fga':0,'fgm':0,'tpa':0,'fta':0})
    H=add_combo(H.dropna(subset=['pts','reb','ast','tpm','stl','blk']))
    H=H.drop_duplicates(['athlete_id','date']).drop(columns='pos')
    R1=R.drop_duplicates(['athlete_id','date']); key=R1[['season','date','game_id','athlete_id','team']].copy()
    # frame = history rows + tonight rows (history value of tonight never read: everything is lagged)
    F=key.merge(H.drop(columns=['season','team','game_id']),on=['athlete_id','date'],how='left')
    extra=H.merge(key[['athlete_id','date']].assign(_r=1),on=['athlete_id','date'],how='left')
    extra=extra[extra._r.isna()].drop(columns='_r')
    F['isrow']=1; extra['isrow']=0
    A=pd.concat([F,extra],ignore_index=True)
    b=R1[['athlete_id','date']+['base_'+s for s in STATS]+['proj_min']]
    A=A.merge(b,on=['athlete_id','date'],how='left').sort_values(['athlete_id','date'],kind='stable').reset_index(drop=True)
    aid=A.athlete_id.values; sea=A.season.values
    n=len(A); idx=np.arange(n)
    def lag(v,k):
        o=np.full(n,np.nan); o[k:]=v[:-k]; ok=np.zeros(n,bool); ok[k:]=(aid[k:]==aid[:-k])&(sea[k:]==sea[:-k]); o[~ok]=np.nan; return o
    def L(c): 
        v=A[c].values.astype(float); return np.column_stack([lag(v,k) for k in range(1,LAGS+1)])
    X={}
    m=L('min'); has=~np.isnan(m)
    def mean(a,k): 
        a=a[:,:k]; c=(~np.isnan(a)).sum(1); return np.where(c>0,np.nansum(a,1)/np.maximum(c,1),np.nan)
    with np.errstate(all='ignore'):
        pm=A.proj_min.values
        X['min_l3']=np.log(mean(m,3)/pm); X['min_l10']=np.log(mean(m,10)/pm); X['min_last']=np.log(np.clip(m[:,0],5,None)/pm)
        X['min_cv']=np.nanstd(m[:,:10],axis=1)/pm
        X['min_low']=mean(np.where(has,(m<0.7*pm[:,None]).astype(float),np.nan),20)
        pf=L('pf'); X['foul_rate']=np.nansum(pf,1)/np.nansum(m,1)*36
        X['foul5']=mean(np.where(has,(pf>=5).astype(float),np.nan),20)
        st=L('start'); X['start_l5']=mean(st,5); X['start_last']=st[:,0]
        X['start_chg']=st[:,0]-mean(st,10)
        fga=L('fga');tpa=L('tpa');fta=L('fta');fgm=L('fgm');pts=L('pts');tpm=L('tpm')
        us=fga+.44*fta
        X['usage_l5']=np.log((np.nansum(us[:,:5],1)+3)/(np.nansum(m[:,:5],1))/((np.nansum(us,1)+12)/np.nansum(m,1)))
        X['tpa_l5']=np.log((np.nansum(tpa[:,:5],1)+2)/(np.nansum(m[:,:5],1)+20)/((np.nansum(tpa,1)+8)/(np.nansum(m,1)+80)))
        X['tpa_rate']=np.nansum(tpa,1)/np.nansum(m,1)*36
        X['tp_luck']=np.nansum(tpm[:,:10],1)/(np.nansum(tpa[:,:10],1)+20)-.36*np.nansum(tpa[:,:10],1)/(np.nansum(tpa[:,:10],1)+20)
        X['fg_luck']=(np.nansum(fgm[:,:5],1)+10*np.nansum(fgm,1)/np.nansum(fga,1))/(np.nansum(fga[:,:5],1)+10)-np.nansum(fgm,1)/np.nansum(fga,1)
        lines={}
        RI=R1[['athlete_id','date']+[f'{a}_{s}' for s in STATS for a in('line','easy_over','easy_under')]]
        AI=A[['athlete_id','date']].merge(RI,on=['athlete_id','date'],how='left')
        for s in STATS:
            v=L(s); base=A['base_'+s].values; lb=L('base_'+s)
            k=8
            X['l5_'+s]=np.log((np.nansum(v[:,:5],1)+k*base*.5)/(has[:,:5].sum(1)*base+k*base*.5))
            X['l20_'+s]=np.log((np.nansum(v,1)+k*base)/(has.sum(1)*base+k*base))
            # what the bar has been missing on him lately
            q=np.where(np.isnan(lb),np.nan,v-lb); hb=~np.isnan(lb)
            X['res_'+s]=np.log((np.nansum(np.where(hb,v,0),1)+10*base)/(np.nansum(lb,1)+10*base))
            z2=np.where(hb,(v-lb)**2/(lb+.15*lb**2*0+0.10*lb**2),np.nan)
            X['vol_'+s]=np.log((np.nansum(z2,1)+10)/(hb.sum(1)+10))
            for side in('over','under'):
                ln=AI[f'easy_{side}_{s}'].values[:,None]
                h=(v>ln) if side=='over' else (v<ln)
                h=np.where(has&~np.isnan(ln),h.astype(float),np.nan)
                X[f'hr10_{side}_{s}']=mean(h,10); X[f'hr20_{side}_{s}']=mean(h,20)
            h=np.where(has,(v>AI['line_'+s].values[:,None]).astype(float),np.nan)
            X[f'hr10_line_{s}']=mean(h,10)
    D=pd.DataFrame(X); D['athlete_id']=aid; D['date']=A.date.values
    # previous games with this team this season; season/prev-season per-minute rates
    A['one']=1.
    D=D[A.isrow.values==1]
    cols=['min']+STATS
    PS=H.groupby(['athlete_id','season'])[cols].sum().reset_index(); PS['season']+=1
    T=H.groupby(['athlete_id','team','season','date']).size().reset_index(name='n'); T['tg']=T.groupby(['athlete_id','team','season']).cumcount()
    out=R.merge(D,on=['athlete_id','date'],how='left')
    ps=R[['athlete_id','season']].merge(PS,on=['athlete_id','season'],how='left')
    for s in STATS:
        r=(ps[s]+300*R['base_'+s]/R.proj_min)/(ps['min']+300)/(R['base_'+s]/R.proj_min)
        out['prev_'+s]=np.log(np.where(np.isfinite(r)&(r>0),r,1))
    out['has_prev']=(ps['min']>500).astype(float).values
    # position (static)
    pp=out.athlete_id.map(POS).fillna('F'); out['pos']=np.where(pp.str.contains('C'),'C',np.where(pp.str.contains('G'),'G','F'))
    out['is_C']=(out.pos=='C')*1.; out['is_G']=(out.pos=='G')*1.
    # opponent allowed vs bar, and team's own residual, earlier dates only
    for s in STATS: out['_a'+s]=out[s].fillna(0); out['_b'+s]=out['base_'+s]
    cc=['_a'+s for s in STATS]+['_b'+s for s in STATS]
    for nm,keys,k in [('opp',['season','opp'],12),('oppos',['season','opp','pos'],20),('tm',['season','team'],12)]:
        a=prior_sum(out,keys,cc); a=out[keys+['date']].merge(a,on=keys+['date'],how='left')
        # exclude his own past from the team residual? kept simple: included
        for s in STATS:
            kk=k*out['base_'+s].mean()*3 if False else k*{'pts':13.5,'reb':5,'ast':3.1,'tpm':1.5,'stl':.86,'blk':.53,'pra':21.6,'pr':18.5,'pa':16.6,'ra':8.1,'sb':1.4}[s]*3
            out[nm+'_'+s]=np.log((a['_a'+s].values+kk)/(a['_b'+s].values+kk))
    out=out.drop(columns=cc)
    # opponent's regulars out
    tt=R.groupby(['game_id','team'])[['regulars_out','out_min','out_pts','out_reb','out_ast']].max().reset_index()
    tt.columns=['game_id','opp']+['o_'+c for c in tt.columns[2:]]
    out=out.merge(tt,on=['game_id','opp'],how='left')
    for c in tt.columns[2:]: out[c]=out[c].fillna(0)
    # team schedule from games (dates known in advance); games he missed among team's last 5; regulars coming back
    g=pd.concat([G[['season','date','game_id','home']].rename(columns={'home':'team'}),G[['season','date','game_id','away']].rename(columns={'away':'team'})])
    g=g.sort_values(['team','date']); g['tn']=g.groupby(['team','season']).cumcount(); 
    gp=dict(zip(zip(g.game_id,g.team),g.tn))
    H['tn']=[gp.get(k,np.nan) for k in zip(H.game_id,H.team)]
    out['tn']=[gp.get(k,np.nan) for k in zip(out.game_id,out.team)]
    pl=set(zip(H.athlete_id,H.team,H.season,H.tn))
    same=set(zip(g.team,g.season,g.tn,g.date)); dt=out.date.values; arr=np.zeros((len(out),10)); a,t,se,tn=out.athlete_id.values,out.team.values,out.season.values,out.tn.values
    for i in range(len(out)):
        for k in range(10): arr[i,k]=(a[i],t[i],se[i],tn[i]-k-1) not in pl and tn[i]-k-1>=0 and (t[i],se[i],tn[i]-k-1,dt[i]) not in same
    out['missed_last']=arr[:,0]; out['missed5']=arr[:,:5].sum(1); out['missed10']=arr.sum(1)
    tg=T.merge(R[['athlete_id','team','season','date']],on=['athlete_id','team','season','date'],how='right')
    out['newteam']=0.
    c=H.groupby(['athlete_id','team','season']).size()
    # count of earlier games for this team: from history strictly before date
    X2=pd.concat([H[['athlete_id','team','season','date']].assign(w=1),R[['athlete_id','team','season','date']].assign(w=0)]).groupby(['athlete_id','team','season','date']).w.sum().reset_index()
    X2['tg']=X2.groupby(['athlete_id','team','season']).w.cumsum()-X2.w
    out=out.merge(X2.drop(columns='w'),on=['athlete_id','team','season','date'],how='left')
    out['newteam']=((out.tg<8)&(out.gp>=out.tg+5)).astype(float)
    reg=out.proj_min>=24
    for s,b in [('min','proj_min'),('pts','base_pts'),('reb','base_reb'),('ast','base_ast'),('tpm','base_tpm')]:
        for nm,am in (('back_',arr[:,:5].mean(1)),('back10_',arr.mean(1)),('crowd_',1.)):
            w=np.where(reg,am*out[b],0)
            out['_w']=w; out[nm+s]=out.groupby(['game_id','team'])._w.transform('sum')-w
            if s=='min' and nm!='crowd_': out[nm+'pos']=out.groupby(['game_id','team','pos'])._w.transform('sum')-w
    out=out.drop(columns='_w')
    out['role']=(out.proj_min-28)/6; out['back_x']=out.back_min*out.role; out['crowd_x']=(out.crowd_min-100)*out.role
    out['_w']=np.where(reg,out.proj_min,0); tr=out.groupby(['game_id','team'])._w.sum().reset_index(); tr.columns=['game_id','opp','o_crowd']
    out=out.drop(columns='_w').merge(tr,on=['game_id','opp'],how='left'); out['o_crowd']=out.o_crowd.fillna(100)
    out['b2b']=(out.rest<=1)*1.; out['longrest']=(out.rest>=4)*1.
    out['absspr']=out.team_spread.abs(); out['fav']=np.clip(-out.team_spread-6,0,None); out['dog']=np.clip(out.team_spread-6,0,None)
    out['ttl']=out.total/2-out.team_spread/2
    d=pd.to_datetime(out.date); out['late']=np.clip(out.tn-60,0,None).fillna(0); out['early']=np.clip(20-out.gp,0,None)
    out['wkend']=(d.dt.dayofweek>=5)*1.
    # team total vs its own usual closing total (earlier + tonight's line, both known pre-tip)
    q=pd.concat([G.assign(team=G.home,t=G.total_close/2-G.home_spread_close/2),G.assign(team=G.away,t=G.total_close/2+G.home_spread_close/2)])[['season','date','team','t']].sort_values('date')
    q['c']=q.groupby(['season','team']).t.cumsum()-q.t; q['k']=q.groupby(['season','team']).cumcount(); q['usual']=(q.c+3*112)/(q.k+3)
    out=out.merge(q[['date','team','usual']].drop_duplicates(['date','team']),on=['date','team'],how='left'); out['ttl_dev']=((out.ttl-out.usual)/10).fillna(0)
    return out
