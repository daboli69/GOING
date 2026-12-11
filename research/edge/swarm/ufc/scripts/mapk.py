# Join Kalshi UFC events to ESPN bouts by fighter names and date.
import json,re,unicodedata,sys,collections
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/ufc/'
def norm(s): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
m=json.load(open(S+'raw/markets-meta.json'))
seen={}
for a in m: seen[a['ticker']]=a
m=list(seen.values())
bouts=json.load(open(S+'espn/bouts.json'))
# also include scheduled cards? only completed ones matter
from datetime import datetime
def ts(s): return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
idx=collections.defaultdict(list)
for b in bouts:
    k=tuple(sorted(norm(f['name']) for f in b['fighters']))
    idx[k].append(b)
ev=collections.defaultdict(list)
for a in m:
    if a['series']=='KXUFCFIGHT': ev[a['event_ticker']].append(a)
out=[];miss=[]
lastname=collections.defaultdict(list)
for b in bouts:
    for f in b['fighters']: lastname[norm(f['name'].split()[-1])].append(b)
for e,ms in ev.items():
    names=[norm(x['yes_sub_title']) for x in ms]
    if len(ms)!=2: miss.append((e,'n'+str(len(ms)))); continue
    occ=ts(ms[0].get('occurrence_datetime') or ms[0].get('expected_expiration_time') or ms[0]['close_time'])
    cand=[b for b in idx.get(tuple(sorted(names)),[]) if abs(ts(b['start'])-occ)<4*86400]
    if not cand:
        kn=[x['yes_sub_title'] for x in ms]
        def same(k,e):
            kt=[norm(t) for t in k.replace('-',' ').split()];et=[norm(t) for t in e.replace('-',' ').split()]
            if not kt or not et: return False
            return (kt[-1]==et[-1] and kt[0][:1]==et[0][:1]) or (kt[0]==et[0] and kt[-1][:3]==et[-1][:3]) or norm(k) in norm(e) or norm(e) in norm(k) or len(set(kt)&set(et))>=2
        for b in bouts:
            if abs(ts(b['start'])-occ)>=4*86400: continue
            en=[f['name'] for f in b['fighters']]
            if (same(kn[0],en[0]) and same(kn[1],en[1])) or (same(kn[0],en[1]) and same(kn[1],en[0])): cand.append(b)
        if cand:
            b=cand[0]; en=[f['name'] for f in b['fighters']]
            # remap names to ESPN norm
            pass
    if not cand:
        miss.append((e,names)); continue
    b=min(cand,key=lambda b:abs(ts(b['start'])-occ))
    out.append({'event':e,'bout':b['bout'],'card':b['card'],'cardName':b['cardName'],'start':b['start'],'cardStart':b['cardStart'],'fighters':b['fighters'],'winner':b['winner'],'rounds':b['rounds'],
      'markets':{x['yes_sub_title']:x['ticker'] for x in ms}})
json.dump(out,open(S+'raw/fights.json','w'))
print(len(ev),len(out),len(miss));print(miss[:40])
