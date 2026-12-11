import json,re,bisect,unicodedata,collections
from datetime import datetime
R='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-td/';RW=R+'raw/'
def norm(s):
    s=unicodedata.normalize('NFKD',s or '');s=''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'(jr|sr|ii|iii|iv)$','',re.sub(r'[^a-z]','',s))
def ts(i): return datetime.fromisoformat(i.replace('Z','+00:00')).timestamp()
meta={};res={}
for s in ['KXNFLTD','KXNFLFIRSTTD']:
    for x in json.load(open(RW+'meta-%s.json'%s)): meta[x['t']]=x|{'series':s}
    for x in json.load(open(RW+'res-%s.json'%s)): res[x['t']]=x['res']
print(collections.Counter(res.values()))
C=json.load(open(RW+'candles2.json'));G=json.load(open(R+'games.json'));em=json.load(open(RW+'evmap.json'))
def qb(cs,t):
    ends=[c[0] for c in cs];i=bisect.bisect_right(ends,t)-1
    while i>=0:
        e,b,a=cs[i][0],cs[i][1],cs[i][2]
        if b is not None and a is not None and 0<b<a<1: return b,a,e
        i-=1
rows=[];drop=collections.Counter()
for t,m in meta.items():
    suf=t.rsplit('-',1)[1] if m['series']=='KXNFLTD' else 'F'
    if m['series']=='KXNFLTD' and suf not in('1','2'): continue
    if res.get(t) not in('yes','no'): drop['nores']+=1;continue
    gid=em[m['e']];g=G[gid];ko=ts(g['tip']);cs=C.get(t) or []
    q60=qb(cs,ko-3600);qc=qb(cs,ko)
    if not q60 or not qc: drop['noquote']+=1
    name=m['sub'].split(':')[0];pid=pos=None
    pl=g['live_players'] or g['bt_players'] or {}
    for p in pl.values():
        if norm(p[1])==norm(name): pid=p[0];pos=p[3];break
    rows.append(dict(t=t,series=m['series'],lad=suf,game=gid,week=g['week'],live=g['live'],ko=ko,name=name,pid=pid,pos=pos,team=t.split('-')[2][:3],
      y=1 if res[t]=='yes' else 0,b60=q60[0] if q60 else None,a60=q60[1] if q60 else None,e60=q60[2] if q60 else None,bc=qc[0] if qc else None,ac=qc[1] if qc else None,ec=qc[2] if qc else None,vol=m['vol'],nc=len(cs)))
print(len(rows),drop,'pid',sum(1 for r in rows if r['pid']))
print(collections.Counter(r['series']+r['lad'] for r in rows),len(set(r['game'] for r in rows)))
print(collections.Counter(r['pos'] for r in rows))
json.dump(rows,open(R+'table.json','w'))
