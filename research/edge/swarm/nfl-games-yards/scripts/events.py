import json,re,collections,sys
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-games-yards/'
sched=json.load(open(S+'sched.json'));mk=json.load(open(S+'markets.json'))
AL={'WAS':'WSH','LA':'LAR','JAC':'JAX'}
n=lambda t:AL.get(t,t)
idx={}
for g in sched: idx[(g['date'][:10],n(g['a']),n(g['h']))]=g
# also allow +-1 day (late games local date vs utc)
from datetime import date,timedelta
def find(code):
    m=re.match(r'(\d\d)([A-Z]{3})(\d\d)([A-Z]+)$',code); y,mon,d,teams=m.groups()
    mi={'SEP':9,'OCT':10,'NOV':11,'DEC':12}[mon]; dt=date(2000+int(y),mi,int(d))
    for k in (0,1):
        dd=(dt+timedelta(days=k)).isoformat()
        for i in range(2,len(teams)-1):
            a,h=n(teams[:i]),n(teams[i:])
            if (dd,a,h) in idx: return idx[(dd,a,h)]
    return None
ev={};miss=set()
for s,ms in mk.items():
    for m in ms:
        et=m['event_ticker'];code=et.split('-',1)[1]
        if et in ev: continue
        g=find(code)
        if not g: miss.add(code);continue
        ev[et]=dict(series=s,game=g['id'],a=n(g['a']),h=n(g['h']),kick=g['date'],venue=g['venue'])
print(len(ev),'missing',sorted(miss))
json.dump(ev,open(S+'events.json','w'))
