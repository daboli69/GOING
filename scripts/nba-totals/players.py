"""NBA totals, approach B "Players". python3 predict.py DATA_DIR OUT.csv
Weights below were fitted on seasons 2019-2024 only (so output for those seasons is in-sample).
Pregame player features. Everything for date D is computed before D's results are added.
Of day D itself only: schedule, spread, total, who has minutes > 0, starter flag."""
import numpy as np, pandas as pd
import sys
from collections import defaultdict, deque
ST=['points','field_goals_attempted','three_point_field_goals_attempted','free_throws_attempted','turnovers','assists',
    'rebounds','offensive_rebounds','steals','blocks']
PTS,FGA,TPA,FTA,TOV,AST,REB,ORB,STL,BLK=range(10)
PRI=np.array([.46,.37,.14,.09,.055,.10,.18,.042,.032,.020])   # league per-minute rates (2019)
REG=20.0   # a "regular": projected minutes >= 20. Fringe men are treated the same whether or not they appear (their appearance can reveal the result)

class P:
    __slots__=('m','w','r','team','gp','lastg','last','inR','inN','pos','name','fR')
    def __init__(s): s.m=0.;s.w=0.;s.r=PRI*150;s.team=None;s.gp=0;s.lastg=-1;s.last=None;s.inR=0.;s.inN=0.;s.pos='';s.name='';s.fR=0.
class T:
    def __init__(s):
        s.n=0;s.season=None;s.pl=set();s.hist=deque(maxlen=10);s.start=None;s.fives=defaultdict(int)
        s.close=deque(maxlen=10);s.allowed=deque(maxlen=15);s.rall=deque(maxlen=82);s.res=deque(maxlen=82);s.scored=deque(maxlen=15);s.lastdate=None

def load(d):
    g=pd.read_csv(f'{d}/games.csv',dtype={'game_id':str}); p=pd.read_csv(f'{d}/players.csv',dtype=str)
    g['total_close']=pd.to_numeric(g.total_close,errors='coerce'); g['home_spread_close']=pd.to_numeric(g.home_spread_close,errors='coerce')
    for c in ST+['minutes']: p[c]=pd.to_numeric(p[c],errors='coerce').fillna(0.)
    p['starter']=p.starter.astype(str).str.lower().eq('true')
    return g.sort_values(['date','game_id'],kind='stable').reset_index(drop=True),p

def build(d,pre=None):
    # `pre`: {(game,team): [(player, position, minutes, starter, 0)]} who is expected to play, for games without a box score
    pre=pre or {}; g,p=load(d); p=p[p.minutes>0]
    X=p[ST].to_numpy(float); rows=defaultdict(list)
    for i,(gid,t,a,pos,mi,s) in enumerate(zip(p.game_id,p.team_abbreviation,p.athlete_id,p.athlete_position_abbreviation,p.minutes,p.starter)):
        rows[(gid,t)].append((a,pos,mi,s,i))
    pl=defaultdict(P); tm=defaultdict(T); out=[]
    rec=list(g.itertuples(index=False)); k=0
    while k<len(rec):
        j=k
        while j<len(rec) and rec[j].date==rec[k].date: j+=1
        day=rec[k:j]; k=j; cache={}
        for r in day:
            f={'game_id':r.game_id}
            tt=[side(tm[t],pl,pre.get((r.game_id,t),rows.get((r.game_id,t),[])),r,t,cache) for t in (r.home,r.away)]
            for key in tt[0]:
                if key[0]=='_': continue
                f[key]=tt[0][key]+tt[1][key]
            h,a=tt
            # points missing against the opponent's missing rim protection etc.
            f['both_top_out']=float(h['top_out']>0 and a['top_out']>0)
            f['min_games']=min(h['_n'],a['_n']); f['abs_spread']=abs(r.home_spread_close)
            fav,dog=(h,a) if r.home_spread_close<0 else (a,h)
            f['fav_minus_dog_out_pts']=fav['out_pts']-dog['out_pts']
            ch=tm[r.home];ca=tm[r.away]
            f['line_vs_recent']=r.total_close-(np.mean(ch.close)+np.mean(ca.close))/2 if ch.close and ca.close else 0.
            opp=(np.mean(ch.allowed)+np.mean(ca.allowed)) if ch.allowed and ca.allowed else r.total_close
            f['player_total_vs_line']=h['proj_pts']+a['proj_pts']-r.total_close
            f['player_opp_total_vs_line']=(h['proj_pts']+a['proj_pts']+opp)/2-r.total_close
            f['pra_vs_line']=(h['top5_pra']+a['top5_pra'])-r.total_close*.93
            out.append(f)
        for r in day:   # only now learn from the day's results
            res=np.clip(r.home_score+r.away_score-r.total_close,-35,35)
            for t,pts,al in ((r.home,r.home_score,r.away_score),(r.away,r.away_score,r.home_score)):
                T_=tm[t]; box=rows.get((r.game_id,t),[])
                upd(T_,pl,box,X,r,t,res,pts,al,cache.get((r.game_id,t)))
    F=pd.DataFrame(out); return g.merge(F,on='game_id')

