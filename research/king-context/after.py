# How the games of big nights ended (known only afterwards), and the two PRA finds against betting lines. python3 -I after.py FACTS_DIR LINES.json
import json,sys,math,numpy as np
from collections import defaultdict
D,LF=sys.argv[1:3];TM=json.load(open(D+'/teams.json'));out={}
S=[(y,*x) for y in range(2019,2028) for x in json.load(open(f'{D}/facts-{y}.json'))]
soft=lambda z:(lambda e:e/e.sum())(np.exp(z-z.max()))
def rate(l):
    n=len(l);return f'{100*sum(l)/n:.1f}% of {n}' if n else '-'
for k in('pra','pts','reb','ast'):
    for nm,ok in(('older',lambda y:y<2025),('newer',lambda y:y>=2025),('all',lambda y:True)):
        L=defaultdict(list);B=defaultdict(list)
        for y,date,n,best,rows in S:
            if n<3 or not ok(y):continue
            field=sorted(rows,key=lambda r:-r[10][k][1])[:10]
            for r in rows:
                x=TM.get(r[2]+'|'+r[3])
                if not x or x['res'][0] is None:continue
                ov,cv,mg,tot,_=x['res'];lead=r[10][k][3]==best[k]
                for T,use in((L,lead),(B,r in field)):
                    if not use:continue
                    if ov:T['over'].append(ov>0)
                    if cv:T['cover'].append(cv>0)
                    T['won'].append(mg>0);T['close'].append(abs(mg)<=5);T['big'].append(abs(mg)>=15);T['dev'].append(_-tot)
        print(k,nm,'| leaders:',{a:rate(L[a]) for a in('over','cover','won','close','big')},'avg vs total',round(np.mean(L['dev']),1),'| top-10 projected:',{a:rate(B[a]) for a in('over','cover','won','close','big')})
        out[k+' '+nm]={a:[sum(L[a])/len(L[a]),sum(B[a])/len(B[a]),len(L[a])] for a in('over','cover','won','close','big')}
        # Overs when a top-ten player beats or misses his projection by 20%
        if nm!='all':continue
        U=defaultdict(list)
        for y,date,n,best,rows in S:
            for r in sorted(rows,key=lambda r:-r[10][k][1])[:10]:
                x=TM.get(r[2]+'|'+r[3])
                if x and x['res'][0]:
                    q=r[10][k][3]/r[10][k][0];U['20%+ above' if q>=1.2 else '20%+ below' if q<=.8 else 'near'].append(x['res'][0]>0)
        print('   game over when he is',{a:rate(v) for a,v in U.items()});out[k+' split']={a:[sum(v)/len(v),len(v)] for a,v in U.items()}
json.dump(out,open(D+'/after.json','w'))
