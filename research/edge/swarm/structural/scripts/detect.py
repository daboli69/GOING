# Detect structural locks from one-minute candle quote states. Outcome-free. Run: python3 -I detect.py
import json,re,sys,collections,math,os
LIVE=os.environ.get('LIVE')=='1'
SUF='_live' if LIVE else ''
import numpy as np
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/structural/'
cand=json.load(open(S+'candles.json'))
cand.update(json.load(open(S+'candles2.json')))
lst={x['t']:x for x in json.load(open(S+'list.json'))}
import glob
meta={}
for f in glob.glob(S+'raw/markets-*.json'):
    s=f.split('markets-')[1][:-5]
    for m in json.load(open(f)):
        m['series']=s;meta[m['t']]=m
DUR={'NBA':140,'NHL':160,'NFL':200,'NCAAMB':125}
def fee(c):  # cents -> cents, c may be array
    return np.ceil(7.0*c*(100-c)/10000.0-1e-9)
def sport(s): return re.match(r'KX(NBA|NHL|NFL|NCAAMB)',s).group(1)
# per ticker arrays
arr={}
for t,c in cand.items():
    if not c: continue
    a=np.array([[x[0],x[1] if x[1] is not None else -1,x[2] if x[2] is not None else -1,x[3]] for x in c],dtype=np.int64)
    arr[t]=a
def state(t,T):
    """bid, ask, updated flag at minute-end timestamps T (array)."""
    a=arr.get(t)
    n=len(T)
    if a is None: return np.full(n,np.nan),np.full(n,np.nan),np.zeros(n,bool)
    idx=np.searchsorted(a[:,0],T,side='right')-1
    ok=idx>=0
    ii=np.where(ok,idx,0)
    b=np.where(ok,a[ii,1],-1).astype(float);k=np.where(ok,a[ii,2],-1).astype(float)
    b[b<0]=np.nan;k[k<0]=np.nan
    upd=np.isin(T,a[:,0])
    return b,k,upd
games=collections.defaultdict(list)
for t,m in meta.items():
    if t not in lst: continue
    sp=sport(m['series']);games[(sp,m['e'].split('-',1)[1])].append(m)
