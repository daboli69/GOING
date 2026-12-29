"""python3 predict.py DATA_DIR OUT.csv   NBA over/under from the closing line and the schedule only (approach C).
Weights are fitted on seasons <= FIT_MAX (2024) only and cached in model.pkl beside this file (refitted if missing or unreadable).
Rows for seasons <= 2024 are therefore IN-SAMPLE. players.csv is not used. OU_FIT_MAX / OU_MODEL override the season and cache for tests."""
import sys,os,json
os.environ.setdefault('OMP_NUM_THREADS','2'); os.environ.setdefault('OPENBLAS_NUM_THREADS','2')
import numpy as np, pandas as pd
from collections import defaultdict, deque
# lat, lon, utc offset (standard)
C=dict(ATL=(33.76,-84.4,-5),BKN=(40.68,-73.97,-5),BOS=(42.37,-71.06,-5),CHA=(35.23,-80.84,-5),CHI=(41.88,-87.67,-6),CLE=(41.5,-81.69,-5),
DAL=(32.79,-96.81,-6),DEN=(39.75,-105.0,-7),DET=(42.34,-83.05,-5),GS=(37.77,-122.39,-8),HOU=(29.75,-95.36,-6),IND=(39.76,-86.16,-5),
LAC=(34.04,-118.27,-8),LAL=(34.04,-118.27,-8),MEM=(35.14,-90.05,-6),MIA=(25.78,-80.19,-5),MIL=(43.05,-87.92,-6),MIN=(44.98,-93.28,-6),
NO=(29.95,-90.08,-6),NY=(40.75,-73.99,-5),OKC=(35.46,-97.52,-6),ORL=(28.54,-81.38,-5),PHI=(39.9,-75.17,-5),PHX=(33.45,-112.07,-7),
POR=(45.53,-122.67,-8),SA=(29.43,-98.44,-6),SAC=(38.58,-121.5,-8),TOR=(43.64,-79.38,-5),UTAH=(40.77,-111.9,-7),WSH=(38.9,-77.02,-5))
def city(t,s): return (27.94,-82.45,-5) if (t=='TOR' and s==2021) else C.get(t,(39.,-95.,-6))
def km(a,b):
    p=np.radians([a[0],a[1],b[0],b[1]]);h=np.sin((p[2]-p[0])/2)**2+np.cos(p[0])*np.cos(p[2])*np.sin((p[3]-p[1])/2)**2
    return 12742*np.arcsin(np.sqrt(h))
def m(x,n=None,d=np.nan):
    x=list(x); x=x[-n:] if n else x
    return float(np.mean(x)) if x else d
