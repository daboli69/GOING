import json,collections
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/structural/'
e=json.load(open(S+'episodes_live.json'));tr=json.load(open(S+'trades_live.json'))
cand=json.load(open(S+'candles.json'));cand.update(json.load(open(S+'candles2.json')))
def q(t,ts):
    a=[x for x in cand[t] if x[0]<=ts];return a[-1] if a else None
res=[]
for i,x in enumerate(e):
    deps=[];
    for t in x['legs']:
        b=q(t,x['ts'])[1];a_=q(t,x['ts'])[2]
        rows=[r for r in tr.get(f'{i}|{t}',[]) if x['ts']-60<r[0]<=x['ts']]
        if x['struct']=='ladder_line':
            # legs[0]=low buy YES at ask ; legs[1]=high buy NO (sell at bid)
            if t==x['legs'][0]: d=sum(r[2] for r in rows if r[3]=='yes' and r[1]<=a_)
            else: d=sum(r[2] for r in rows if r[3]=='no' and r[1]>=b)
        else: d=sum(r[2] for r in rows if r[3]=='no' and r[1]>=b)
        deps.append(d)
    res.append(dict(game=x['game'],struct=x['struct'],profit=x['profit'],depth=min(deps),nlegs=len(deps)))
json.dump(res,open(S+'verify_live.json','w'))
ok=[r for r in res if r['depth']>=10 and r['profit']>=1]
print('episodes',len(res),'verified>=10 & >=1c',len(ok),'games',len({r['game'] for r in ok}))
for r in ok:print(r)
