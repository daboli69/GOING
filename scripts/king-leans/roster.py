# python3 predict.py DATA_DIR OUT.csv   Team B: minutes, roster and role tonight. Weights frozen on seasons 2019-2024 (final.py).
import sys
import os
os.environ.setdefault('OMP_NUM_THREADS','1');os.environ.setdefault('OPENBLAS_NUM_THREADS','1')
import numpy as np, pandas as pd
from collections import defaultdict
# stat vector per game: min, use, reb, ast, tpm, pra, fouls
K=7; REG=24.0; SREG=99.0
# Only team mates averaging 24+ min count as "out". Below that, "did not play" mostly means the game stayed close
# (deep bench only plays in blowouts), i.e. it leaks the result: see leakcheck.py.
def isreg(v,s): return v[0]>=REG or (v[0]>=SREG and s.n>=5 and s.starts>=.6*s.n)

def load(d):
    c=pd.read_csv(f'{d}/candidates.csv'); p=pd.read_csv(f'{d}/players.csv',low_memory=False); g=pd.read_csv(f'{d}/games.csv')
    num=['minutes','points','rebounds','assists','field_goals_attempted','free_throws_attempted','turnovers','three_point_field_goals_made','fouls']
    for x in num: p[x]=pd.to_numeric(p[x],errors='coerce')
    p=p[p.minutes>0].copy(); p[num]=p[num].fillna(0)
    p['starter']=p.starter.astype(str).str.lower().eq('true')
    p['use']=p.field_goals_attempted+.44*p.free_throws_attempted+p.turnovers
    p['pra']=p.points+p.rebounds+p.assists
    p=p.drop_duplicates(['game_id','athlete_id'])
    return c,p,g

class P:  # one player's running state
    __slots__=('sea','n','tot','last','team','teamn','cnt','games','pn','ptot','pos','ttot','starts','lastteamidx','since','ret','resid')
    def __init__(s): s.sea=None;s.pn=0;s.ptot=np.zeros(K);s.n=0;s.tot=np.zeros(K);s.last=[];s.team=None;s.resid=[]
    def new(s,sea):
        if s.n>=5: s.pn=s.n;s.ptot=s.tot.copy()
        s.sea=sea;s.n=0;s.tot=np.zeros(K);s.last=[];s.teamn=0;s.cnt=defaultdict(int);s.starts=0;s.lastteamidx=None;s.ret=99;s.since=99
    def avg(s):
        if s.pn: w=5*max(0,1-s.n/10); q=(s.tot+w*s.ptot/s.pn)/(s.n+w) if s.n+w else s.tot
        else: q=s.tot/max(s.n,1)
        return q

