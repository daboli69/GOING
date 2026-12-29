import numpy as np, pandas as pd
import warnings; warnings.filterwarnings("ignore",category=pd.errors.PerformanceWarning)
def load(d):
    c=pd.read_csv(f'{d}/candidates.csv',dtype={'date':str}); g=pd.read_csv(f'{d}/games.csv',dtype={'date':str})
    p=pd.read_csv(f'{d}/players.csv',low_memory=False,dtype={'game_date':str,'did_not_play':str,'starter':str})
    return c,g,p
def build(d):
    c,g,p=load(d)
    ren={'game_date':'date','team_abbreviation':'team','opponent_team_abbreviation':'opp','minutes':'min','points':'pts','rebounds':'reb','assists':'ast',
     'field_goals_attempted':'fga','field_goals_made':'fgm','three_point_field_goals_made':'tpm','three_point_field_goals_attempted':'tpa','free_throws_attempted':'fta','turnovers':'tov','athlete_position_abbreviation':'pos'}
    p=p.rename(columns=ren)
    # pregame-known fact kept from today's rows: who dressed and played (only used for regulars); never minutes/stats
    p['played']=(p.did_not_play.str.upper()=='FALSE')
    num=['min','pts','reb','ast','fga','fgm','tpm','tpa','fta','tov']
    for k in num: p[k]=pd.to_numeric(p[k],errors='coerce').fillna(0.)
    p=p[p.game_id.isin(g.game_id)].drop_duplicates(['athlete_id','date','played'])
    a=p[p.played].drop_duplicates(['athlete_id','date']).sort_values(['athlete_id','date']).reset_index(drop=True)
    gg=g[['game_id','overtimes','home_score','away_score','home_spread_close','total_close']]
    a=a.merge(gg,on='game_id',how='left')
    a['pra']=a.pts+a.reb+a.ast; a['us']=a.fga+.44*a.fta+a.tov; a['ot']=(a.overtimes>0)*1.
    a['marg']=(a.home_score-a.away_score).abs(); a['shluck']=a.pts-(1.08*a.fga+.0*a.fta)-.78*a.fta
    a['tl']=a.tpm-.36*a.tpa; a['ppm']=a.pra/a['min'].clip(lower=8); a['pra36']=a.pra/a['min'].clip(lower=1)*36
    a['dt']=pd.to_datetime(a.date)
    G=a.groupby(['athlete_id','season'],sort=False)
    n=G.cumcount(); a['n']=n
    def smean(x): cs=x.groupby([a.athlete_id,a.season],sort=False).cumsum()-x; return cs/n.replace(0,np.nan)
    def roll(x,w,f='mean',mp=1):
        s=x.groupby([a.athlete_id,a.season],sort=False).shift(1)
        r=s.groupby([a.athlete_id,a.season],sort=False).rolling(w,min_periods=mp); r=getattr(r,f)()
        return r.reset_index(level=[0,1],drop=True).reindex(a.index)
    F=pd.DataFrame({'athlete_id':a.athlete_id,'date':a.date,'game_id':a.game_id})
    for k in ['pra','min','us','pts','reb','ast','tpa','tl','shluck']: F['s_'+k]=smean(a[k]); F['l5_'+k]=roll(a[k],5)
    for k in ['pra','min','us']: F['l10_'+k]=roll(a[k],10); F['l3_'+k]=roll(a[k],3)
    F['sd']=np.sqrt((smean(a.pra**2)-F.s_pra**2).clip(lower=0)); F['sdmin']=np.sqrt((smean(a['min']**2)-F.s_min**2).clip(lower=0))
    F['max5']=roll(a.pra,5,'max'); F['max10']=roll(a.pra,10,'max'); F['maxmin']=roll(a['min'],100,'max'); F['maxus']=roll(a.us,100,'max')
    F['last']=roll(a.pra,1); F['lastmin']=roll(a['min'],1); F['lastmarg']=roll(a.marg,1); F['lastot']=roll(a.ot,1); F['marg5']=roll(a.marg,5)
    F['rest']=(a.dt-G.dt.shift(1)).dt.days.clip(upper=15); F['g7']=(a.dt-G.dt.shift(4)).dt.days.clip(upper=20)
    # season high facts, second best, best without overtime, games since high, near misses, skew
    N=len(a); arr={k:a[k].values for k in ['pra','ot','min','us','ppm']}; key=(a.athlete_id*10000+a.season).values
    out={k:np.full(N,np.nan) for k in ['h1','h2','h3','hot','hreg','since','near','hmin','hppm','best36','q90','skew','nhigh10']}
    st=np.flatnonzero(np.r_[True,key[1:]!=key[:-1]]); en=np.r_[st[1:],N]
    for s,e in zip(st,en):
        x=arr['pra'][s:e]; o=arr['ot'][s:e]; m=arr['min'][s:e]; r=arr['ppm'][s:e]
        ish=np.r_[1,(x[1:]>np.maximum.accumulate(x)[:-1])*1] if e-s>1 else np.array([1])
        for i in range(8,e-s):
            y=x[:i]; j=i-1-np.argmax(y[::-1]); so=np.sort(y); t=s+i
            out['h1'][t]=so[-1]; out['h2'][t]=so[-2]; out['h3'][t]=so[-3]; out['hot'][t]=o[j]; z=y[o[:i]==0]
            out['hreg'][t]=z.max() if len(z) else np.nan; out['since'][t]=i-1-j; out['near'][t]=np.mean(y>=so[-1]-6)
            out['hmin'][t]=m[j]; out['hppm'][t]=r[j]; mm=m[:i]>=15
            out['q90'][t]=so[int(.9*(i-1))]; sdv=y.std(); out['skew'][t]=((y-y.mean())**3).mean()/(sdv**3+1); out['nhigh10'][t]=ish[max(1,i-10):i].sum()
    for k in out: F[k]=out[k]
    # career
    ca=a.groupby('athlete_id',sort=False); F['cgp']=ca.cumcount(); F['chigh']=ca.pra.transform(lambda x:x.shift(1).cummax())
    pv=a.groupby(['athlete_id','season']).agg(pm=('pra','mean')).reset_index(); pv['season']+=1
    F=pd.concat([F,a[['season','opp','team','pos']]],axis=1).merge(pv,on=['athlete_id','season'],how='left')
    # vs this opponent earlier (all seasons): mean PRA over his own season average then
    a['dev']=(a.pra-F.s_pra).fillna(0); q=a.groupby(['athlete_id','opp'],sort=False)
    nn=q.cumcount(); F['vsopp']=(q.dev.cumsum()-a.dev)/(nn+4)
    a['tprev']=ca.team.shift(1); first={}
    # former team: has he played for tonight's opponent before
    seen={}; ft=np.zeros(N)
    for i,(pid,t,o) in enumerate(zip(a.athlete_id.values,a.team.values,a.opp.values)):
        z=seen.setdefault(pid,set()); ft[i]=o in z; z.add(t)
    F['former']=ft
    # team / opponent season-to-date
    T=a.groupby(['game_id','date','season','team','opp'],sort=False)[['pra','us','pts','reb','ast','fga','tpa']].sum().reset_index()
    T=T.merge(gg[['game_id','overtimes']],on='game_id'); of=240/(240+25*T.overtimes.fillna(0))
    for k in ['pra','us','pts','reb','ast','fga','tpa']: T[k]*=of
    T=T.sort_values('date').reset_index(drop=True)
    def asof(by,pre):
        n=T.groupby([by,'season']).cumcount(); o=T[['game_id',by]].copy()
        for k in ['pra','us','pts']:
            cs=T.groupby([by,'season'])[k].cumsum()-T[k]; mu=T.groupby('season')[k].transform(lambda x:x.shift(1).expanding().mean())
            lg=T.groupby(['season','date'])[k].transform('size')  # league mean through yesterday
            d=T.groupby(['season','date'])[k].agg(['sum','count']).reset_index(); d['cs']=d.groupby('season')['sum'].cumsum()-d['sum']; d['cn']=d.groupby('season')['count'].cumsum()-d['count']
            m=T.merge(d,on=['season','date'],how='left'); lgm=(m.cs/m.cn.replace(0,np.nan)).values
            o[pre+k]=((cs-n*lgm)/(n+8)).values
        return o
    F=F.merge(asof('opp','o_').rename(columns={'opp':'opp'}),on=['game_id','opp'],how='left').merge(asof('team','t_'),on=['game_id','team'],how='left')
    # opponent allowed to position group, above those players' own season averages
    a['pg']=a.pos.map(lambda z:'B' if z in('C','PF','F') else 'G'); a['dv']=np.where(F.s_min.values>=15,a.dev,0); 
    P=a.groupby(['season','opp','pg','date'])['dv'].sum().reset_index().sort_values('date'); w=P.groupby(['season','opp','pg'])
    P['o_pos']=(w.dv.cumsum()-P.dv)/(w.cumcount()+8); F['pg']=a.pg.values
    F=F.merge(P[['season','opp','pg','date','o_pos']],on=['season','opp','pg','date'],how='left')
    # regulars out / back
    R=[]; W=[]
    for s,b in a.groupby('season'):
        ds=np.array(sorted(b.date.unique())); pl=np.array(sorted(b.athlete_id.unique())); teams={t:i for i,t in enumerate(sorted(b.team.unique()))}
        di=np.searchsorted(ds,b.date.values); pi=np.searchsorted(pl,b.athlete_id.values); D,Q=len(ds),len(pl)
        def cum(v): m=np.zeros((D+1,Q)); m[di+1,pi]=v; return m.cumsum(0)[:-1]
        cn=cum(1.); av={k:cum(b[k].values)/np.maximum(cn,1) for k in ['min','pra','us','reb','ast']}
        tm=np.full((D+1,Q),-1); tm[di+1,pi]=b.team.map(teams).values; ld=np.full((D+1,Q),-1); ld[di+1,pi]=di
        for i in range(1,D+1): z=tm[i]<0; tm[i,z]=tm[i-1,z]; ld[i]=np.maximum(ld[i],ld[i-1])
        play=np.full((D,Q),-1); play[di,pi]=b.team.map(teams).values
        prm=np.zeros((D,Q)); prm[di,pi]=b.pra.values; mim=np.zeros((D,Q)); mim[di,pi]=b['min'].values
        big=np.zeros(Q,bool); big[pi]=b.pg.values=='B'
        tg=b[['date','team','opp','game_id']].drop_duplicates().sort_values('date'); hist={t:[] for t in teams}
        for dte,t,o,gid in tg.values:
            i=np.searchsorted(ds,dte); ti=teams[t]; h=hist[t]
            reg=(tm[i]==ti)&(av['min'][i]>=24)&(cn[i]>=5)&(ld[i]>=0)&(i-ld[i]<=60)
            out_=reg&(play[i]==-1); inn=(play[i]==ti)&(av['min'][i]>=24)&(cn[i]>=5)
            prev=h[-1] if h else None
            newo=out_&(play[prev]==ti) if prev is not None else out_&False
            back=inn&(play[prev]!=ti) if prev is not None else inn&False
            r=dict(game_id=gid,team=t,out_n=out_.sum(),out_min=av['min'][i][out_].sum(),out_us=av['us'][i][out_].sum(),out_pra=av['pra'][i][out_].sum(),out_reb=av['reb'][i][out_].sum(),out_ast=av['ast'][i][out_].sum(),
              new_n=newo.sum(),new_us=av['us'][i][newo].sum(),new_pra=av['pra'][i][newo].sum(),back_n=back.sum(),back_us=av['us'][i][back].sum(),out_big=(out_&big).sum(),reg_in_us=av['us'][i][inn].sum(),in_n=inn.sum(),
              topout=av['us'][i][out_].max() if out_.any() else 0.)
            # own output in earlier games without the absent regulars minus with (shrunk)
            hh=np.array(h,int)
            if out_.any() and len(hh)>=6:
                me=np.flatnonzero(play[i]==ti); ab=play[np.ix_(hh,np.flatnonzero(out_))]!=ti; k=ab.sum(1)>=out_.sum()  # all absent
                Y=prm[np.ix_(hh,me)]; pm=play[np.ix_(hh,me)]==ti; w1=pm&k[:,None]; w0=pm&~k[:,None]
                n1=w1.sum(0); n0=w0.sum(0); m1=(Y*w1).sum(0)/np.maximum(n1,1); m0=(Y*w0).sum(0)/np.maximum(n0,1)
                v=np.where((n1>0)&(n0>0),(m1-m0)*n1/(n1+6)*np.minimum(n0,5)/5,0)
                mx=np.where(w1,Y,0).max(0)
                W+= [(gid,pl[j],vv,nn1,x) for j,vv,nn1,x in zip(me,v,n1,mx)]
            R.append(r); h.append(i)
    R=pd.DataFrame(R); O=R[['game_id','team','out_n','out_min','out_big','new_n']].rename(columns={'team':'opp','out_n':'oo_n','out_min':'oo_min','out_big':'oo_big','new_n':'oo_new'})
    F=F.merge(R,on=['game_id','team'],how='left').merge(O,on=['game_id','opp'],how='left').merge(pd.DataFrame(W,columns=['game_id','athlete_id','wowy','wn','wmax']).drop_duplicates(['game_id','athlete_id']),on=['game_id','athlete_id'],how='left')
    F=F.drop(columns=['season','opp','team','pos','pg'])
    d=c[(c.proj>=20)&(c.gp>=10)].merge(F,on=['athlete_id','date','game_id'],how='left').sort_values(['date','athlete_id']).reset_index(drop=True)
    d[['wowy','wn','wmax']]=d[['wowy','wn','wmax']].fillna(0)
    eps=1e-4; lg=lambda x:np.log(x/(1-x))
    d['off']=lg(d.base.clip(eps,1-eps)); d['lfin']=lg(d.final.clip(1e-5,1-1e-5))
    d['gap']=d.high-d.proj; d['z']=d.gap/np.sqrt(d.sd**2*.5+.5*(1.45*np.sqrt(d.proj))**2)
    d['imp']=d.total/2-d.team_spread/2; d['imp_t']=d.imp-112; d['absp']=d.team_spread.abs()
    d['p_s']=d.proj-d.s_pra; d['p_l5']=d.proj-d.l5_pra; d['f5']=d.l5_pra-d.s_pra; d['f10']=d.l10_pra-d.s_pra; d['f3']=d.l3_pra-d.s_pra
    d['m5']=d.l5_min-d.s_min; d['m3']=d.l3_min-d.s_min; d['m10']=d.l10_min-d.s_min; d['u5']=d.l5_us/d.l5_min.clip(lower=5)-d.s_us/d.s_min; d['u10']=d.l10_us/d.l10_min.clip(lower=5)-d.s_us/d.s_min
    d['usr']=d.s_us/d.s_min*36; d['cv']=d.sd/np.sqrt(d.s_pra); d['h12']=d.h1-d.h2; d['h13']=d.h1-d.h3; d['hreggap']=d.h1-d.hreg.fillna(d.h1); d['hroom']=(d.maxmin-d.l5_min)
    d['hminx']=d.hmin-d.s_min; d['m10gap']=d.high-d.max10; d['m5gap']=d.high-d.max5; d['lastgap']=d.high-d['last']; d['q90gap']=(d.high-d.q90); d['q90p']=d.q90-d.s_pra
    d['rookie']=d.last_high.isna()*1.; d['lh']=(d.last_high-d.high).fillna(0); d['lhpos']=d.lh.clip(lower=0); d['ch']=(d.chigh-d.high).fillna(0).clip(lower=0); d['pmd']=(d.s_pra-d.pm).fillna(0)
    d['b2b']=(d.rest<=1)*1.; d['longrest']=(d.rest>=7)*1.; d['rebsh']=d.s_reb/d.s_pra; d['astsh']=d.s_ast/d.s_pra; d['tpr']=d.s_tpa/d.s_us.clip(lower=1); d['sl5']=d.l5_shluck-d.s_shluck; d['tl5']=d.l5_tl-d.s_tl
    d['fin_r']=d.lfin-np.log(d.need*0+1); d['mo']=pd.to_datetime(d.date).dt.month; d['late']=(d.gp>60)*1.; d['wmaxgap']=d.high-d.wmax
    d['reg_share']=d.s_us/(d.reg_in_us+20)
    return d