def side(T_,pl,box,r,t,cache):
    if T_.season!=r.season: # new season: keep player skill, forget team run
        T_.__init__(); T_.season=r.season
    on={b[0] for b in box}; st=frozenset(b[0] for b in box if b[3])
    act=[];outs=[]
    for a in sorted(T_.pl|on):
        q=pl[a]
        if a in on:
            # deep-bench / unknown player who appeared: weight by his projection only, same as if he had not appeared
            if q.m>=REG or a in st: act.append((a,max(q.m,15. if a in st else 0.)))
            elif a in T_.pl: act.append((a,q.m*.8))
        elif q.team==t:
            if q.m>=REG and q.gp>=5: outs.append(a)
            elif q.m<REG and a in T_.pl: act.append((a,q.m*.8))
    rate=lambda a: pl[a].r/ (pl[a].w+150)
    tot=sum(m for _,m in act); 
    v=np.zeros(10)
    for a,m in act: v+=rate(a)*m
    # stretch available minutes to 240; missing minutes filled 70% by present men, rest by replacement players
    if tot>0:
        need=240-tot
        v= v*(1+.7*need/tot)+PRI*.9*.3*need if need>0 else v*240/tot
    else: v=PRI*240
    f={'_n':T_.n}
    f['proj_pts']=v[PTS]; f['proj_poss_use']=v[FGA]+.44*v[FTA]+v[TOV]-v[ORB]
    base=np.mean(T_.hist,axis=0) if T_.hist else v
    dv=v-base
    for nm,i in (('pts',PTS),('tpa',TPA),('fta',FTA),('ast',AST),('blk',BLK),('stl',STL),('reb',REB),('tov',TOV)): f['chg_'+nm]=dv[i]
    f['chg_eff']=(v[PTS]/(v[FGA]+.44*v[FTA]+v[TOV])-base[PTS]/(base[FGA]+.44*base[FTA]+base[TOV]))*100
    o={x:0. for x in 'n_out out_min out_pts out_use out_ast out_blk out_stl out_big out_guard out_tpa new_out_n new_out_pts new_out_blk long_out_pts long_out_n onoff_total out_lowuse_min'.split()}
    for a in outs:
        q=pl[a]; x=rate(a)*q.m; miss=T_.n-q.lastg
        o['n_out']+=1;o['out_min']+=q.m;o['out_pts']+=x[PTS];o['out_ast']+=x[AST];o['out_blk']+=x[BLK];o['out_stl']+=x[STL];o['out_tpa']+=x[TPA]
        use=(x[FGA]+.44*x[FTA]+x[TOV])/q.m; o['out_use']+=(use-.46)*q.m
        if use<.42: o['out_lowuse_min']+=q.m
        if q.pos=='C': o['out_big']+=q.m
        if q.pos in('PG',): o['out_guard']+=q.m
        if miss<=0: o['new_out_n']+=1;o['new_out_pts']+=x[PTS];o['new_out_blk']+=x[BLK]
        elif miss>=5: o['long_out_n']+=1;o['long_out_pts']+=x[PTS]
        # games without him against games with him: result minus the line
        nt=len(T_.res); nin=q.inN; nout=max(nt-nin,0); sout=sum(T_.res)-q.inR
        o['onoff_total']+=(sout-(q.inR/nin if nin else 0)*nout)/(nout+20) if nin else 0
    f.update(o)
    f['ret_n']=f['ret_pts']=f['ret_blk']=f['hist_ou']=f['form_ou']=0.
    for a,m in act:
        q=pl[a]
        if a in on and q.team==t and q.m>=20 and q.gp>=5 and T_.n-q.lastg>=3:
            x=rate(a)*q.m; f['ret_n']+=1;f['ret_pts']+=x[PTS];f['ret_blk']+=x[BLK]
        f['hist_ou']+=m/240*q.inR/(q.inN+25); f['form_ou']+=m/240*q.fR
    order=sorted(outs+[a for a,m in act if pl[a].m>=REG],key=lambda a:-(rate(a)[PTS]*pl[a].m))
    f['top_out']=float(bool(order) and order[0] in outs)
    f['top2_out']=float(sum(a in outs for a in order[:2])==2)
    f['n_reg_avail']=float(sum(1 for a,m in act if pl[a].m>=REG and a in on))
    ms=sorted((m for _,m in act),reverse=True); f['top5_min']=sum(ms[:5])
    pra=sorted(((rate(a)[PTS]+rate(a)[REB]+rate(a)[AST])*m for a,m in act),reverse=True); f['top3_pra']=sum(pra[:3]);f['top5_pra']=sum(pra[:5])
    f['new_starters']=float(len(st-T_.start)) if T_.start and st else 0.
    f['five_games']=min(T_.fives.get(st,0),15)/15.; f['five_new']=float(T_.fives.get(st,0)==0)
    f['newcomer_min']=sum(m for a,m in act if a in on and pl[a].team!=t and pl[a].m>=REG)
    cache[(r.game_id,t)]=v
    return f