def build(d,thr=25.0):
    c,p,g=load(d)
    gi=g.set_index('game_id'); marg=(gi.home_score-gi.away_score).to_dict(); hsp=gi.home_spread_close.to_dict(); ot=gi.overtimes.to_dict()
    c=c.reset_index(drop=True)
    cd={k:v for k,v in c.groupby('date')}
    vec=p[['minutes','use','rebounds','assists','three_point_field_goals_made','pra','fouls']].to_numpy(float)
    p=p.reset_index(drop=True); vec=vec
    ga=p.game_id.to_numpy(); ai=p.athlete_id.to_numpy(); tm=p.team_abbreviation.to_numpy(); st=p.starter.to_numpy(); se=p.season.to_numpy(); po=p.athlete_position_abbreviation.astype(str).to_numpy(); hm=(p.home_away=='home').to_numpy()
    S={}; T={}  # T[team]=dict(sea,n,rot,starters history,roster)
    out=[]
    for D,ix in sorted(p.groupby('game_date').indices.items()):
        games=defaultdict(list)
        for i in ix: games[(ga[i],tm[i])].append(i)
        ctx={}
        for (gid,t),rows in games.items():
            sea=se[rows[0]]
            if t not in T or T[t]['sea']!=sea: T[t]=dict(sea=sea,n=0,rot=[],st5=[],roster={},blow=[])
            for i in rows:
                a=ai[i]
                if a not in S: S[a]=P(); 
                if S[a].sea!=sea: S[a].new(sea)
                S[a].pos=po[i]
            tt=T[t]; act={ai[i] for i in rows}
            # known team mates: played for this team in its last 25 games and not since moved
            av={}
            for a in set(tt['roster'])|act:
                s=S[a]
                if a not in act and (s.team!=t or tt['n']-tt['roster'][a]>25): continue
                av[a]=s.avg()
            ctx[(gid,t)]=(tt,act,av,{ai[i]:st[i] for i in rows})
        # features
        if D in cd:
            day=cd[D]; day=day[day.proj>=thr] if thr else day
            pr=cd[D].set_index('athlete_id').proj.to_dict()
            for r in day.itertuples():
                k=(r.game_id,r.team)
                if k not in ctx: continue
                out.append(row(r,ctx[k],S,T,pr))
        # update with results
        cr={(r.game_id,r.athlete_id):r for r in cd[D].itertuples()} if D in cd else {}
        for (gid,t),rows in games.items():
            tt,act,av,sts=ctx[(gid,t)]
            m=abs(marg.get(gid,0)); m=0 if m!=m else m
            big=[ai[i] for i in rows]
            minsort=[(vec[i][0]) for i in rows]
            regout=[a for a,v in av.items() if a not in act and v[0]>=24]
            for i in rows:
                s=S[ai[i]]
                if s.team!=t: s.teamn=0; s.since=99
                gap=(tt['n']-s.lastteamidx-1) if (s.team==t and s.lastteamidx is not None) else 0
                if s.team==t and s.lastteamidx is None and s.pn and tt['n']>=5: gap=tt['n']
                if gap>=4: s.ret=1
                elif s.ret<99: s.ret+=1
                s.team=t;s.teamn+=1;s.lastteamidx=tt['n'];s.n+=1;s.tot=s.tot+vec[i];s.starts+=int(st[i])
                others=[a for a in big if a!=ai[i]]
                for a in others: s.cnt[a]+=1
                s.last.append((vec[i],m,frozenset(others),bool(st[i]),int(ot.get(gid,0) or 0) if ot.get(gid,0)==ot.get(gid,0) else 0,abs(hsp.get(gid,0) or 0),D))
                q=cr.get((gid,ai[i]))
                if q is not None: s.resid.append((frozenset(others),frozenset(regout),q.pra-q.proj,q.season,t)); s.resid=s.resid[-120:]
                tt['roster'][ai[i]]=tt['n']
            tt['rot'].append(sum(x>=10 for x in minsort)); tt['st5'].append(frozenset(a for a,b in sts.items() if b)); tt['n']+=1
    F=pd.DataFrame(out); return F

