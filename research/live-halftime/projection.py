"""Exploration only. Usage: projection.py OUT_DIR ARCHIVE"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from analyze import *
G,hist=load(*sys.argv[1:3],'explore');R=[r for r in props(G,hist) if r['m']!='pre' and r['pre'] and r['usual'] and r['need']>0];print(len(G),'games')
DISP={'pts':1.9,'reb':1.25,'ast':1.25,'thr':1.05}
def nb(mu,phi,need):
  # P(X>=k), variance phi*mu
  k=int(need+.5)
  if mu<=0:return 0
  if phi<=1.01: p=[math.exp(-mu+i*math.log(mu)-math.lgamma(i+1)) for i in range(k)]
  else:
    r=mu/(phi-1);q=1/phi;p=[math.exp(math.lgamma(r+i)-math.lgamma(r)-math.lgamma(i+1)+r*math.log(q)+i*math.log(1-q)) for i in range(k)]
  return 1-sum(p)
def proj(r,w):
  left=1-SEC[r['m']]/2880; rate=r['pre']/(r['usual']*60); mine=r['have']/max(r['sec'],60)
  n=r['sec']/(r['usual']*60); rate=(1-w*n)*rate+w*n*mine
  mins=r['usual']*60*left
  if abs(r['lead'])>=18: mins*=.8
  if r['pf']>=4: mins*=.85
  p=nb(rate*mins,DISP[r['stat']],r['need']);return p if r['side']=='Over' else 1-p
ll=lambda p,y:-(math.log(max(p,.001)) if y else math.log(max(1-p,.001)))
for w in (0,.3,.6):
  for r in R:r['p']=proj(r,w)
  M=[r for r in R if r['mid'] and .1<r['mid']<.9 and r['side']=='Over']
  print('pace weight',w,'log loss projection',round(sum(ll(r['p'],r['won']) for r in M)/len(M),4),'Kalshi',round(sum(ll(r['mid'],r['won']) for r in M)/len(M),4),*[f"mix{a}: "+str(round(sum(ll(a*r['p']+(1-a)*r['mid'],r['won']) for r in M)/len(M),4)) for a in(.1,.2,.4)])
  for m in SEC:
    for b in('fanatics',):
      for x in(.05,.10): print(f'  {m} {b} projection better than the price by {x:.2f}',score(one_per([r for r in R if r['m']==m and b in r['q'] and .1<=r['q'][b][0]<=.9 and r['p']-r['q'][b][0]>=x],b,lambda r,q:r['p']-q[0])))
# Leads seen while exploring
A=lambda r,m,lo,hi:r['m']==m and r['side']=='Over' and abs(r['line']-r['pre'])<=1 and lo<r['have']/r['pre']<=hi and r['sec']>=.85*r['usual']*60*SEC[m]/2880
for b in('fanatics','draftkings','kalshi'):
  for m in('half','q3mid','q3end'): print('ahead .6+ of the pregame line',b,m,score(one_per([r for r in R if A(r,m,.6 if m=='half' else .75,1)],b,lambda r,q:-abs(r['line']-r['pre']))))
