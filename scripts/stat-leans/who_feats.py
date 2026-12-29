"""Search A, one situation at a time: who is out or back, matchup, minutes. Frozen Dec 29, 2026 (research/stat-leans); only the reading of files differs from the graded program."""
import os
os.environ["OMP_NUM_THREADS"]=os.environ["OPENBLAS_NUM_THREADS"]=os.environ["MKL_NUM_THREADS"]="1"
import numpy as np, pandas as pd, math
from collections import defaultdict
B=['pts','reb','ast','tpm','stl','blk']; COMB={'pra':(0,1,2),'pr':(0,1),'pa':(0,2),'ra':(1,2),'sb':(4,5)}
STATS=B+list(COMB)
# box vector: pts reb ast tpm stl blk fga tov fga3 fta oreb pf fgm
BC=['points','rebounds','assists','three_point_field_goals_made','steals','blocks','field_goals_attempted','turnovers','three_point_field_goals_attempted','free_throws_attempted','offensive_rebounds','fouls','field_goals_made']
LL={'ATL':(33.8,-84.4),'BOS':(42.4,-71.1),'BKN':(40.7,-74),'CHA':(35.2,-80.8),'CHI':(41.9,-87.7),'CLE':(41.5,-81.7),'DAL':(32.8,-96.8),'DEN':(39.7,-105),'DET':(42.3,-83.1),'GS':(37.8,-122.4),'HOU':(29.8,-95.4),'IND':(39.8,-86.2),'LAC':(34,-118.3),'LAL':(34,-118.3),'MEM':(35.1,-90.1),'MIA':(25.8,-80.2),'MIL':(43,-87.9),'MIN':(45,-93.3),'NO':(30,-90.1),'NY':(40.8,-74),'OKC':(35.5,-97.5),'ORL':(28.5,-81.4),'PHI':(39.9,-75.2),'PHX':(33.4,-112.1),'POR':(45.5,-122.7),'SAC':(38.6,-121.5),'SA':(29.4,-98.5),'TOR':(43.6,-79.4),'UTAH':(40.8,-111.9),'WSH':(38.9,-77)}
def dist(a,b):
    if a not in LL or b not in LL: return 0.
    (p,l),(q,m)=LL[a],LL[b]; p,l,q,m=map(math.radians,(p,l,q,m))
    return 3959*math.acos(max(-1,min(1,math.sin(p)*math.sin(q)+math.cos(p)*math.cos(q)*math.cos(l-m))))
