import json,glob,re,unicodedata,datetime as D,numpy as np,pandas as pd,bisect,collections as C
from concurrent.futures import ProcessPoolExecutor
from scipy.stats import nbinom
S='/tmp/claude-0/s/827694363349/scratchpad/'
nm=lambda s:re.sub(r'\s+',' ',re.sub(r'\b(jr|sr|ii|iii|iv)\b','',re.sub(r'[^\w ]','',unicodedata.normalize('NFKD',s)).lower())).strip()
nm=lambda s:re.sub(r'\s+',' ',re.sub(r'\b(jr|sr|ii|iii|iv)\b','',re.sub(r'[^a-z ]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()))).strip()
mn=lambda s:D.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()/60
imp=lambda a:None if a is None else (-float(a)/(100-float(a)) if float(a)<0 else 100/(100+float(a)))
bands=[-1000,-500,-300,-150,150,250,400,1000]
R=dict(Kalshi=[.986,1.005,1,.998,1.003,.971,.971,.936,.82],DraftKings=[.963,.945,.956,.96,.926,.89,.858,.787,.605],Fanatics=[.946,.933,.932,.932,.933,.911,.866,.779,.632])
def bc(a,b):
    if a is None:return None
    a=float(a);i=next((k for k,x in enumerate(bands) if a<x),8);return min(.995,imp(a)*R[b][i])
def at(path,t,i=1):
    k=bisect.bisect_right([p[0] for p in path],t)-1
    return (path[k][i] if k>=0 else None),(t-path[k][0] if k>=0 else None)
def night(day):
    rows=sum((json.load(open(f)) for f in sorted(glob.glob(f'trk/legs/parlay-legs-{day}-*.json'))),[])
    if not rows:return []
    tip={r['game']:mn(r['tip']) for r in rows};T=min(tip.values())-60;out=[];val={};ref=C.defaultdict(dict);info={}
    for r in rows:
        k=(r['game'],nm(r['name']),r['stat']);info[k[:2]]=(r['player'],r['name'],r['team'],r['opp'])
        if r.get('result') in('won','lost') and r.get('value') is not None:val[k]=r['value']
        elif r.get('result')=='void':val.setdefault(k,'void')
        p=[[a,str(b).replace('+','')] for a,b in (r.get('path') or [])] or ([[0,str(r['odds']).replace('+','')]] if r.get('odds') and mn(r['observedAt'])<=tip[r['game']] else [])
        if p and r['provider'] in('Kalshi','DraftKings'):
            q,_=at(p,T);c,_=at(p,tip[r['game']]);ref[k+(float(r['line']),)][r['provider'][0]+r['side'][0]]=(q,c)
            ctx=r.get('context') or {}
            info[k[:2]+('c',)]=dict(spread=ctx.get('spread'),total=ctx.get('total'),absences=len(ctx.get('absences') or []),avg=None)
    def add(src,k,line,side,price,h1,h4,close,kind,age):
        v=val.get(k);
        if v is None:return
        r=ref.get(k+(line,),{});o='Under' if side=='Over' else 'Over';s=side[0]
        ko,ku,dk,du=(r.get(x,(None,None)) for x in('K'+s,'K'+o[0],'D'+s,'D'+o[0]))
        def fair(i):
            c=[x for x in(bc(ko[i],'Kalshi'),bc(dk[i],'DraftKings')) if x is not None];return np.mean(c) if c else None
        def mid(i):
            a,b=imp(ko[i]),imp(ku[i]);return (a+1-b)/2 if a and b and -.02<=a+b-1<=.04 else None
        i=info[k[:2]];c=info.get(k[:2]+('c',),{})
        out.append(dict(date=day,last_quote=int(day<'2026-12-10'),game=k[0],athlete_id=i[0],name=i[1],team=i[2],opp=i[3],stat=k[2],side=side,line=line,src=src,kind=kind,price=price,price_1h_older=h1,price_4h_older=h4,price_close=close,price_age_min=age,
            own_chance=bc(price,src),fair=fair(0),kalshi_mid=mid(0),fair_close=fair(1),kalshi_mid_close=mid(1),kalshi=ko[0],dk=dk[0],tip_min=tip[k[0]],read_min=T,team_spread=c.get('spread'),total=c.get('total'),value=None if v=='void' else v,void=int(v=='void'),won=0 if v=='void' else int(v>line if side=='Over' else v<line)))
    for k,r in ref.items():
        for src in('Kalshi','DraftKings'):
            for s in('Over','Under'):
                q=r.get(src[0]+s[0])
                if q and q[0] is not None:add(src,k[:3],k[3],s,float(q[0]),None,None,q[1] and float(q[1]),'',None)
    try:fan=json.load(open(f'trk/fanatics-nba-props-{day}.json'))
    except Exception:fan=[]
    M=dict(points='Points',rebounds='Rebounds',assists='Assists',threes='Threes');new=C.defaultdict(lambda:-1)
    for o in fan:
        l=[p[0] for p in o['path'] if p[0]<=T];o['last']=l[-1] if l else -1;kk=(o['game'],o['player'],o['market']);new[kk]=max(new[kk],o['last'])
    for o in fan:
        if o['market'] not in M or o['last']<0 or o['last']<new[(o['game'],o['player'],o['market'])]-90:continue
        ln=o['line']-.5 if o['kind']=='milestone' else o['line'];k=(o['game'],nm(o['player']),M[o['market']])
        if ln%1!=.5 or k[:2] not in info:continue
        for side,i in(('Over',1),('Under',2)):
            p,age=at(o['path'],T,i)
            if p is None:continue
            add('Fanatics',k,float(ln),side,float(p),at(o['path'],T-60,i)[0],at(o['path'],T-240,i)[0],at(o['path'],tip[k[0]],i)[0],o['kind'],age)
    return out
if __name__=='__main__':
    days=sorted({re.search(r'(\d{4}-\d\d-\d\d)',f)[1] for f in glob.glob('trk/legs/parlay-legs-2*.json')});days=[d for d in days if d<='2026-12-29']
    with ProcessPoolExecutor(4) as x:L=pd.DataFrame(sum(x.map(night,days),[]))
    K=dict(Points='pts',Rebounds='reb',Assists='ast',Threes='tpm');L['s']=L.stat.map(K)
    I={'game_id':str,'athlete_id':str};b=pd.read_csv(S+'st/out/all-full.csv',dtype=I);b=b[(b.date>='2026-11-01')&b.stat.isin(['pts','reb','ast','tpm','pra'])]
    w=b.pivot_table(index=['game_id','athlete_id'],columns='stat',values='boost').add_prefix('lean_').reset_index()
    r=pd.read_csv(S+'st/full/rows.csv',dtype=I);r=r[r.date>='2026-11-01'];cols=['proj_min','rest','home','regulars_out']+['base_'+s for s in('pts','reb','ast','tpm','pra')]
    w=w.merge(r[['game_id','athlete_id']+cols],on=['game_id','athlete_id'],how='outer')
    L=L.merge(w,left_on=['game','athlete_id'],right_on=['game_id','athlete_id'],how='left').drop(columns='game_id')
    L['lean']=sum((L['lean_'+s].where(L.s==s,0).fillna(0) for s in K.values()),0).where(L['base_pts'].notna())
    P=json.load(open(S+'st/params.json'));base=sum((L['base_'+s].where(L.s==s,0).fillna(0) for s in K.values()),0).where(L['base_pts'].notna())
    sg=L.s.map(lambda s:P[s]['c0']);sl=L.s.map(lambda s:P[s]['c1'])
    for n,m in(('model_plain',base),('model_lean',base*np.exp(L.lean))):
        z=np.exp(sg+sl*np.log(m));o=nbinom.sf(np.floor(L.line),z,z/(z+m));L[n]=np.where(L.side=='Over',o,1-o)
    for name,sel in(('find',L.date<='2026-12-20'),('held',L.date>'2026-12-20')):L[sel].round(5).to_csv(f'{name}/legs.csv.gz',index=False)
    print(L.groupby(['src',L.date>'2026-12-20']).agg(n=('won','size'),nights=('date','nunique'),void=('void','mean'),won=('won','mean'),own=('own_chance','mean'),lean=('lean',lambda x:x.notna().mean()),fair=('fair',lambda x:x.notna().mean())))
    p=pd.read_csv(S+'st/full/players.csv',dtype=str,nrows=2);print(list(p.columns))
