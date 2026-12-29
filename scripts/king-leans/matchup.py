# A. Matchup and position. Frozen 2018-19 to 2023-24 (research/king-leans). python3 matchup.py DATA_DIR OUT.csv
# python3 matchup.py DATA_DIR OUT.csv  -- matchup/position leans. Weights frozen on seasons 2019-2024.
import numpy as np, pandas as pd
from collections import defaultdict, deque
ST=['pts','reb','ast','fga','fta','tpa','tov','oreb','dreb','blk','stl','pf','fgm','ftm','tpm']
SRC=dict(pts='points',reb='rebounds',ast='assists',fga='field_goals_attempted',fta='free_throws_attempted',tpa='three_point_field_goals_attempted',tov='turnovers',oreb='offensive_rebounds',dreb='defensive_rebounds',blk='blocks',stl='steals',pf='fouls',fgm='field_goals_made',ftm='free_throws_made',tpm='three_point_field_goals_made')
IX={s:i for i,s in enumerate(ST)}
P3={'PG':'G','SG':'G','G':'G','SF':'F','PF':'F','F':'F','C':'C'}
P5={'PG':'PG','SG':'SG','G':'SG','SF':'SF','PF':'PF','F':'PF','C':'C'}
PRI={'G':[13,4,4.2,11.5,2.4,5,1.9,.6,3.4,.3,1.1,2.4,5,1.9,1.8],'F':[13.5,6.3,2.3,11,2.5,4.2,1.6,1.3,5,.6,1,2.8,5.1,1.9,1.5],'C':[14.5,10,2.4,10.8,3.4,1.6,1.9,3,7,1.4,.8,3.9,6,2.4,.5]}
STY=['pace','tpa_al','fouls','tov_f','oreb_al','missoff','fgp_al','blk','stl','ast_al','fta_al','pts_al','reb_al','paint_al','ptsfor']
def load(d):
    c=pd.read_csv(f'{d}/candidates.csv');p=pd.read_csv(f'{d}/players.csv',dtype=str)
    p=p[p.did_not_play.str.lower()!='true']
    p['min']=pd.to_numeric(p.minutes,errors='coerce').fillna(0);p=p[p['min']>0].copy()
    for s in ST:p[s]=pd.to_numeric(p[SRC[s]],errors='coerce').fillna(0)
    p['athlete_id']=p.athlete_id.astype(int);p['game_id']=p.game_id.astype(int);p['season']=p.season.astype(int)
    p['st']=(p.starter.str.lower()=='true')
    p=p.sort_values(['game_date','game_id','team_abbreviation','athlete_id']).drop_duplicates(['game_id','athlete_id'])
    return c,p