GRP={'PG':0,'SG':0,'G':0,'SF':1,'PF':1,'F':1,'C':2}
class P: pass
TEAMS={}   # (game, team) -> regulars newly out (id, minutes, games missed so far) and regulars coming back
def build(r,p,g):
    p=p.copy()
    p['dnp']=p.did_not_play.astype(str).str.upper().eq('TRUE')
    X=p[BC].apply(pd.to_numeric,errors='coerce').fillna(0).values.astype(float)
    mn=pd.to_numeric(p.minutes,errors='coerce').fillna(0).values.astype(float)
    aid=p.athlete_id.values; tm=p.team_abbreviation.values; dnp=p.dnp.values; pos=p.athlete_position_abbreviation.map(GRP).fillna(1).astype(int).values
    st=p.starter.astype(str).str.upper().eq('TRUE').values
    ginfo={x.game_id:x for x in g.itertuples()}
    pg=p.groupby('game_id',sort=False).indices; rg=r.groupby('game_id',sort=False).indices
    pdate=p.groupby('game_id').game_date.first(); pseas=p.groupby('game_id').season.first()
    order=pdate.sort_index().sort_values(kind='stable')
    rb=r[['base_'+s for s in B]].values; ra_=r[B].values.astype(float); raid=r.athlete_id.values; rteam=r.team.values; ropp=r.opp.values
    rmin=r['min'].values.astype(float); rpm=r.proj_min.values
    PL={}; TE={}; season=None
    OUT={}
    def put(k,i,v):
        a=OUT.get(k)
        if a is None: a=OUT[k]=np.zeros(len(r))
        a[i]=v
    days=order.groupby(order,sort=False).groups
    lg=None
    for D,gids in days.items():
        dd=pd.Timestamp(D).toordinal()
        todo=[]
        for gid in gids:
            if pseas[gid]!=season:
                season=pseas[gid]; TE={}; lg=np.zeros(20); 
                for q in PL.values(): q.gp=0; q.team=None; q.sr=np.zeros((2,6)); q.miss=0; q.hist=[]; q.srm=np.zeros(2); q.osh=q.osh2=q.osh0=0.
            ix=pg[gid]; teams=list(dict.fromkeys(tm[ix]))
            if len(teams)!=2: continue
            gi=ginfo.get(gid); home=gi.home if gi is not None else None
            S={}
            for t in teams:
                T=TE.get(t)
                if T is None:
                    T=TE[t]=P(); T.g=[]; T.last=None; T.loc=t; T.al=np.zeros((4,6)); T.ab=np.zeros((4,6)); T.off=[]; T.de=[]; T.vac=np.zeros(8); T.outh=[]; T.dates=[]; T.roster=set(); T.road=0; T.marg=[]; T.tot=[]
                playing={aid[j] for j in ix if tm[j]==t and not dnp[j]}
                outs=[];rets=[];ins=[]
                for a in T.roster:
                    q=PL[a]
                    if q.team!=t or q.gp<3 or q.m<24: continue
                    if a in playing:
                        ins.append(q)
                        if q.miss>=1: rets.append(q)
                    elif q.miss<41: outs.append(q)
                S[t]=(T,outs,rets,ins,playing)
            for t in teams:
                o=[x for x in teams if x!=t][0]
                T,outs,rets,ins,_=S[t]; O,oouts,orets,oins,_=S[o]
                TEAMS[gid,t]=([(z.id,round(z.m,1),z.miss) for z in outs if z.osh<.6],[(z.id,round(z.m,1)) for z in rets if z.osh>=.12])
                venue=home if home else t
                if dd>pd.Timestamp('2020-07-01').toordinal() and dd<pd.Timestamp('2020-10-15').toordinal(): venue='ORL'
                T.nv=venue
                trav=dist(T.loc,venue); 
                n4=sum(1 for x in T.dates if dd-x<=3); n6=sum(1 for x in T.dates if dd-x<=6)
                orest=dd-O.last if O.last else 5; trest=dd-T.last if T.last else 5
                def avg(L,k=8):
                    # shrunk toward league
                    m=lg[1:17]/max(lg[0],1)
                    if not L: return m
                    A=np.array(L); w=.97**np.arange(len(A)-1,-1,-1)
                    return ((A*w[:,None]).sum(0)+k*m)/(w.sum()+k)
                oo=avg(O.off); od=avg(O.de); to=avg(T.off); td=avg(T.de); lm=np.maximum(lg[1:17]/max(lg[0],1),1e-9)
                have=lg[0]>40
                rr=[i for i in rg.get(gid,[]) if rteam[i]==t]
                # rank of players by pts among expected available regulars
                alln=[PL[a] for a in T.roster if PL[a].team==t and PL[a].gp>=3]
                for i in rr:
                    a=raid[i]; q=PL.get(a)
                    gr=q.pos if q is not None else 1
                    put('grp',i,gr); put('hist',i,1 if q is not None else 0)
                    if q is None: continue
                    # vacated by regulars out, split by same position & freshness for this player's recent games
                    V=np.zeros(8);VS=np.zeros(8);VF=np.zeros(8);VSF=np.zeros(8);VO=np.zeros(8);R=np.zeros(8);RS=np.zeros(8);VF2=np.zeros(8);VF0=np.zeros(8);R2=np.zeros(8);R0=np.zeros(8)
                    nf=0
                    for z in outs:
                        if z.id==a: continue
                        v=np.concatenate([[z.m],z.s[:7]])
                        sh=z.osh; V+=v; VF+=v*(1-sh); VF2+=v*(1-z.osh2); VF0+=v*(1-z.osh0)
                        if z.miss==0: nf+=1; VO+=v
                        if z.pos==gr: VS+=v; VSF+=v*(1-sh)
                    for z in ins:
                        if z.id==a: continue
                        v=np.concatenate([[z.m],z.s[:7]])
                        R+=v*z.osh; R2+=v*z.osh2; R0+=v*z.osh0
                        if z.pos==gr: RS+=v*z.osh
                    for nm,A in (('V',V),('VS',VS),('VF',VF),('VSF',VSF),('VO',VO),('R',R),('RS',RS),('VF2',VF2),('VF0',VF0),('R2',R2),('R0',R0)):
                        for k,c in enumerate(['min']+B+['fga']): put(f'{nm}_{c}',i,A[k])
                    put('n_out',i,len([z for z in outs if z.id!=a])); put('n_new',i,nf)
                    put('n_ret',i,len([z for z in rets if z.id!=a]))
                    put('longest',i,max([z.miss for z in outs if z.id!=a] or [0]))
                    put('pg_out',i,max([z.s[2] for z in outs if z.id!=a] or [0])); put('star_out',i,max([z.s[0] for z in outs if z.id!=a] or [0]))
                    put('big_out',i,max([z.s[1] for z in outs if z.id!=a] or [0]))
                    put('pg_out_new',i,max([z.s[2]*(1-z.osh) for z in outs if z.id!=a] or [0])); put('star_out_new',i,max([z.s[0]*(1-z.osh) for z in outs if z.id!=a] or [0]))
                    put('big_out_new',i,max([z.s[1]*(1-z.osh) for z in outs if z.id!=a] or [0]))
                    for k,c in ((0,'pts'),(1,'reb'),(2,'ast')):
                        put('rk_'+c,i,1+sum(1 for z in alln if z.s[k]>q.s[k] and z.id!=a))
                        put('rkav_'+c,i,1+sum(1 for z in ins if z.s[k]>q.s[k] and z.id!=a))
                    put('miss',i,q.miss if q.team==t else 0); put('since',i,dd-q.last); put('newteam',i,1. if q.team!=t else 0.)
                    put('tgp',i,q.tgp if q.team==t else 0); put('back',i,q.back); put('m',i,q.m); put('ms',i,q.ms); put('m3',i,np.mean(q.hist[-3:]) if q.hist else q.m)
                    put('strt',i,q.st); put('lastmin',i,q.hist[-1] if q.hist else q.m); put('pf',i,q.s[11])
                    put('fga3r',i,q.s[8]/max(q.s[6],1)); put('own_oreb',i,q.s[10]/max(q.s[1],.5)); put('ftr',i,q.s[9]/max(q.s[6],1))
                    for k,c in enumerate(B):
                        put('sr_'+c,i,q.sr[0,k]); put('sb_'+c,i,q.sr[1,k])      # season residual sums
                        put('q5_'+c,i,q.f[0,k]); put('q5b_'+c,i,q.f[1,k])
                        put('pr_'+c,i,q.s[k]/max(q.sm,1)*36)
                    put('srm',i,q.srm[0]);put('srmb',i,q.srm[1])
                    # opponent allowed by position and overall
                    for k,c in enumerate(B):
                        put('oa_'+c,i,O.al[3,k]);put('ob_'+c,i,O.ab[3,k]);put('oag_'+c,i,O.al[gr,k]);put('obg_'+c,i,O.ab[gr,k])
                    # team style: idx pts0 reb1 ast2 tpm3 stl4 blk5 fga6 tov7 fga3 8 fta9 oreb10 pf11 fgm12 poss13 miss14 two15
                    if have:
                        L=np.log(np.maximum(1e-9,np.array([oo/lm,od/lm,to/lm,td/lm])))
                        for w,l in zip(('oo','od','to','td'),L):
                            for k,c in enumerate(['pts','reb','ast','tpm','stl','blk','fga','tov','fga3','fta','oreb','pf','fgm','poss','miss','two']): put(f'{w}_{c}',i,l[k])
                    OV=np.zeros(8);OVN=np.zeros(8)
                    for z in oouts:
                        v=np.concatenate([[z.m],z.s[:7]]); OV+=v; OVN+=v*(1-z.osh)
                    OR=np.zeros(8)
                    for z in oins: OR+=np.concatenate([[z.m],z.s[:7]])*z.osh
                    for k,c in enumerate(['min']+B+['fga']): put('O_'+c,i,OV[k]); put('ON_'+c,i,OVN[k]); put('OR_'+c,i,OR[k])
                    put('O_same',i,sum(z.m for z in oouts if z.pos==gr)); put('O_c',i,sum(1 for z in oouts if z.pos==2))
                    put('trav',i,trav); put('n4',i,n4); put('n6',i,n6); put('orest',i,min(orest,5)); put('trest',i,min(trest,5)); put('road',i,T.road)
                    put('tgn',i,len(T.g)); put('winp',i,(sum(x>0 for x in T.marg)+5)/(len(T.marg)+10)); put('owinp',i,(sum(x>0 for x in O.marg)+5)/(len(O.marg)+10))
                    put('tot_avg',i,(sum(T.tot)+4*(lg[17]/max(lg[0],1)) )/(len(T.tot)+4) if have else np.nan)
                    put('itt_avg',i,(sum(T.itt)+4*(lg[18]/max(lg[0],1)))/(len(T.itt)+4) if (have and hasattr(T,'itt')) else np.nan)
            todo.append((gid,ix,teams,S,gi,rg.get(gid,[]),home))
        # updates after the whole day
        for gid,ix,teams,S,gi,ri,home in todo:
            tb={}
            for t in teams:
                w=X[[j for j in ix if tm[j]==t]].sum(0)
                poss=w[6]+.44*w[9]-w[10]+w[7]
                tb[t]=np.concatenate([w,[poss,w[6]-w[12],w[6]-w[8]]])
            rowof={raid[i]:i for i in ri}
            for t in teams:
                o=[x for x in teams if x!=t][0]; T,outs,rets,ins,playing=S[t]; O=S[o][0]
                T.off.append(tb[t]); T.de.append(tb[o]); T.g.append(gid); T.last=dd; T.dates.append(dd); T.loc=T.nv; T.road=0 if home==t else T.road+1
                T.marg.append(tb[t][0]-tb[o][0])
                tot=gi.total_close if gi is not None and gi.total_close==gi.total_close else 224.; sp=(gi.home_spread_close if home==t else -gi.home_spread_close) if gi is not None and gi.home_spread_close==gi.home_spread_close else 0.
                T.tot.append(tot); 
                if not hasattr(T,'itt'): T.itt=[]
                T.itt.append((tot-sp)/2)
                lg*=.9995; lg[0]+=1; lg[1:17]+=tb[t]; lg[17]+=tot; lg[18]+=(tot-sp)/2
                for i in ri:
                    if rteam[i]!=t or raid[i] not in PL: pass
                    if rteam[i]!=t: continue
                    gr=PL[raid[i]].pos if raid[i] in PL else 1
                    for u in (gr,3): O.al[u]=O.al[u]*(.995 if u==3 else .985)+ra_[i]; O.ab[u]=O.ab[u]*(.995 if u==3 else .985)+rb[i]
                for j in ix:
                    if tm[j]!=t: continue
                    a=aid[j]; q=PL.get(a)
                    if q is None:
                        q=PL[a]=P(); q.id=a; q.w=0; q.s=np.zeros(13); q.sm=0; q.m=0; q.ms=0; q.gp=0; q.team=t; q.miss=0; q.osh=q.osh2=q.osh0=0.; q.last=dd-200; q.back=99; q.hist=[]; q.st=0.; q.sr=np.zeros((2,6)); q.f=np.zeros((2,6)); q.srm=np.zeros(2); q.tgp=0
                        q.S=np.zeros(13);q.M=0;q.wm=0;q.Mm=0
                    q.pos=pos[j]
                    if q.team!=t: q.team=t; q.tgp=0; q.miss=0; q.osh=q.osh2=q.osh0=0.
                    T.roster.add(a)
                    if dnp[j] or mn[j]<=0: continue
                    if q.gp==0: q.back=99
                    if q.miss>=3: q.back=0
                    else: q.back+=1
                    q.gp+=1; q.tgp+=1; q.hist.append(mn[j]); q.last=dd; q.miss=-1
                    q.w=q.w*.94+1; q.S=q.S*.94+X[j]; q.M=q.M*.94+mn[j]; q.s=q.S/q.w; q.sm=q.M/q.w; q.ms=q.sm
                    q.wm=q.wm*.88+1; q.Mm=q.Mm*.88+mn[j]; q.m=q.Mm/q.wm; q.st=q.st*.8+.2*st[j]
                    i=rowof.get(a)
                    if i is not None:
                        q.sr=q.sr*.98+np.array([ra_[i],rb[i]]); q.f=q.f*.75+np.array([ra_[i],rb[i]]); q.srm=q.srm*.98+np.array([rmin[i],rpm[i]])
                for a in T.roster:
                    q=PL[a]
                    if q.team==t: q.miss+=1; u=q.miss>0; q.osh=q.osh*.88+.12*u; q.osh2=q.osh2*.95+.05*u; q.osh0=q.osh0*.75+.25*u
    F=pd.DataFrame(OUT)
    return F
