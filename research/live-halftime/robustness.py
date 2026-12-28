"""Exploration only. Usage: robustness.py OUT_DIR ARCHIVE"""
import os,sys;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from analyze import *
G,hist=load(*sys.argv[1:3],'explore');R=[r for r in props(G,hist) if r['m']!='pre'];print(len(G),'games')
def base(r,m='half'): return r['m']==m and r['side']=='Over' and r['pre'] and abs(r['line']-r['pre'])<=1 and r['usual'] and r['need']>0
def mins(r,m='half'): return r['sec']>=.85*r['usual']*60*SEC[m]/2880
beh=lambda r:r['have']<=.5*r['pre']
def show(t,f,b='fanatics'): print(f'{t:62}',score(one_per([r for r in R if f(r)],b,lambda r,q:-abs(r['line']-r['pre']))))
h1=lambda r:base(r) and beh(r) and mins(r) and r['pf']<=3 and abs(r['lead'])<=10
show('H1',h1)
for a in (60,180,300): show(f'H1, price seen in the last {a}s',lambda r:h1(r) and r['q'].get('fanatics',[0,0,999])[2]<=a)
show('H1, played again after halftime',lambda r:h1(r) and r['fsec']>r['sec']+60)
show('H1, played 10+ more minutes',lambda r:h1(r) and r['fsec']>r['sec']+600)
show('H1, starters',lambda r:h1(r) and r['start']);show('H1, points line 12+',lambda r:h1(r) and r['stat']=='pts' and r['pre']>=12)
show('H1, exact line only',lambda r:h1(r) and r['line']==r['pre'])
for lo,hi in((0,.2),(.2,.35),(.35,.5),(.5,.65),(.65,.9)): show(f'has {lo:.2f} to {hi:.2f} of the pregame line',lambda r:base(r) and mins(r) and r['pf']<=3 and abs(r['lead'])<=10 and lo<r['have']/r['pre']<=hi+(0)) 
show('behind, any minutes/score',lambda r:base(r) and beh(r));show('behind, below usual minutes',lambda r:base(r) and beh(r) and not mins(r))
# versus the no-margin Kalshi midpoint
for t,f in(('H1',h1),('ahead',lambda r:base(r) and not beh(r) and mins(r) and r['pf']<=3 and abs(r['lead'])<=10)):
  b=[(r['g'],r['won'],r['mid'],-110) for r in R if f(r) and r['mid'] is not None];print(t,'against the Kalshi midpoint',score(b))
# rows overall by age
for m in SEC:
  for lo,hi in((0,60),(60,180),(180,900)): print(m,lo,hi,score([(r['g'],r['won'],r['q']['fanatics'][0],r['q']['fanatics'][1]) for r in R if r['m']==m and r['side']=='Over' and 'fanatics' in r['q'] and lo<=r['q']['fanatics'][2]<hi and .1<=r['q']['fanatics'][0]<=.9 and r['need']>0]))
  print(m,'kalshi mid, both sides quoted, Over',score([(r['g'],r['won'],r['mid'],-110) for r in R if r['m']==m and r['side']=='Over' and r['mid'] and .1<=r['mid']<=.9 and r['need']>0]))
  print(m,'main line at fanatics: Over',score([(r['g'],r['won'],r['q']['fanatics'][0],r['q']['fanatics'][1]) for r in R if r['m']==m and r['side']=='Over' and r['q'].get('fanatics',[0]*5)[4]=='main']),'\n    Under',score([(r['g'],r['won'],r['q']['fanatics'][0],r['q']['fanatics'][1]) for r in R if r['m']==m and r['side']=='Under' and r['q'].get('fanatics',[0]*5)[4]=='main']))