# Weights fitted on seasons 2019-2024 only (ridge logistic, offset logit(base)); multiplied by SHRINK
P={"f": ["out_us", "reg_in_us", "o_us", "s_tl", "u5", "pmd", "marg5"], "mu": [14.86497, 78.70054, 0.03112, 0.01974, 0.00109, 1.0615, 11.76949], "sd": [16.08317, 17.90481, 2.03515, 0.22775, 0.05749, 4.14828, 3.96444], "b": [-0.0777, 0.2067, -0.2201, 0.1446, -0.1434, 0.1286, -0.1349, 0.1228]}
SHRINK=0.9
WHY=dict(out_us='Regulars out, more of the offense to go around',reg_in_us='Regulars out, more of the offense to go around',o_us='Opponent plays fast games',s_tl='Threes have not been falling this season',u5='Bigger role in the last 5 games',pmd='Below last season so far, room to climb',marg5='Recent games were lopsided, form may be understated')
def predict(d):
    X=d[P['f']].astype(float);Z=((X-np.array(P['mu']))/np.array(P['sd'])).clip(-4,4).fillna(0).values;K=Z*np.array(P['b'][1:])
    bo=(SHRINK*(P['b'][0]+K.sum(1))).clip(-1.5,1.5)
    G=np.c_[K[:,0]+K[:,1],K[:,2:]];nm=[WHY['out_us']]+[WHY[f] for f in P['f'][2:]]
    # the teammates label needs a regular actually out tonight
    G[:,0]=np.where(d.out_n.values>0,G[:,0],-9)
    G[:,4]=np.where(d.pmd.values<0,G[:,4],-9)
    j=G.argmax(1);why=np.where((bo>0.05)&(G.max(1)>0),np.array(nm)[j],'')
    return pd.DataFrame(dict(date=d.date,athlete_id=d.athlete_id,game_id=d.game_id,boost=bo.round(4),lead=0.0,why=why))
if __name__=='__main__':
    import sys
    predict(build(sys.argv[1])).to_csv(sys.argv[2],index=False)