def upd(T_,pl,box,X,r,t,res,pts,al,v):
    tot=sum(b[2] for b in box) or 240; sc=240/tot; T_.n+=1
    for a,pos,mi,s,i in box:
        q=pl[a]; m=mi*sc
        if q.team!=t or q.last!=r.season: q.gp=0;q.inR=0.;q.inN=0.
        if q.team and q.team!=t: tm_old=None
        al_=.12 if q.m else 1.
        q.m+=al_*(m-q.m); q.r=.985*q.r+X[i]+.015*PRI*150; q.w=.985*q.w+mi; q.pos=pos
        q.team=t;q.last=r.season;q.gp+=1;q.lastg=T_.n;q.inR+=res;q.inN+=1;q.fR+=.12*(res-q.fR);T_.pl.add(a)
    T_.pl={a for a in T_.pl if pl[a].team==t}
    if v is not None: T_.hist.append(v)
    st=frozenset(b[0] for b in box if b[3]); T_.start=st; T_.fives[st]+=1
    T_.close.append(r.total_close);T_.allowed.append(al);T_.scored.append(pts);T_.res.append(res)

W={'f': ['chg_tpa', 'chg_blk', 'chg_stl', 'chg_reb', 'chg_eff', 'n_out', 'out_min', 'out_pts', 'out_ast', 'out_blk', 'out_stl', 'out_tpa', 'new_out_n', 'new_out_pts', 'new_out_blk', 'out_lowuse_min', 'top2_out', 'n_reg_avail', 'top5_min', 'top5_pra', 'new_starters', 'five_new', 'abs_spread', 'fav_minus_dog_out_pts'], 'mu': [-0.062412, -0.015354, -0.009821, -0.1114, -0.052487, 3.292909, 92.101868, 45.720888, 10.340336, 1.865379, 2.993858, 13.315797, 0.8277, 12.124542, 0.48338, 29.385681, 0.115308, 12.735586, 298.50117, 241.483705, 1.281809, 0.569417, 6.160205, -10.486283], 'sd': [2.381655, 0.545635, 0.40603, 2.703638, 1.449827, 2.228167, 63.658337, 32.37171, 7.611338, 1.440253, 2.09774, 9.888903, 1.05686, 16.384564, 0.728707, 29.453384, 0.342452, 1.882726, 16.990986, 23.374733, 1.191077, 0.638182, 3.77634, 26.73634], 'b': [0.591297, -0.189073, -0.493346, 0.036991, -0.246623, -0.371504, 0.32927, -0.807207, -0.657664, 0.479979, 0.167573, 0.941322, 0.146887, -0.025322, 0.495067, -0.041601, 0.048185, -0.249335, -0.307398, 0.259304, 0.345356, -0.313654, 0.734418, 0.005474], 'c': 0.569997, 'thr': 1.607091, 'a': 0.018563, 's': 0.048866}
SHRINK=.55  # raw score overstates the edge about twofold in walk-forward tests

def main(src,dst,pre=None):
    d=build(src,pre).sort_values(['date','game_id'],kind='stable').reset_index(drop=True)
    X=((d[W['f']].to_numpy(float)-np.array(W['mu']))/np.array(W['sd'])).clip(-4,4)
    raw=W['c']+X@np.array(W['b']); ok=(d.min_games>=10).to_numpy()&d.total_close.notna().to_numpy()&np.isfinite(raw)
    raw=np.where(ok,raw,0.); p=np.where(ok,1/(1+np.exp(-(W['a']+W['s']*raw))),.5)
    want=ok&(np.abs(raw)>=W['thr']); bet=np.zeros(len(d),int); seen=defaultdict(int); used=defaultdict(int)
    # running cap: never more than 40% of the season's games so far, strongest first within a day
    for (s,_),ix in d.groupby(['season','date'],sort=True).indices.items():
        seen[s]+=len(ix)
        for i in sorted(ix,key=lambda i:(-abs(raw[i]),d.game_id[i])):
            if want[i] and used[s]+1<=.4*seen[s]: bet[i]=1;used[s]+=1
    pd.DataFrame(dict(game_id=d.game_id,edge=(raw*SHRINK).round(3),p_over=p.round(4),bet=bet)).to_csv(dst,index=False)
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
