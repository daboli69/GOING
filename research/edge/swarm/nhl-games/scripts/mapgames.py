import json,re,sys,collections,datetime
R=sys.argv[1]
m=json.load(open(R+'markets.json')); sch=json.load(open(R+'schedule.json'))
MON={'OCT':10,'NOV':11,'DEC':12}
idx=collections.defaultdict(list)
AL={'SJS':'SJ','NJD':'NJ','TBL':'TB','LAK':'LA'}
al=lambda x:AL.get(x,x)
for g in sch: idx[(al(g['a'])+al(g['h']))].append(g)
def parse(ev):
    t=ev.split('-')[1]; mm=re.match(r'(\d\d)([A-Z]{3})(\d\d)([A-Z]+)$',t)
    return datetime.date(2000+int(mm[1]),MON[mm[2]],int(mm[3])),mm[4]
ev2g={};bad=set()
for e in set(x['event_ticker'] for x in m):
    d,teams=parse(e); c=None
    for k,gl in idx.items():
        if k==teams:
            for g in gl:
                st=datetime.datetime.fromisoformat(g['start'].replace('Z','+00:00'))
                if abs((st.date()-d).days)<=1: c=g
    if c: ev2g[e]=c['id']
    else: bad.add(e)
print(len(ev2g),'mapped',len(bad),'unmapped',sorted(bad)[:20])
json.dump(ev2g,open(R+'ev2g.json','w'))
