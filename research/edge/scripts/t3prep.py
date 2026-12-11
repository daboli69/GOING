# Build injury events (20+ mpg player newly Out, 30+ min before tip) and the teammates' Kalshi points markets to fetch.
import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
import re,unicodedata,collections,datetime as dt
from injparse import parse,stamp
nba=json.load(open(R+'nba-2027.json'));inj=json.load(open(R+'injury.json'))
def norm(s):
    s=unicodedata.normalize('NFKD',str(s));s=''.join(c for c in s if not unicodedata.combining(c)).lower()
    s=re.sub(r'[^a-z]','',s);return re.sub(r'(jr|sr|ii|iii|iv)$','',s)
full2abbr={v[0]:k for k,v in nba['teams'].items()}
name2pid={norm(v[0]):pid for pid,v in nba['players'].items()}
# season minutes before a date, team of player at date
def mpg(pid,date):
    L=[l for l in nba['pg'].get(pid,[]) if l[1]<date and l[5]]
    return (np.mean([l[5] for l in L]),L[0][2]) if len(L)>=3 else (0,None)
# tip times per (date, team) from the tracker picks
picks=json.load(open(R+'picks-mapped.json'))
tip={};event_of={}
for p in picks:
    if p['sport']!='nba': continue
    tip[(p['date'],p['team'])]=p['start']
    ev=p['event'].split('-',1)[1];event_of[(p['date'],p['team'])]=ev
reports=sorted(((v['t'],k,v['rows']) for k,v in inj.items()),key=lambda x:x[0])
prev_status={}  # (date,team,player)->status
events=[]
for t,fn,rows in reports:
    cur={}
    for r in rows:
        if not r['team'] or not r['date']: continue
        d=dt.datetime.strptime(r['date'],'%m/%d/%Y').date().isoformat()
        cur[(d,r['team'],r['player'])]=r['status']
    for k,s in cur.items():
        if s!='Out': continue
        old=prev_status.get(k)
        if old=='Out': continue
        if old is None and not any(kk[0]==k[0] and kk[1]==k[1] for kk in prev_status): continue  # team's first appearance that day: not a change
        d,team,player=k;abbr=full2abbr.get(team)
        last,_,first=player.partition(', ');pid=name2pid.get(norm(first+last))
        if not pid or not abbr: continue
        m,_=mpg(pid,d)
        st=tip.get((d,abbr))
        if m<20 or not st: continue
        if ts(st)-t<1800: continue
        events.append(dict(t=t,report=fn,date=d,team=abbr,pid=pid,player=player,old=old,mpg=round(m,1),start=st,event=event_of[(d,abbr)]))
    prev_status.update(cur)
print('events',len(events))
# teammates' points markets: one strike per teammate nearest to his season average
mk=json.load(open(R+'markets-KXNBAPTS.json'))
byev=collections.defaultdict(list)
for m in mk: byev[m['e'].split('-',1)[1]].append(m)
want={};ev_out=[]
for e in events:
    mates=[]
    for m in byev.get(e['event'],[]):
        pid=name2pid.get(norm(m['sub'].split(':')[0]))
        if not pid or pid==e['pid']: continue
        avg_l=[l for l in nba['pg'].get(pid,[]) if l[1]<e['date'] and l[5]]
        if len(avg_l)<3 or avg_l[0][2]!=e['team']: continue
        avg=np.mean([l[6] for l in avg_l])
        mates.append((pid,abs(m['strike']-avg),m['t']))
    best={}
    for pid,dist,tk in mates:
        if pid not in best or dist<best[pid][0]: best[pid]=(dist,tk)
    e['mates']=[v[1] for v in best.values()]
    for tk in e['mates']: want[tk]=e['start']
    ev_out.append(e)
json.dump(ev_out,open(R+'t3-events.json','w'))
json.dump([dict(ticker=k,start=v) for k,v in want.items()],open(R+'list-t3.json','w'))
print('events with teammate markets',sum(1 for e in ev_out if e['mates']),'tickers',len(want))
print(collections.Counter(e['old'] for e in ev_out))