def row(r,cx,S,T,pr):
    tt,act,av,sts=cx; me=r.athlete_id; s=S[me]; f=dict(season=r.season,date=r.date,athlete_id=me,game_id=r.game_id,name=r.name,team=r.team,proj=r.proj,chance=r.chance,place=r.place,spread=r.team_spread,total=r.total,resid=r.pra-r.proj,led=r.led)
    L=s.last; n=max(s.n,1); a=s.tot/n; l5=L[-5:]; k5=max(len(l5),1)
    M=np.array([x[0][0] for x in L]) if L else np.array([30.])
    m5=M[-5:].mean(); pm=.5*(M.mean()+m5); f['pm']=pm
    f['t_min']=np.nan
    f['last_min']=M[-1]-pm; f['last3_min']=M[-3:].mean()-pm; f['trend_min']=m5-M.mean()
    f['med_min']=np.median(M[-10:])-pm; f['sd_min']=M[-10:].std()
    comp=[x[0][0] for x in L if x[1]<=12]; blo=[x[0][0] for x in L if x[1]>=20]
    # shrunk minutes lost in blowouts x how lopsided tonight looks against his average game
    nb,nc=len(blo),len(comp); d=(np.mean(comp)-np.mean(blo)) if nb and nc else 0; d=(d*nb+4*4)/(nb+4)
    f['blow_loss']=d; f['blow_x']=-d*(abs(r.team_spread)-np.mean([x[5] for x in L] or [6]))/10
    f['close_min']=(np.mean(comp) if nc else pm)-pm
    # last five shaped by blowouts / overtime / foul trouble
    f['blow5']=sum(x[1]>=20 for x in l5)/k5-(nb/n); f['blow_last']=float(bool(L) and L[-1][1]>=20)
    f['ot5']=sum(x[4]>0 for x in l5)
    f['foul36']=(s.tot[6]+3*10)/(s.tot[0]+36*10)*36; f['foul_last']=float(bool(L) and L[-1][0][6]>=5 and L[-1][0][0]<pm-3)
    f['foul5']=np.mean([x[0][6]>=5 for x in l5]) if l5 else 0
    f['early_exit']=float(M[-1]<.65*pm); f['exit5']=float((M[-5:]<.65*M.mean()).any())
    f['heavy3']=M[-3:].mean(); f['heavy3_38']=float(M[-3:].mean()>=38); f['min_level']=pm
    d0=pd.Timestamp(r.date).toordinal(); f['min7d']=sum(x[0][0] for x in L[-5:] if d0-pd.Timestamp(x[6]).toordinal()<=7)
    f['rot5']=np.mean(tt['rot'][-5:]) if tt['rot'] else 9.; f['rot_tr']=f['rot5']-(np.mean(tt['rot']) if tt['rot'] else 9.)
    # his own return
    gap=(tt['n']-s.lastteamidx-1) if (s.team==r.team and s.lastteamidx is not None) else 0
    f['gap']=gap; f['back1']=float(gap>=4); f['back1s']=float(1<=gap<=3)
    f['ret_n']=0 if gap>=4 else s.ret; f['back2_4']=float(gap<4 and s.ret<=3); f['back5_8']=float(gap<4 and 4<=s.ret<=7)
    # trade
    tn=s.teamn if s.team==r.team else 0; new=(s.n>tn); f['newteam5']=float(new and tn<5); f['newteam_15']=float(new and 5<=tn<15)
    # availability of each team mate tonight against how often he was there in the games behind the projection
    c5=defaultdict(int)
    for x in l5:
        for j in x[2]: c5[j]+=1
    lastset=L[-1][2] if L else frozenset()
    V=np.zeros(K);Vnew=np.zeros(K);Vold=np.zeros(K);Vback=np.zeros(K);nout=0;outmin=0;outuse=0;pool=0;npool=0;startout=0
    role={}
    mates=[(j,v) for j,v in av.items() if j!=me and isreg(v,S[j])]
    gone=[j for j in s.cnt if j not in av and s.cnt[j]>=.2*n and j in S]
    for j,v in mates:
        w=.5*c5[j]/k5+.5*s.cnt[j]/n; here=j in act; dlt=(0. if here else 1.)-(1-w); q=v*dlt   # + = freed
        V+=q
        if not here:
            nout+=v[0]>=24; outmin+=v[0]; outuse+=v[1]
            if j in lastset: Vnew+=q
            else: Vold+=q
        else:
            pool+=v[0]; npool+=1
            if j not in lastset: Vback+=-q
    G=np.zeros(K)
    for j in gone:
        w=.5*c5[j]/k5+.5*s.cnt[j]/n; v=S[j].avg()
        if isreg(v,S[j]): G+=v*w
    for i,nm in enumerate(['min','use','reb','ast','tpm','pra']):
        f['v_'+nm]=V[i]+G[i]
        f['new_'+nm]=Vnew[i]; f['old_'+nm]=Vold[i]; f['back_'+nm]=Vback[i]
    f['gone_use']=G[1]
    f['nout24']=nout; f['outmin']=outmin; f['outuse']=outuse; f['pool']=pool; f['npool']=npool
    f['x_reb']=(V[2]+G[2])*a[2]/8; f['x_ast']=(V[3]+G[3])*a[3]/6; f['x_use']=(V[1]+G[1])*a[1]/20
    def top(idx,filt=lambda j:True):
        z=[(v[idx],j) for j,v in mates if filt(j)]; return max(z)[1] if z else None
    def dl(j):
        if j is None: return 0.,0.,0.
        w=.5*c5[j]/k5+.5*s.cnt[j]/n; o=j not in act; return (w if o else -(1-w)), float(o and j in lastset), float((not o) and j not in lastset and s.cnt[j]>0)
    for nm,j in (('star',top(5)),('user',top(1)),('handler',top(3)),('big',top(2,lambda j:S[j].pos in('C','PF','F'))),('rebr',top(2)),('shooter',top(4)),('samepos',top(0,lambda j:S[j].pos==S[me].pos))):
        f['d_'+nm],f['n_'+nm],f['b_'+nm]=dl(j)
    # standing on the team tonight
    tp=sorted([pr.get(j,av[j][5] if j in av else 0) for j in act if j!=me],reverse=True)+[0,0,0]
    f['first']=float(r.proj>=tp[0]); f['second']=float(tp[0]>r.proj>=tp[1]); f['gap2']=r.proj-tp[0]; f['help']=sum(tp[:3]); f['mate2']=tp[0]
    # line-up
    me5=frozenset(x for x,b in sts.items() if b); hist=tt['st5']
    f['same5']=sum(x==me5 for x in hist); f['same5_last']=float(bool(hist) and hist[-1]==me5)
    cnt=defaultdict(int)
    for x in hist[-10:]:
        for j in x: cnt[j]+=1
    h=max(len(hist[-10:]),1); f['newst']=sum(cnt[j]<.3*h for j in me5); f['fam']=np.mean([s.cnt[j]/n for j in act if j!=me and isreg(av[j],S[j])] or [1])
    was=np.mean([x[3] for x in l5]) if l5 else 1.; f['st_chg']=float(sts.get(me,True))-was; f['bench']=1-float(sts.get(me,True))
    # own record: average residual in past games when tonight's missing regulars were also missing, shrunk
    O=[j for j,v in mates if j not in act and v[0]>=24]; wo=0.;wn=0
    for j in O[:4]:
        z=[x[2] for x in s.resid if j in x[1]]; wo+=np.sum(np.clip(z,-20,20))/(len(z)+15); wn+=len(z)
    f['wowo']=wo; f['wowo_n']=wn
    star=top(5); z1=[x[2] for x in s.resid if star in x[0]]; z0=[x[2] for x in s.resid if star not in x[0]]
    f['wstar']=(np.sum(np.clip(z1,-20,20))/(len(z1)+20) if star in act else np.sum(np.clip(z0,-20,20))/(len(z0)+20))
    return f

