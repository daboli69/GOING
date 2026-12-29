# The two PRA finds against betting lines (nights with lines, from Nov 2026). python3 -I lines.py FACTS_DIR LINES.json test.py
import json,sys,numpy as np
F,LF,TP=sys.argv[1:4];sys.argv=['test.py',F,'pra'];exec(open(TP).read().split('soft=lambda')[0])
LN=json.load(open(LF));i=LAB.index('Falls short in similar games');j=LAB.index('close + soft defense');R=[];Q=('Points','Rebounds','Assists')
for r in PL:
    l=LN.get(r['date']+'|'+r['id'])
    if r['y']==2027 and l and all(l.get(q) is not None for q in Q):R.append((r['v']-sum(l[q] for q in Q),r['x'][i],r['x'][j],r['pj']-sum(l[q] for q in Q)))
R=np.array(R);print('players with lines',len(R))
for nm,c in(('falls short in similar games',1),('close + soft defense',2)):
    m=R[:,c]>0;print(nm,m.sum(),'result - line',R[m,0].mean().round(2),'others',R[~m,0].mean().round(2),'t',((R[m,0].mean()-R[~m,0].mean())/np.sqrt(R[m,0].var()/m.sum()+R[~m,0].var()/(~m).sum())).round(2))