def build(d):
    """Every feature uses box scores of strictly earlier dates + who plays/starts tonight + tonight's proj."""
    c,p=load(d)
    c=c.sort_values(['date','game_id','athlete_id'])
    tn={(r.game_id,r.athlete_id):r for r in c.itertuples()}
    side=defaultdict(list)
    for r in c.itertuples():side[(r.game_id,r.team)].append((r.proj,r.athlete_id,r.spot))
    # state
    pl={}                                  # aid -> [wmin, wstats, pos3,pos5, games]
    ros=defaultdict(dict)                  # team -> aid -> [ewma min, blk,stl,dreb,pra per game, last team-game idx, games]
    tg=defaultdict(int)
    al=defaultdict(lambda:defaultdict(lambda:np.zeros(8)))   # (team,season)-> group -> res(4),exp(4)
    rec=defaultdict(lambda:deque(maxlen=10))                 # team -> recent (dict group->8vec)
    sty=defaultdict(list);lgs=defaultdict(lambda:[np.zeros(len(STY)),0])
    big=defaultdict(lambda:np.zeros(5));h2h=defaultdict(list)
    out=[]
    A=p[['game_date','season','game_id','athlete_id','team_abbreviation','opponent_team_abbreviation','athlete_position_abbreviation','st','min']].values
    S=p[ST].values.astype(float)
    dates=p.game_date.values;cut=np.flatnonzero(np.r_[True,dates[1:]!=dates[:-1]]);cut=np.r_[cut,len(p)]
    def types(b,p3):
        # b per-36 baseline
        t=[]
        if b[3]+.44*b[4]+b[6]>=23:t.append('T_score')
        if b[2]>=6:t.append('T_pass')
        if p3!='G' and b[1]>=9.5:t.append('T_reb')
        if p3!='G' and b[5]>=3.5:t.append('T_stretch')
        if b[4]>=5.5:t.append('T_ft')
        return t
    for a,z in zip(cut[:-1],cut[1:]):
        games=defaultdict(lambda:defaultdict(list));base={}
        for i in range(a,z):
            _,se,g,aid,t,o,pos,st,m=A[i];p3=P3.get(pos,'F');p5=P5.get(pos,'SF')
            games[g][t].append(i);pr=np.array(PRI[p3],float)
            s=pl.get(aid)
            if s is None:b=pr;gm=0;ng=0
            else:b=(s[1]*36+pr*150)/(s[0]+150);ng=s[2]
            base[i]=(b,p3,p5,types(b,p3),ng)
        # ---- features
        for g,tt in games.items():
            for t,ix in tt.items():
                o=[x for x in tt if x!=t]
                if not o:continue
                o=o[0];oi=tt[o];se=A[a][1]
                if not any((g,A[i][3]) in tn and tn[(g,A[i][3])].proj>=25 for i in ix):continue
                act={A[i][3] for i in oi};n0=tg[o]
                R=[(aid,v) for aid,v in ros[o].items() if v[6]>=5 and n0-v[5]<20]
                F={}
                def absent(key,j,cond):
                    q=[(v[j],aid,v) for aid,v in R if cond(v)]
                    if not q:return 0,0,0
                    q=max(q,key=lambda x:x[0]);miss=q[1] not in act
                    return float(miss),float(miss and q[2][5]==n0),q[0]
                for nm,j,cond in(('rim',1,lambda v:v[0]>=18),('perim',2,lambda v:v[0]>=22 and v[7]!='C'),('dreb',3,lambda v:v[0]>=18),('star',4,lambda v:v[0]>=22),('cen',0,lambda v:v[7]=='C')):
                    F['abs_'+nm],F['fresh_'+nm],q=absent(nm,j,cond)
                    F['lost_'+nm]=F['abs_'+nm]*q
                ms=[v for aid,v in R if aid not in act and v[0]>=12]
                F['miss_min']=sum(v[0] for v in ms);F['miss_blk']=sum(v[1] for v in ms);F['miss_dreb']=sum(v[3] for v in ms);F['miss_big_min']=sum(v[0] for v in ms if v[7]=='C')
                own=[v for aid,v in ros[t].items() if v[6]>=5 and tg[t]-v[5]<20 and aid not in {A[i][3] for i in ix} and v[0]>=12]
                F['own_miss_min']=sum(v[0] for v in own)
                sts=[i for i in oi if A[i][7]]
                if sts:
                    B=np.array([base[i][0] for i in sts])
                    F['ost_bigs']=sum(base[i][2] in('C','PF') for i in sts);F['ost_noC']=float(not any(base[i][1]=='C' for i in sts))
                    F['ost_reb']=B[:,1].sum();F['ost_blk']=B[:,9].sum();F['ost_stl']=B[:,10].sum();F['ost_pf']=B[:,11].sum()
                sd=side[(g,o)];F['opp_star']=max([x[0] for x in sd],default=20);F['opp_sum']=sum(sorted([x[0] for x in sd])[-8:]);F['opp_n30']=sum(x[0]>=30 for x in sd)
                L,ln=lgs[se];X=sty[(o,se)];n=len(X);lm=L/ln if ln else np.zeros(len(STY))
                sm=np.sum(X,0)-n*lm if n else np.zeros(len(STY))
                for k,nm in enumerate(STY):F['s_'+nm]=sm[k]/(n+10)
                if n:
                    l5=np.mean(X[-5:],0)-lm;w=min(n,5)/(min(n,5)+5)
                    for k,nm in enumerate(STY):F['r_'+nm]=l5[k]*w-F['s_'+nm]
                q=al[(o,se)];LG=al[('LG',se)];rq=list(rec[o])
                def ratio(D,grp,kk):
                    v=D[grp];l=LG[grp];return v[:4]/(v[4:]+KE[grp][:4]*kk)-(l[:4]/l[4:] if l[4]>0 else 0)*v[4:]/(v[4:]+KE[grp][:4]*kk)
                rc=defaultdict(lambda:np.zeros(8))
                for e in rq[-5:]:
                    for k,v in e.items():rc[k]=rc[k]+v
                bg=big[(o,se)];
                F['big30x']=(bg[1]-bg[2])/(bg[0]+15);F['big40x']=(bg[3]-bg[4])/(bg[0]+15)
                for i in ix:
                    r=tn.get((g,A[i][3]))
                    if r is None or r.proj<25:continue
                    b,p3,p5,ty,ng=base[i]
                    f=dict(F);pra=b[0]+b[1]+b[2];sh=np.array([b[0],b[1],b[2],pra])/pra
                    sl=pl.get(A[i][3]);f.update(lr_min=sl[0]/sl[3],lr_pra=sl[1][:3].sum()/sl[3],date=r.date,game_id=g,athlete_id=r.athlete_id,season=r.season,p3=p3,p5=p5,ty='|'.join(ty),ng=ng,
                        shp=sh[0],shr=sh[1],sha=sh[2],u=b[3]+.44*b[4]+b[6],b_ast=b[2],b_reb=b[1],b_fta=b[4],b_tpa=b[5],b_tpr=b[5]/b[3],b_oreb=b[7],b_dreb=b[8],b_tov=b[6],b_2pa=b[3]-b[5],b_blk=b[9],start=float(A[i][7]),opn=n)
                    for nm,gr in(('all','ALL'),('p3',p3),('p5',p5)):
                        v=ratio(q,gr,8)*100
                        f['al_'+nm]=v[3];f['alp_'+nm]=v[0];f['alr_'+nm]=v[1];f['ala_'+nm]=v[2]
                        f['alw_'+nm]=v[0]*sh[0]+v[1]*sh[1]+v[2]*sh[2]
                        w=ratio(rc,gr,5)*100;f['rl_'+nm]=w[3]-v[3];f['rl5_'+nm]=w[3]
                    if ty:
                        V=np.array([ratio(q,x,12)*100 for x in ty]);f['al_ty']=V[:,3].mean();f['alp_ty']=V[:,0].mean();f['alr_ty']=V[:,1].mean();f['ala_ty']=V[:,2].mean()
                    for x in('T_score','T_pass','T_reb','T_stretch','T_ft'):f['al_'+x]=(ratio(q,x,12)[3]*100 if x in ty else 0)
                    f['p5rel']=f['al_p5']-f['al_all'];f['p3rel']=f['al_p3']-f['al_all'];f['tyrel']=f.get('al_ty',f['al_all'])-f['al_all']
                    H=h2h.get((A[i][3],o),[]);nh=len(H)
                    f['h_n']=nh;f['h_all']=sum(x[1] for x in H)/(nh+4);f['h_last']=H[-1][1] if nh else 0
                    hs=[x[1] for x in H if x[0]==se];f['h_sea']=sum(hs)/(len(hs)+2);f['h_l3']=sum(x[1] for x in H[-3:])/(min(nh,3)+3);f['h_top']=float(nh>=3 and np.mean([x[1] for x in H])>5);f['h_bad']=float(nh>=3 and np.mean([x[1] for x in H])<-5)
                    same=[x[0] for x in sd if P5.get(x[2],'SF')==p5];f['duel']=max(same,default=10)
                    ob=[base[j][0] for j in sts if base[j][2]==p5] if sts else []
                    if not ob and sts:ob=[base[j][0] for j in sts if base[j][1]==p3]
                    f['m_stl']=np.mean([x[10] for x in ob]) if ob else 1.;f['m_blk']=np.mean([x[9] for x in ob]) if ob else .5;f['m_reb']=np.mean([x[1] for x in ob]) if ob else 6.;f['m_pf']=np.mean([x[11] for x in ob]) if ob else 2.8;f['m_none']=float(not ob)
                    out.append(f)
        # ---- update
        upl=[];lgu=[]
        for g,tt in games.items():
            se=A[a][1];tot={t:S[ix].sum(0) for t,ix in tt.items()}
            for t,ix in tt.items():
                o=[x for x in tt if x!=t]
                if not o:continue
                o=o[0];T=tot[t];O=tot[o];poss=lambda v:v[3]+.44*v[4]-v[7]+v[6]
                mt=max(sum(A[i][8] for i in ix)/240,.8);pc=(poss(T)+poss(O))/2/mt
                k=100/max(poss(T),50);k2=100/max(poss(O),50)
                # defence row for team t: what opponent o did
                x=np.array([pc,O[5]*k2,T[11]*k2,O[6]*k2,O[7]*k2,(T[3]-T[12])*k,O[12]/max(O[3],1)*100,T[9]*k2,T[10]*k2,O[2]*k2,O[4]*k2,O[0]*k2,O[1]*k2,(O[3]-O[5])*k2,T[0]*k])
                sty[(t,se)].append(x);lgu.append((se,x))
                dfn=defaultdict(lambda:np.zeros(8))
                for i in tt[o]:
                    b,p3,p5,ty,ng=base[i];m=A[i][8];s=S[i]
                    act=np.array([s[0],s[1],s[2],s[0]+s[1]+s[2]]);ex=np.array([b[0],b[1],b[2],b[0]+b[1]+b[2]])*m/36
                    v=np.r_[act-ex,ex]
                    for gr in['ALL',p3,p5]+ty:dfn[gr]=dfn[gr]+v
                for gr,v in dfn.items():al[(t,se)][gr]+=v;al[('LG',se)][gr]+=v
                rec[t].append(dict(dfn))
                tg[t]+=1
                for i in ix:
                    aid=A[i][3];s=S[i];m=A[i][8];v=ros[t].get(aid);x=[m,s[9],s[10],s[8],s[0]+s[1]+s[2]]
                    if v is None or tg[t]-v[5]>60:ros[t][aid]=x+[tg[t],1,base[i][1]]
                    else:
                        w=max(.12,1/(v[6]+1))
                        ros[t][aid]=[u+w*(y-u) for u,y in zip(v[:5],x)]+[tg[t],v[6]+1,base[i][1]]
                    r=tn.get((g,aid))
                    if r is not None:
                        e=x[4]-r.proj;h2h[(aid,o)].append((se,e))
                        if r.proj>=25:
                            zz=lambda c:.5*(1-ERF((c-.5-r.proj)/(9.4*1.41421)))
                            big[(o,se)]+=np.array([1,x[4]>=30,zz(30),x[4]>=40,zz(40)])
        for se,x in lgu:lgs[se][0]=lgs[se][0]+x;lgs[se][1]+=1
        for i in range(a,z):
            aid=A[i][3];m=A[i][8];s=pl.get(aid);d0=.97
            if s is None:pl[aid]=[m,S[i].copy(),1,1.]
            else:s[0]=s[0]*d0+m;s[1]=s[1]*d0+S[i];s[2]+=1;s[3]=s[3]*d0+1
        for t in {A[i][4] for i in range(a,z)}:
            pass
    f=pd.DataFrame(out).fillna(0)
    return c.merge(f.drop(columns=['season','date']),on=['game_id','athlete_id'],how='left')[lambda x:x.proj>=25].fillna({'al_ty':0})