def build(g):
    """One pass over dates. A date's rows are all computed before any of its results are stored."""
    g=g.copy(); g['date']=pd.to_datetime(g['date']); g=g.sort_values(['date','game_id'],kind='stable')
    out=[]; season=None; venue=defaultdict(lambda:[0.,0]); lastavg=None
    for d,day in g.groupby('date',sort=True):
        s=int(day.season.iloc[0])
        if s!=season:
            if season is not None and lines: lastavg=np.mean(lines)
            season=s; H=defaultdict(list); meet=defaultdict(list); lines=[]; lg=[]; d0=d; R=defaultdict(float)
        L=m(lines,150)
        near={k:[r for dd,r,_ in lg if (d-dd).days<=k] for k in (7,14,30)}; lgr=near.get; recent=[t for dd,_,t in lg if (d-dd).days<=14]
        for x in day.itertuples():
            f=dict(game_id=x.game_id,season=s,date=d,home=x.home,away=x.away)
            tc,sp=x.total_close,x.home_spread_close
            f.update(tc=tc,sp=sp,absp=abs(sp),imp_h=(tc-sp)/2,imp_a=(tc+sp)/2,day=(d-d0).days,month=d.month,dow=d.dayofweek,ng=len(day))
            f['tc_lg']=tc-L; f['tc_prev']=tc-lastavg if lastavg else np.nan; f['lg_line_chg']=m(lines,60)-m(lines) if len(lines)>=120 else np.nan
            for k in (7,14,30):
                z=lgr(k); f[f'lgres{k}']=np.sum(z)/(len(z)+30) if z else np.nan
            z=[r for _,r,_ in lg]; f['lgres_sea']=np.sum(z)/(len(z)+30) if z else np.nan
            f['tc_lgact']=tc-m(recent)
            f['line_dev_pw']=tc-L-R[x.home]-R[x.away]
            t={}
            for k,tm in (('h',x.home),('a',x.away)):
                h=H[tm]; q={}
                q['n']=len(h)
                q['res3']=m([e['r'] for e in h],3); q['res5']=m([e['r'] for e in h],5); q['res10']=m([e['r'] for e in h],10); q['ressea']=np.sum([e['r'] for e in h])/(len(h)+10)
                q['ln3']=m([e['tc'] for e in h],3); q['ln10']=m([e['tc'] for e in h],10); q['act5']=m([e['t'] for e in h],5); q['act10']=m([e['t'] for e in h],10)
                o=[np.sign(e['r']) for e in h if e['r']!=0]; q['ov']=(sum(v>0 for v in o)+5)/(len(o)+10)
                st=0
                for v in o[::-1]:
                    if st==0 or np.sign(st)==v: st+=v
                    else: break
                q['streak']=st
                if h:
                    e=h[-1]; q['rest']=min((d-e['d']).days-1,6); here=city(x.home,s); q['km']=km(e['c'],here); q['tz']=here[2]-e['c'][2]
                    q['marg']=e['m']; q['ot']=float(e['ot']>0); q['lastr']=e['r']; q['lastt']=e['t']-L
                    q['in4']=1+sum((d-e['d']).days<=3 for e in h[-5:]); q['in6']=1+sum((d-e['d']).days<=5 for e in h[-6:]); q['in7']=1+sum((d-e['d']).days<=6 for e in h[-7:])
                    q['km7']=q['km']+sum(e['k'] for e in h[-6:] if (d-e['d']).days<=6)
                    n=0
                    for e in h[::-1]:
                        if e['home']!=(k=='h'): break
                        n+=1
                    q['trip']=n
                    q['tzhome']=here[2]-city(tm,s)[2]
                else: q.update(dict.fromkeys(['rest','km','tz','marg','ot','lastr','lastt','in4','in6','in7','km7','trip','tzhome'],np.nan))
                t[k]=q; f.update({f'{k}_{a}':b for a,b in q.items()})
            a,b=t['h'],t['a']
            for c in ('res3','res5','res10','ressea','ov','streak','ln3','ln10','act5','act10'): f['s_'+c]=(a[c]+b[c])/2
            for c in ('ln3','ln10','act5','act10'): f['d_'+c]=tc-f['s_'+c]
            f['minrest']=min(a['rest'],b['rest']); f['b2b']=(a['rest']==0)*1+(b['rest']==0)*1; f['restdiff']=a['rest']-b['rest']; f['sumrest']=a['rest']+b['rest']
            mt=meet[frozenset((x.home,x.away))]; f['meetn']=len(mt)
            f['m_days']=(d-mt[-1][0]).days if mt else np.nan; f['m_res']=mt[-1][1] if mt else np.nan; f['m_line']=tc-mt[-1][2] if mt else np.nan; f['m_mres']=np.sum([z[1] for z in mt])/(len(mt)+2) if mt else np.nan
            v=venue[x.home]; f['ven']=v[0]/(v[1]+80); f['alt']=float(x.home in('DEN','UTAH')); f['den']=float(x.home=='DEN')
            out.append(f)
        # results stored only after the whole date is done
        upd=defaultdict(list)
        for x in day.itertuples():
            tot=x.home_score+x.away_score; r=float(np.clip(tot-x.total_close,-45,45)); here=city(x.home,s)
            meet[frozenset((x.home,x.away))].append((d,r,x.total_close)); lines.append(x.total_close); lg.append((d,r,tot)); venue[x.home][0]+=r; venue[x.home][1]+=1
            for tm,ho,mg in ((x.home,1,x.home_score-x.away_score),(x.away,0,x.away_score-x.home_score)):
                k=km(H[tm][-1]['c'],here) if H[tm] else 0.
                H[tm].append(dict(d=d,r=r,tc=x.total_close,t=tot,m=mg,ot=x.overtimes,home=bool(ho),c=here,k=k))
            LL=m(lines,150); e=x.total_close-LL-R[x.home]-R[x.away]; upd[x.home].append(e); upd[x.away].append(e)
        for tm,e in upd.items(): R[tm]+=.15*np.mean(e)
    return pd.DataFrame(out)

