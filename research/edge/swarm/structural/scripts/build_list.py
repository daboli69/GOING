import json,glob,re,collections,sys,datetime
R='/tmp/claude-0/s/827694363349/scratchpad/swarm/structural/raw/'
skip={'KXNHLGOAL'}
H={'NBA':6,'NHL':6,'NFL':7,'NCAAMB':5}
games=collections.defaultdict(list)
for f in glob.glob(R+'markets-*.json'):
    s=f.split('markets-')[1][:-5]
    mm=re.match(r'KX(NBA|NHL|NFL|NCAAMB)',s)
    if not mm or s in skip: continue
    sp=mm.group(1)
    for m in json.load(open(f)):
        code=m['e'].split('-',1)[1]
        games[(sp,code)].append((s,m))
out=[];info={}
for (sp,code),ms in games.items():
    end=max(datetime.datetime.fromisoformat(m['close'].replace('Z','+00:00')).timestamp() for s,m in ms)
    end=int(-(-end//300)*300)
    for s,m in ms:
        out.append({'t':m['t'],'end':end,'h':H[sp]})
    info[sp+'|'+code]=end
json.dump(out,open('/tmp/claude-0/s/827694363349/scratchpad/swarm/structural/list.json','w'))
print(len(out),len(games),collections.Counter(k[0] for k in games))
