import json,collections,math
L=[json.loads(l) for l in open('legs.jsonl')]
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
rows=[]
for r in L:
    if r['provider']!='Kalshi' or r['side']!='Over' or not r.get('pairedPrice'): continue
    ya=imp(r['price']); na=imp(r['pairedPrice']); mid=(ya+1-na)/2
    if ya+na-1>0.06: continue      # wide spreads: mid unreliable
    rows.append((mid,r['result']=='won',r['date']))
E=[0,.02,.05,.1,.2,.35,.5,.65,.8,.9,.95,.98,1]
out=[]
for lo,hi in zip(E,E[1:]):
    c=[x for x in rows if lo<=x[0]<hi]
    if len(c)<50: continue
    h=sum(x[1] for x in c)/len(c); m=sum(x[0] for x in c)/len(c)
    se=math.sqrt(h*(1-h)/len(c))
    out.append({'lo':lo,'hi':hi,'n':len(c),'mid':round(m,4),'hit':round(h,4),'ratio':round(h/m,3),'se':round(se,4)})
    print(f'{lo:.2f}-{hi:.2f} n={len(c):6d} mid {m:.3f} hit {h:.3f} ratio {h/m:.3f} ±{1.96*se/m:.3f}')
json.dump(out,open('kalshi-mid-cal.json','w'))