def tip_cutoff(sp,ms):
    end=lst[ms[0]['t']]['end'];h=lst[ms[0]['t']]['h']
    start=end-h*3600
    gm=[m for m in ms if m['series']==f'KX{sp}GAME']
    fallback=end-DUR[sp]*60-300
    if not gm: return fallback,'fallback'
    best=max(gm,key=lambda m:arr[m['t']][:,3].sum() if m['t'] in arr else -1)
    if best['t'] not in arr: return fallback,'fallback'
    W=h*60;T=start+60*np.arange(1,W+1)
    b,k,_=state(best['t'],T)
    mid=(b+k)/2
    a=arr[best['t']];vol=np.zeros(W)
    for ts,_,_,v in a:
        j=int((ts-start)//60)-1
        if 0<=j<W:vol[j]+=v
    cv=np.cumsum(vol)
    for m in range(90,W):
        prev=mid[m-60:m]
        if np.all(np.isnan(prev)) or np.isnan(mid[m]):continue
        med=np.nanmedian(prev)
        v5=cv[m]-(cv[m-5] if m>=5 else 0)
        if abs(mid[m]-med)>=3 and v5>=3000:
            return start+60*(m+1)-300,'detected'
    return fallback,'fallback'
recs=[]  # dicts
DIAG=collections.defaultdict(lambda:collections.Counter())
BEST=collections.defaultdict(lambda:-999.0)

def add(test,struct,sp,game,series,T,prof,ids,upd,bidsum=None,extra=None):
    """prof array over T (cents), ids description; record positive."""
    pos=np.where(prof>0)[0]
    for i in pos:
        recs.append(dict(test=test,struct=struct,sport=sp,game=game,series=series,ts=int(T[i]),profit=float(prof[i]),legs=ids,upd=bool(upd[i]),extra=extra))
PROPS={'NBA':['PTS','REB','AST','3PT'],'NHL':['PTS'],'NFL':['RECYDS','RSHYDS','PASSYDS']}
LINES={'NBA':['SPREAD','TOTAL','TEAMTOTAL','1HSPREAD','1HTOTAL'],'NHL':['SPREAD','TOTAL','TEAMTOTAL'],'NFL':['SPREAD','TOTAL','TEAMTOTAL','1HSPREAD','1HTOTAL'],'NCAAMB':['SPREAD','TOTAL','TEAMTOTAL','1HSPREAD','1HTOTAL']}
TESTNO={('NBA','prop'):'T1',('NHL','prop'):'T2',('NFL','prop'):'T3',('NBA','line'):'T4',('NHL','line'):'T5',('NFL','line'):'T6',('NCAAMB','line'):'T7'}
meta_g={}
def ladder_pairs(test,struct,sp,game,series,items,T,Bm,Am,Um):
    """items sorted by strike; Bm,Am,Um shape (T,K). pairs L<H: buy YES_L at ask_L, NO_H (sell bid_H)."""
    K=len(items)
    if K<2:return
    bidH=Bm[:,None,:];askL=Am[:,:,None]
    with np.errstate(invalid='ignore'):
        prof=bidH-askL-fee(askL)-fee(bidH)
        valid=(bidH>=1)&(askL<=99)&(prof>0)
    tri=np.triu(np.ones((K,K),bool),1)[None]
    with np.errstate(invalid='ignore'):
        gross=bidH-askL
        gv=(bidH>=1)&(askL<=99)&tri
        DIAG[(test,struct)]['pair_minutes']+=int(gv.sum())
        DIAG[(test,struct)]['gross_gt0']+=int((gv&(gross>0)).sum())
        DIAG[(test,struct)]['gross_eq0']+=int((gv&(gross==0)).sum())
        DIAG[(test,struct)]['gross_ge_-2']+=int((gv&(gross>=-2)).sum())
        if gv.any():BEST[(test,struct)]=max(BEST[(test,struct)],float(np.nanmax(np.where(gv,gross,-999))))
    valid&=tri
    ti,li,hi=np.where(valid)
    for t,l,h in zip(ti,li,hi):
        recs.append(dict(test=test,struct=struct,sport=sp,game=game,series=series,ts=int(T[t]),profit=float(prof[t,l,h]),legs=[items[l][1],items[h][1]],upd=bool(Um[t,l]|Um[t,h]),sync=bool(Um[t,l]&Um[t,h])))
def build(tick_list):
    ts=set()
    for t in tick_list:
        a=arr.get(t)
        if a is not None: ts.update(a[:,0].tolist())
    return np.array(sorted(ts),dtype=np.int64)
def mat(tick_list,T,lo,hi):
    sel=(T>=lo)&(T<=hi);T=T[sel]
    B=[];A=[];U=[]
    for t in tick_list:
        b,k,u=state(t,T);B.append(b);A.append(k);U.append(u)
    return T,np.array(B).T,np.array(A).T,np.array(U).T
info=[]
ng=0
for (sp,code),ms in games.items():
    ng+=1
    end=lst[ms[0]['t']]['end'];h=lst[ms[0]['t']]['h'];start=end-h*3600
    cut,how=tip_cutoff(sp,ms)
    info.append(dict(sport=sp,game=code,cut=cut,how=how,end=end))
    game=sp+'|'+code
    if LIVE: start,cut=cut,end+300
    byser=collections.defaultdict(list)
    for m in ms:byser[m['series']].append(m)
    # ---- player-prop ladders
    for s in PROPS.get(sp,[]):
        grp=collections.defaultdict(list)
        for m in byser.get(f'KX{sp}{s}',[]):
            if m.get('strike') is None or m['t'] not in arr:continue
            grp[m['t'].split('-')[2]].append((m['strike'],m['t']))
        for subj,items in grp.items():
            items.sort()
            T=build([t for _,t in items])
            T,B,A,U=mat([t for _,t in items],T,start,cut)
            if len(T)==0:continue
            ladder_pairs(TESTNO[(sp,'prop')],'ladder_prop',sp,game,s,items,T,B,A,U)
    # ---- game-line ladders incl. winner rung and cross-side
    for s in LINES.get(sp,[]):
        ser=f'KX{sp}{s}'
        items_by_side=collections.defaultdict(list)
        for m in byser.get(ser,[]):
            if m.get('strike') is None or m['t'] not in arr:continue
            side=re.sub(r'\d+$','',m['t'].split('-')[-1]) if 'TOTAL' not in s or 'TEAM' in s else 'ALL'
            if s.endswith('TOTAL') and 'TEAM' not in s: side='ALL'
            items_by_side[side].append((m['strike'],m['t']))
        # winner rungs for spreads
        if s in('SPREAD','1HSPREAD'):
            wser=f'KX{sp}GAME' if s=='SPREAD' else f'KX{sp}1H'
            if not(sp=='NFL' and s=='SPREAD'):
                for m in byser.get(wser,[]):
                    side=m['t'].split('-')[-1]
                    if side=='TIE' or m['t'] not in arr:continue
                    items_by_side[side].append((0.5,m['t']))
        tn=TESTNO[(sp,'line')]
        for side,items in items_by_side.items():
            items.sort()
            T=build([t for _,t in items]);T,B,A,U=mat([t for _,t in items],T,start,cut)
            if len(T)==0:continue
            ladder_pairs(tn,'ladder_line',sp,game,s,items,T,B,A,U)
        if s in('SPREAD','1HSPREAD') and len(items_by_side)==2:
            # cross side: exclusive, buy NO on both
            allit=[]
            for side,items in items_by_side.items():
                for k,t in items:allit.append((side,k,t))
            T=build([t for _,_,t in allit]);T,B,A,U=mat([t for _,_,t in allit],T,start,cut)
            if len(T)==0:continue
            K=len(allit)
            with np.errstate(invalid='ignore'):
                bi=B[:,:,None];bj=B[:,None,:]
                prof=bi+bj-100-fee(bi)-fee(bj)
                valid=(bi>=1)&(bj>=1)&(prof>0)
            side=np.array([a[0] for a in allit])
            valid&=(side[:,None]!=side[None,:])[None]&np.triu(np.ones((K,K),bool),1)[None]
            DIAG[(tn,'cross_side_NONO')]['pair_minutes']+=int((((bi>=1)&(bj>=1))&(side[:,None]!=side[None,:])[None]).sum())
            DIAG[(tn,'cross_side_NONO')]['gt0_gross']+=int(((bi+bj-100>0)&(side[:,None]!=side[None,:])[None]).sum())
            ti,ii,jj=np.where(valid)
            for t,i,j in zip(ti,ii,jj):
                recs.append(dict(test=tn,struct='cross_side_NONO',sport=sp,game=game,series=s,ts=int(T[t]),profit=float(prof[t,i,j]),legs=[allit[i][2],allit[j][2]],upd=bool(U[t,i]|U[t,j]),sync=bool(U[t,i]&U[t,j])))
    # ---- complement winner pairs (T8)
    gm=[m for m in byser.get(f'KX{sp}GAME',[]) if m['t'] in arr]
    if len(gm)==2:
        tl=[m['t'] for m in gm];T=build(tl);T,B,A,U=mat(tl,T,start,cut)
        if len(T):
            with np.errstate(invalid='ignore'):
                yy=100-A[:,0]-A[:,1]-fee(A[:,0])-fee(A[:,1])
                nn=B[:,0]+B[:,1]-100-fee(B[:,0])-fee(B[:,1])
            with np.errstate(invalid='ignore'):
                g1=np.nanmax(np.where((A[:,0]<=99)&(A[:,1]<=99),100-A[:,0]-A[:,1],-999));g2=np.nanmax(np.where((B[:,0]>=1)&(B[:,1]>=1),B[:,0]+B[:,1]-100,-999))
            BEST[('T8','gross_YESYES')]=max(BEST[('T8','gross_YESYES')],float(g1));BEST[('T8','gross_NONO')]=max(BEST[('T8','gross_NONO')],float(g2))
            DIAG[('T8','winner')]['minutes']+=len(T);DIAG[('T8','winner')]['yy_gross_gt0']+=int(((A[:,0]<=99)&(A[:,1]<=99)&(100-A[:,0]-A[:,1]>0)).sum());DIAG[('T8','winner')]['nn_gross_gt0']+=int(((B[:,0]>=1)&(B[:,1]>=1)&(B[:,0]+B[:,1]-100>0)).sum())
            for name,p,okm in (('winner_YESYES',yy,(A[:,0]<=99)&(A[:,1]<=99)),('winner_NONO',nn,(B[:,0]>=1)&(B[:,1]>=1))):
                if sp=='NFL' and name=='winner_YESYES':continue
                for i in np.where((p>0)&okm)[0]:
                    recs.append(dict(test='T8',struct=name,sport=sp,game=game,series='GAME',ts=int(T[i]),profit=float(p[i]),legs=tl,upd=bool(U[i].any()),sync=bool(U[i].all())))
    # ---- mutually exclusive sets (T9 first scorer, T10 3-way half)
    for ser,tn,yes_ok in ((f'KX{sp}FIRSTGOAL','T9',False),(f'KX{sp}FIRSTTD','T9',False),(f'KX{sp}1H','T10',True)):
        lg=[m['t'] for m in byser.get(ser,[]) if m['t'] in arr]
        nall=len([m for m in byser.get(ser,[])])
        if len(lg)<2:continue
        T=build(lg);T,B,A,U=mat(lg,T,start,cut)
        if len(T)==0:continue
        # NO on subset S: profit = sum_S (bid_i - fee_i) - 100 ; include leg if bid-fee>0 ; NaN legs excluded
        with np.errstate(invalid='ignore'):
            contrib=np.where(np.isnan(B),0,B-fee(B))
            contrib=np.where(contrib>0,contrib,0)
            nofee=np.where(np.isnan(B),0,B)
        p=contrib.sum(1)-100
        DIAG[(tn,ser)]['minutes']+=len(T);DIAG[(tn,ser)]['sumbid_gt100']+=int((np.nansum(B,1)>100).sum())
        BEST[(tn,ser+'_netNO')]=max(BEST[(tn,ser+'_netNO')],float(p.max()))
        BEST[(tn,ser+'_sumbid')]=max(BEST[(tn,ser+'_sumbid')],float(np.nansum(B,1).max()))
        for i in np.where(p>0)[0]:
            recs.append(dict(test=tn,struct='set_NO_subset',sport=sp,game=game,series=ser.split(sp)[1],ts=int(T[i]),profit=float(p[i]),legs=[lg[j] for j in np.where(contrib[i]>0)[0]],upd=bool(U[i].any()),sync=False,extra=dict(nlegs=len(lg),listed=nall)))
        # YES on all (needs all legs quoted and exhaustive list)
        full=~np.isnan(A).any(1)&(len(lg)==nall)
        with np.errstate(invalid='ignore'):
            py=100-A.sum(1)-fee(A).sum(1)
        with np.errstate(invalid='ignore'):
            BEST[(tn,ser+'_netYESall')]=max(BEST[(tn,ser+'_netYESall')],float(np.max(np.where(full,py,-999))));BEST[(tn,ser+'_grossYESall')]=max(BEST[(tn,ser+'_grossYESall')],float(np.max(np.where(full,100-A.sum(1),-999))))
        for i in np.where(full&(py>0))[0]:
            recs.append(dict(test=tn,struct='set_YES_all'+('' if yes_ok else '_unverified_exhaustive'),sport=sp,game=game,series=ser.split(sp)[1],ts=int(T[i]),profit=float(py[i]),legs=lg,upd=bool(U[i].any()),sync=False,extra=dict(nlegs=len(lg))))
    if ng%100==0:print(ng,len(recs),file=sys.stderr)
json.dump(recs,open(S+'recs'+SUF+'.json','w'))
json.dump(info,open(S+'gameinfo'+SUF+'.json','w'))
print('games',ng,'recs',len(recs))
json.dump({'diag':{str(k):dict(v) for k,v in DIAG.items()},'best':{str(k):v for k,v in BEST.items()}},open(S+'diag'+SUF+'.json','w'),indent=1)