FIT_MAX=min(int(os.environ.get('OU_FIT_MAX',2024)),2024)
drop={'game_id','season','date','home','away','month','dow','h_n','a_n','den'}
CORE=['tc_lg', 'absp', 'imp_a', 'imp_h', 'day', 's_ov', 's_ressea', 's_res5', 'lgres14', 'lgres30', 'd_ln10', 'd_act10', 'line_dev_pw', 'b2b', 'h_in4', 'a_in4', 'a_km', 'm_line', 'm_res', 'h_marg', 'a_marg', 'ng', 'ven', 'alt', 'tc_prev']
SPREAD=['absp','absp2','tc_lg','day','late','spxtot','latespr']
CAL=(-0.0193,0.0963)   # p_over = 1/(1+exp(-(a+b*edge))), from walk-forward 2020-24
THR0=1.498                # 80th percentile of |edge| in walk-forward 2020-24, used until 300 new games are judged
FRAC,WIN,CAP=.20,600,.40
def extra(f):
    ALL=[c for c in f if c not in drop]
    for c in range(7): f[f'dow{c}']=(f.dow==c)*1.
    ALL+=[f'dow{c}' for c in range(7)]
    f['absp2']=(f.absp-9).clip(lower=0);f['late']=(f.day-140).clip(lower=0);f['spxtot']=f.absp*f.tc_lg/10;f['latespr']=f.late*f.absp/10
    return ALL
def grow(tree,X):
    at=np.zeros(len(X),int); val=np.zeros(len(X)); live=np.ones(len(X),bool)
    while live.any():
        for k in np.unique(at[live]):
            n=tree[k]; q=np.flatnonzero(live&(at==k))
            if n[5] is not None: val[q]=n[5]; live[q]=False; continue
            x=X[q,n[0]]; left=np.where(np.isnan(x),bool(n[2]),x<=n[1]); at[q]=np.where(left,n[3],n[4])
    return val
def pred(M,f):
    o=[]
    for z in M:
        a=f[z['cols']]
        if z['kind']=='ridge': o.append(((a.fillna(dict(zip(z['cols'],z['fill'])))-z['mean'])/z['sd']).clip(-3,3).values@np.array(z['w'])+z['c'])
        else:
            X=a.values.astype(float); o.append(np.mean([m['base']+sum(grow(t,X) for t in m['trees']) for m in z['models']],0))
    return np.mean(o,0)
def main(src,out,only=None):
    # `only`: judge just these games (tonight's); the rest are read for the running records
    g=pd.read_csv(os.path.join(src,'games.csv')); f=build(g); ALL=extra(f)
    ok=((f.h_n>=5)&(f.a_n>=5)).values
    if only is not None: ok=ok&f.game_id.astype(str).isin(only).values
    M=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'schedule-model.json')))   # frozen, fitted on 2019-2024
    e=np.zeros(len(f))
    if ok.any(): e[ok]=pred(M,f[ok])
    p=np.where(ok,1/(1+np.exp(-(CAL[0]+CAL[1]*e))),.5)
    bet=np.zeros(len(f),int); d=f.date.values; sea=f.season.values; new=sea>FIT_MAX; cnt=defaultdict(int); seen=defaultdict(int); hist={False:[],True:[]}
    for _,k in f.groupby('date',sort=True).indices.items():
        s=sea[k[0]]; h=hist[new[k[0]]][-WIN:]; thr=np.quantile(h,1-FRAC) if len(h)>=300 else THR0; seen[s]+=len(k)
        for i in sorted(k,key=lambda i:-abs(e[i])):
            if ok[i] and abs(e[i])>=thr and (p[i]>.5)==(e[i]>0) and cnt[s]+1<=CAP*seen[s]: bet[i]=1; cnt[s]+=1
        hist[new[k[0]]]+=[abs(e[i]) for i in k if ok[i]]
    pd.DataFrame(dict(game_id=f.game_id,edge=e.round(4),p_over=p.round(5),bet=bet)).to_csv(out,index=False)
if __name__=='__main__': main(sys.argv[1],sys.argv[2])