W = {  # feature: mean, spread, PRA per one spread (ridge fit, seasons 2019-2024)
 'v_use': (1.2195, 12.313, 1.2049),
 'v_min': (2.5655, 23.516, -0.78982),
 'd_user': (0.010031, 0.3405, 0.20988),
 'pool': (123.47, 34.755, -0.3128),
 'help': (78.531, 11.893, -0.45791),
 'wowo': (0.64049, 1.5567, 0.4247),
 'wstar': (0.26345, 1.1093, 0.2333),
 'med_min': (0.60648, 1.4039, 0.28379),
 'blow5': (0.0026764, 0.14648, 0.36548),
 'ot5': (0.29671, 0.52968, -0.37656),
 'close_min': (1.1866, 1.5561, 0.23298),
 'sd_min': (4.2245, 1.5597, 0.1389),
 'back1': (0.012303, 0.11024, -0.15225),
 'gap': (0.1223, 0.55189, -0.23694),
 'st_chg': (-0.0017896, 0.10508, 0.3139),
 'bench': (0.03718, 0.1892, -0.35176),
 'pm': (33.372, 2.7325, -0.39657),
 'rot5': (9.0634, 0.58291, -0.31207),
}
SHRINK=.9; CAP=7.; LEAD_K=.10
GR=dict(roster=['v_use','v_min','d_user','pool'],help=['help'],record=['wowo','wstar'],window=['med_min','blow5','close_min','sd_min'],ot=['ot5'],back=['back1','gap'],role=['st_chg','bench'],load=['pm'],rot=['rot5'])
LAB=dict(roster=('regular team-mates out, more of the ball','team-mates back or fuller squad than lately'),help=('few other strong options tonight','shares the ball with strong team-mates'),
 record=('has done well without tonight\'s missing men','has done less with this group'),window=('recent minutes cut short, should bounce back','recent minutes higher than his normal'),ot=('no overtime in recent games','overtime inflated his recent numbers'),
 back=('','first game back after missing games'),role=('moved into the starting five','coming off the bench'),load=('room to play more minutes','already at a very heavy minutes load'),rot=('short rotation','coach uses a wide rotation'))
def main(d,o):
    F=build(d)
    if not len(F): pd.DataFrame(columns=['date','athlete_id','game_id','edge','lead','why']).to_csv(o,index=False);return
    F['gap']=F.gap.clip(upper=4)
    Cn={k:((F[k].fillna(m)-m)/s*c).clip(-6,6) for k,(m,s,c) in W.items()}
    G=pd.DataFrame({g:sum(Cn[k] for k in ks) for g,ks in GR.items()})
    e=(SHRINK*G.sum(axis=1)).clip(-CAP,CAP); why=[]
    for ed,row_ in zip(e.to_numpy(),G.to_numpy()):
        i=int(np.argmax(row_*np.sign(ed))); v=row_[i]; why.append(LAB[G.columns[i]][0 if v>0 else 1] if abs(ed)>=.75 and v*ed>0 and abs(v)>=.4 else '')
    out=F[['date','athlete_id','game_id']].copy();out['edge']=e.round(3);out['lead']=(LEAD_K*e).round(4);out['why']=why
    out.sort_values(['date','game_id','athlete_id']).to_csv(o,index=False)
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
