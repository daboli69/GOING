import json
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/cbb/';R=S+'raw/'
rows=json.load(open(S+'pickrows.json'));gm=json.load(open(S+'gamemap.json'))
pk={}
for m in ['picks-2026-11','picks-2026-12']:
    for r in json.load(open(S+m+'.json')):
        if r['sport']=='cbb' and r['market'] in('Spread','Game total'): pk[r['k']]=r
SP={};TO={}
for m in json.load(open(R+'markets-KXNCAAMBSPREAD.json')): SP.setdefault(m['e'],[]).append(m)
for m in json.load(open(R+'markets-KXNCAAMBTOTAL.json')): TO.setdefault(m['e'],[]).append(m)
out={};
for r in pk.values():
    g=gm.get(r['game'])
    if not g: continue
    suf=g['event'].split('-')[1]
    if r['market']=='Spread': ms=SP.get('KXNCAAMBSPREAD-'+suf,[])
    else: ms=TO.get('KXNCAAMBTOTAL-'+suf,[])
    for m in ms:
        if m['vol']>0 and abs(abs(m['strike'])-abs(r['line']))<=12: out[m['t']]=r['start']
json.dump([{'ticker':t,'start':s} for t,s in out.items()],open(S+'ladderlist.json','w'));print(len(out))
