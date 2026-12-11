# Map GOING cbb picks -> Kalshi events/markets (metadata only; no outcomes).
import json,re,sys,collections
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/cbb/'
R=S+'raw/'
teams={t['team']['id']:t['team'] for t in json.load(open(R+'teams.json'))['sports'][0]['leagues'][0]['teams']}
P=[]
for m in ['picks-2026-11','picks-2026-12']:
    P+=[r for r in json.load(open(S+m+'.json')) if r['sport']=='cbb']
mon={'JAN':'01','FEB':'02','MAR':'03','NOV':'11','DEC':'12'}
def evdate(e):
    d=e.split('-')[1][:7]; return '20'+d[:2]+'-'+mon[d[2:5]]+'-'+d[5:7], e.split('-')[1][7:]
def addd(d,n):
    from datetime import date,timedelta
    y,m,dd=map(int,d.split('-')); return (date(y,m,dd)+timedelta(n)).isoformat()
G={}
for m in json.load(open(R+'markets-KXNCAAMBGAME.json')):
    G.setdefault(m['e'],[]).append(m)
byd=collections.defaultdict(dict)  # date -> abbrpair -> event
for e in G:
    d,ab=evdate(e); byd[d][ab]=e
norm=lambda s:re.sub(r'[^a-z]','',s.lower().replace('state','st').replace('saint','st').replace('appalachian','app').replace('university',''))
games={}
for r in P:
    if r['game'] in games: continue
    a=teams.get(r['a']);h=teams.get(r['h'])
    games[r['game']]=(r,a,h)
mapped={};miss=[]
for g,(r,a,h) in games.items():
    if not a or not h: miss.append(g);continue
    ev=None
    for d in [r['date'],addd(r['date'],-1),addd(r['date'],1)]:
        for ab in (a['abbreviation']+h['abbreviation'],h['abbreviation']+a['abbreviation']):
            if ab in byd[d]: ev=byd[d][ab];flip=ab.startswith(h['abbreviation']) and ab!=a['abbreviation']+h['abbreviation'];break
        if ev:break
    if not ev:
        # name fallback
        for d in [r['date'],addd(r['date'],-1),addd(r['date'],1)]:
            for ab,e in byd[d].items():
                subs=[norm(m['sub']) for m in G[e]]
                if sorted(subs)==sorted([norm(a['location']),norm(h['location'])]) : ev=e;break
            if ev:break
    if not ev:
        import difflib
        best=(0,None)
        for d in [r['date'],addd(r['date'],-1),addd(r['date'],1)]:
            for ab,e in byd[d].items():
                subs=[norm(m['sub']) for m in G[e]]
                def sc(x,loc):
                    return max(difflib.SequenceMatcher(None,x,norm(loc)).ratio(), 1.0 if norm(loc).startswith(x) or x.startswith(norm(loc)) else 0)
                s1=min(max(sc(x,a['location']) for x in subs),max(sc(x,h['location']) for x in subs))
                # both teams must be matched by different subs
                s2=max(sc(subs[0],a['location'])+sc(subs[1],h['location']),sc(subs[1],a['location'])+sc(subs[0],h['location']))/2
                if s2>best[0]: best=(s2,e)
        if best[0]>=0.72: ev=best[1]
    if ev:
        mapped[g]={'event':ev,'markets':{m['sub']:m['t'] for m in G[ev]},'a':a['location'],'h':h['location'],'aab':a['abbreviation'],'hab':h['abbreviation']}
    else: miss.append(g)
print('games',len(games),'mapped',len(mapped),'miss',len(miss))
for g in miss[:15]:
    r,a,h=games[g];print(g,r['date'],r['awayName'],r['homeName'],a and a['abbreviation'],h and h['abbreviation'])
json.dump(mapped,open(S+'gamemap.json','w'))
