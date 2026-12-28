"""Checks added after the first read: one play per idea, halves, Over and Under, and plays Kalshi has no line for. python3 -I robustness.py OUT_DIR"""
import json,glob,sys,math,collections
def go(D):
  P=[r for f in glob.glob(D+'/plays-*.json') for r in json.load(open(f))]
  def st(x):
    n=len(x)
    if n<2:return 'n %d'%n
    m=sum(r['won']-r['price'] for r in x)/n;g=collections.defaultdict(float)
    for r in x:g[r['game']]+=r['won']-r['price']-m
    se=math.sqrt(sum(v*v for v in g.values())*len(g)/max(1,len(g)-1))/n
    return '%+.1f se %.1f n %d g %d'%(100*m,100*se,n,len(g))
  for b in ('fanatics','draftkings'):
    B=[r for r in P if r['book']==b];tips=sorted({r['tip'] for r in B});mid=tips[len(tips)//2]
    for rule in ('kalshi','novig','agree'):
      x=[r for r in B if r['rule']==rule and r['price']>=.10]
      best={}
      for r in x:
        k=(r['game'],r['player'],r['stat'],r['side'])
        if k not in best or r['lead']>best[k]['lead']:best[k]=r
      print(b,rule,'all',st(x),'| 1 per player/stat/side',st(list(best.values())),'| H1',st([r for r in x if r['tip']<mid]),'| H2',st([r for r in x if r['tip']>=mid]),'| Over',st([r for r in x if r['side']=='Over']),'| Under',st([r for r in x if r['side']=='Under']))
    for s in ('novig','pinnacle'):
      print(b,s,'flag, no Kalshi line',st([r for r in B if r['rule']==s and r['price']>=.1 and r['fair']['kalshi'] is None]),'| Kalshi says under 1 pt',st([r for r in B if r['rule']==s and r['price']>=.1 and r['fair']['kalshi'] is not None and r['fair']['kalshi']-r['price']<.01]),'| Kalshi 1+',st([r for r in B if r['rule']==s and r['price']>=.1 and r['fair']['kalshi'] is not None and r['fair']['kalshi']-r['price']>=.01]))
go(sys.argv[1])
