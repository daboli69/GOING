# Build per-fight table: quotes at T-24h, T-6h and close, outcomes, ensemble forecast.
import json,math,bisect,re,unicodedata,sys
sys.path.insert(0,'/home/user/GOING/research/edge/scripts')
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/ufc/'
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
def ts(s):
    from datetime import datetime
    return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def quote_at(c,t,maxspread=1.0):
    ends=[x[0] for x in c]
    i=bisect.bisect_right(ends,t+60)-1
    while i>=0:
        e,b,a=c[i][0],c[i][1],c[i][2]
        if b is not None and a is not None and 0<b<a<1 and a-b<=maxspread: return b,a,e
        i-=1
    return None
def norm(s): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
fights=json.load(open(S+'raw/fights.json'))
C=json.load(open(S+'raw/candles-all.json'))
O=json.load(open(S+'raw/outcomes-DONOTREAD.json'))
meta={}
for a in json.load(open(S+'raw/markets-meta.json')): meta[a['ticker']]=a
ens=json.load(open(S+'espn/ens-preds.json'))
def settle(t):
    o=O.get(t)
    if not o or o['result'] not in('yes','no'): return None
    sv=o.get('settlement_value_dollars')
    if sv not in (None,''):
        return float(sv)
    return 1.0 if o['result']=='yes' else 0.0
# ensemble index: (date, sorted ids)
eidx={}
for g in ens: eidx[tuple(sorted(g['ids']))+(g['date'],)]=g
def edate_match(ids,start):
    for d in range(-2,3):
        pass
rows=[]
for f in fights:
    T=ts(f['start']);ids=[x['id'] for x in f['fighters']];names=[x['name'] for x in f['fighters']]
    # map kalshi market per fighter (markets keyed by Kalshi yes_sub_title)
    tick=list(f['markets'].items())
    def pick(i):
        n=norm(names[i]);best=None
        for k,t in tick:
            kn=norm(k)
            if kn==n or kn in n or n in kn or norm(k.split()[-1])==norm(names[i].split()[-1]): best=t if best is None else best
        return best
    ta,tb=pick(0),pick(1)
    if not ta or not tb or ta==tb:
        # fall back: order by tickers
        if len(tick)==2: ta,tb=tick[0][1],tick[1][1]
        else: continue
    row={'event':f['card'],'bout':f['bout'],'T':T,'names':names,'ids':ids,'tickers':[ta,tb],'rounds':f['rounds'],'start':f['start']}
    for lab,tt in (('c',T),('e6',T-6*3600),('e24',T-24*3600)):
        q=[quote_at(C.get(t,[]),tt) for t in (ta,tb)]
        row[lab]=q
    row['res']=[settle(ta),settle(tb)]
    # ensemble
    g=None
    d0=f['start'][:10]
    from datetime import datetime,timedelta
    for dd in (0,-1,1,-2,2):
        d=(datetime.fromisoformat(d0)+timedelta(days=dd)).strftime('%Y-%m-%d')
        g=eidx.get(tuple(sorted(ids))+(d,))
        if g: break
    if g:
        # g.stats = prob that g.ids[0] wins
        p0=g['stats'] if g['ids'][0]==ids[0] else 1-g['stats']
        e0=g['elo'] if g['ids'][0]==ids[0] else 1-g['elo']
        row['model']=[p0,1-p0];row['elo']=[e0,1-e0]
    rows.append(row)
json.dump(rows,open(S+'raw/table.json','w'))
print(len(rows),sum('model' in r for r in rows),sum(r['res'][0] is not None for r in rows),sum(r['c'][0] is not None for r in rows),sum(r['e6'][0] is not None for r in rows))