from math import erf as ERF
KE={'ALL':np.array([112,44,25,181.]),'G':np.array([50,14,13,77.]),'F':np.array([42,18,7.5,68.]),'C':np.array([20,12,4,36.]),'PG':np.array([22,6,8,36.]),'SG':np.array([28,8,5,41.]),'SF':np.array([22,8,4,34.]),'PF':np.array([20,10,3.5,34.]),'C':np.array([20,12,4,36.]),
'T_score':np.array([45,14,10,69.]),'T_pass':np.array([28,7,11,46.]),'T_reb':np.array([22,14,4,40.]),'T_stretch':np.array([20,9,3.5,32.]),'T_ft':np.array([26,9,6,41.])}

NAMES=['al_all', 'p3rel', 'tyrel', 's_paint_al', 'abs_cen_big', 'ost_bigs', 'abs_dreb*b_reb', 'ost_reb*b_reb', 's_tov_f*b_tov', 's_paint_al*b_2pa']
W=np.array([0.11899167888039451, 0.006188267994588838, 0.040535940841164304, 0.12850772084587817, 0.26489064804250234, -0.2668325781067897, 0.09515023892659384, -0.1730397128724722, -0.12600991409852372, 0.12097900574241643])
MU=np.array([0.074885894054969, 0.04005519594807621, 0.018471685890333715, 0.0008063460376170532, 0.12203023758099352, 1.9895094106757174, 0.0026844874996484165, 0.017574911854126157, 0.009324125580673198, -0.004819210042738028])
Z={'b_reb': [7.271146822797332, 3.1587479595112007], 'b_tov': [2.550689296244966, 0.6791783695770987], 'b_2pa': [10.98064137784363, 2.3074404556429475], 'abs_dreb': [0.19905121875964207, 0.3992943528921148], 'ost_reb': [33.53208126764375, 2.908650095772121], 's_tov_f': [-0.000798776491495848, 0.8814037845562266], 's_paint_al': [0.0008063460376170532, 2.0547144802996664]}
CAP=2.5;LEAD=0.15   # lead: log chance per PRA of edge
WHY={'al_all':('soft opponent','stingy opponent'),'p3rel':('soft to his position','stingy to his position'),'tyrel':('soft to his player type','stingy to his player type'),'s_paint_al':('opponent gives up twos, not threes','opponent gives up threes, not twos'),'abs_cen_big':('opponent center out',''),'ost_bigs':('opponent starts small','opponent starts big'),'abs_dreb*b_reb':('opponent top rebounder out',''),'ost_reb*b_reb':('weak rebounding starters','strong rebounding starters'),'s_tov_f*b_tov':('opponent forces few turnovers','turnover-prone vs ball hawks'),'s_paint_al*b_2pa':('inside scorer vs open paint','inside scorer vs closed paint')}
def predict(d):
    f=build(d);z=lambda c:(f[c]-Z[c][0])/Z[c][1]
    f['abs_cen_big']=f.abs_cen*(f.p3!='G')
    X=np.c_[tuple((z(n.split('*')[0])*z(n.split('*')[1])) if '*' in n else f[n] for n in NAMES)].astype(float)
    C=np.nan_to_num((X-MU)*W);e=np.clip(C.sum(1),-CAP,CAP);f['edge']=e.round(4);f['lead']=(LEAD*e).round(4)
    sg=np.where(e>=0,1,-1);k=(C*sg[:,None]).argmax(1)
    f['why']=[(WHY[NAMES[j]][0 if g>0 else 1] if abs(v)>=.2 else '') for j,g,v in zip(k,sg,e)]
    return f
if __name__=='__main__':
    import sys
    predict(sys.argv[1]).sort_values(['date','game_id','athlete_id'])[['date','athlete_id','game_id','edge','lead','why']].to_csv(sys.argv[2],index=False)
