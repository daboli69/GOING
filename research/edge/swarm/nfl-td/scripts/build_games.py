# games.json from GOING board files + candle list keyed on true kickoff (GOING tip)
import json
R='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-td/';RW=R+'raw/'
games={}
for f,live in [('td-board-backtest',False),('td-board-2026-11',True),('td-board-2026-12',True)]:
    d=json.load(open(R+f+'.json')); d=d['games'] if isinstance(d,dict) else d
    for g in d:
        e=games.setdefault(g['game'],{})
        if live or 'live' not in e:
            e.update(g=g,live=live,tds=g.get('tds'),first=g.get('first'))
        if live: e['live_players']={p[0]:p for p in g['players']}
        else: e['bt_players']={p[0]:p for p in g['players']}
out={}
for k,e in games.items():
    g=e['g']
    out[k]=dict(live='live_players' in e,week=g['week'],tip=g['tip'],date=g['date'],tds=e['tds'],first=e['first'],graded=g.get('graded'),
      live_players=e.get('live_players'),bt_players=e.get('bt_players'))
json.dump(out,open(R+'games.json','w'))
codes=set(k.split('_')[2] for k in out)|set(k.split('_')[3] for k in out)
al={'LAR':'LA','JAC':'JAX'}
bykey={(v['date'],frozenset(k.split('_')[2:4])):k for k,v in out.items()}
mon={'SEP':'09','OCT':'10','NOV':'11','DEC':'12'}
def ev2game(ev):
    s=ev.split('-')[1];d='20'+s[:2]+'-'+mon[s[2:5]]+'-'+s[5:7];t=s[7:]
    for i in (2,3):
        a,b=al.get(t[:i],t[:i]),al.get(t[i:],t[i:])
        if a in codes and b in codes and (d,frozenset([a,b])) in bykey: return bykey[(d,frozenset([a,b]))]
if __name__=='__main__':
    L=[];em={}
    for s in ['KXNFLTD','KXNFLFIRSTTD']:
        for x in json.load(open(RW+'meta-%s.json'%s)):
            suf=x['t'].rsplit('-',1)[1]
            if s=='KXNFLTD' and suf not in('1','2'):continue
            g=em.setdefault(x['e'],ev2game(x['e']))
            L.append({'ticker':x['t'],'start':out[g]['tip']})
    json.dump(L,open(RW+'list2.json','w'));json.dump(em,open(RW+'evmap.json','w'));print(len(L))
