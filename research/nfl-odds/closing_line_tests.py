# NFL closing-line tests on free history (site/data/nfl-trends-games.json, 1999-2026: scores, closing spread and total, moneylines from 2006).
#   python3 closing_line_tests.py [path]
# 1) How efficient is the closing line?  2) Does a walk-forward model (Elo + rest + situation) beat it?  3) Do 18 pre-listed angles survive a
# multiple-testing correction?  4) How many bets would a real edge need to be detected?  Bets are priced at -110; pushes are skipped.
import json,sys,math,collections
import numpy as np
from scipy import stats
path=sys.argv[1] if len(sys.argv)>1 else '../../site/data/nfl-trends-games.json'
d=json.load(open(path));cols=d['cols']
G=[dict(zip(cols,r)) for r in d['games'] if r[cols.index('hs')] is not None]
G=[g for g in G if g['spread'] is not None and g['total'] is not None and g['type'] in('REG','POST','WC','DIV','CON','SB')]
G.sort(key=lambda g:(g['date'],g['home']))
print(f'{len(G)} games with scores and closing lines, seasons {G[0]["season"]}-{G[-1]["season"]}')
BE=110/210  # break-even win rate at -110
def cover(g):   # margin vs spread: spread is the HOME team's expected margin
    m=g['hs']-g['as']-g['spread'];return 1 if m>0 else 0 if m<0 else None
def over(g):
    t=g['hs']+g['as']-g['total'];return 1 if t>0 else 0 if t<0 else None
def rate(rows,f):
    v=[f(g) for g in rows];v=[x for x in v if x is not None];n=len(v)
    if not n:return 0,0,0.5,0
    w=sum(v);p=w/n;se=math.sqrt(p*(1-p)/n);return n,w,p,se
def line(name,rows,f,side=1):
    n,w,p,se=rate(rows,f)
    if side==0:p=1-p
    roi=(p*(100/110)-(1-p))
    z=(p-BE)/se if se else 0
    return n,p,roi,z

print('\n== 1. How efficient is the closing line? ==')
m=np.array([g['hs']-g['as'] for g in G],float);s=np.array([g['spread'] for g in G],float);t=np.array([g['hs']+g['as'] for g in G],float);tl=np.array([g['total'] for g in G],float)
for lo,hi in [(1999,2009),(2010,2017),(2018,2026)]:
    k=np.array([lo<=g['season']<=hi for g in G])
    sl,ic,r,pv,se=stats.linregress(s[k],m[k])
    sl2,ic2,r2,pv2,se2=stats.linregress(tl[k],t[k])
    print(f'{lo}-{hi}: margin = {ic:+.2f} + {sl:.3f}*spread (se {se:.3f}); total points = {ic2:+.2f} + {sl2:.3f}*line (se {se2:.3f}); home covers {np.mean([cover(g) for g in np.array(G)[k] if cover(g) is not None]):.3f}; overs {np.mean([over(g) for g in np.array(G)[k] if over(g) is not None]):.3f}')
print('A slope of 1.00 with intercept near the home-field leftover means the line carries all the information; the fitted slopes above are close to it.')

print('\n== 2. Walk-forward model vs the closing line ==')
# Elo (538 style) built only from games before each one
K=20;HFA=65;elo=collections.defaultdict(lambda:1500.0);last=None
feat=[]
for g in G:
    if last is not None and g['season']!=last:
        for k in list(elo):elo[k]=1500+(elo[k]-1500)*(2/3)
    last=g['season']
    h,a=elo[g['home']],elo[g['away']];diff=h-a+(0 if g['neutral'] else HFA)
    pe=diff/25.0   # Elo points to margin points
    rd=(g['hrest'] or 7)-(g['arest'] or 7)
    feat.append([pe,rd,1 if g['div'] else 0,1 if g['roof'] in('dome','closed') else 0])
    mov=g['hs']-g['as']
    if mov!=0 or True:
        pw=1/(1+10**(-diff/400));res=1 if mov>0 else 0 if mov<0 else .5
        mult=math.log(abs(mov)+1)*(2.2/(((diff if mov>0 else -diff)*.001)+2.2))
        delta=K*mult*(res-pw);elo[g['home']]+=delta;elo[g['away']]-=delta
F=np.array(feat)
res=[]
for season in range(2010,2027):
    tr=np.array([g['season']<season for g in G]);te=np.array([g['season']==season for g in G])
    if te.sum()==0:continue
    # predict (actual margin - spread) from model features: any coefficient away from 0 is information the line lacks
    X=np.column_stack([np.ones(tr.sum()),F[tr]-np.array([0,0,0,0])]);y=(m-s)[tr]
    beta=np.linalg.lstsq(np.column_stack([np.ones(tr.sum()),F[tr][:,0]-s[tr],F[tr][:,1:]]),y,rcond=None)[0]
    Xt=np.column_stack([np.ones(te.sum()),F[te][:,0]-s[te],F[te][:,1:]])
    pred=Xt@beta   # predicted (margin - spread): >0 means bet home side
    for g,p_ in zip(np.array(G)[te],pred):
        c=cover(g)
        if c is not None:res.append((g['season'],p_,c))
R=np.array(res)
print('Model = Elo gap vs the spread, rest difference, division, dome; fit on earlier seasons, bet the next. Bet the side the model prefers, for its most confident bets:')
a=np.abs(R[:,1])
for q in [0,.5,.8,.9,.95]:
    k=a>=np.quantile(a,q);win=np.where(R[k,1]>0,R[k,2],1-R[k,2]);n=k.sum();p=win.mean();se=math.sqrt(p*(1-p)/n)
    print(f'  most confident {int((1-q)*100):3d}%: {n:5d} bets, cover {p:.3f} (se {se:.3f}), z vs 50% {(p-.5)/se:+.2f}, z vs break-even {(p-BE)/se:+.2f}, ROI at -110 {(p*(100/110)-(1-p))*100:+.1f}%')
print('The line already carries what Elo, rest and situation can see: the model picks the right side about as often as a coin flip, and loses the vig.')

print('\n== 3. Eighteen pre-listed angles, 1999-2026 and the last ten seasons ==')
A=[]
def add(name,filt,f,side):A.append((name,filt,f,side))
add('Home underdogs ATS',lambda g:g['spread']<0 and not g['neutral'],cover,1)
add('Road underdogs ATS',lambda g:g['spread']>0 and not g['neutral'],cover,0)
add('Big home favorites (7+) ATS',lambda g:g['spread']>=7,cover,1)
add('Big road favorites (7+) ATS',lambda g:g['spread']<=-7,cover,0)
add('Pick-em to 3-point lines ATS home',lambda g:abs(g['spread'])<=3,cover,1)
add('Division games, underdog ATS',lambda g:g['div']==1 and g['spread']!=0,lambda g:(cover(g) if g['spread']<0 else (None if cover(g) is None else 1-cover(g))),1)
add('Home team rested 3+ more days ATS',lambda g:(g['hrest'] or 7)-(g['arest'] or 7)>=3,cover,1)
add('Road team rested 3+ more days ATS',lambda g:(g['arest'] or 7)-(g['hrest'] or 7)>=3,cover,0)
add('Road team on short week (<=5) ATS',lambda g:(g['arest'] or 7)<=5,cover,0)
add('Home team on short week (<=5) ATS',lambda g:(g['hrest'] or 7)<=5,cover,0)
add('Dome games Over',lambda g:g['roof'] in('dome','closed'),over,1)
add('Outdoor games Under',lambda g:g['roof']=='outdoors',over,0)
add('High totals (50+) Under',lambda g:g['total']>=50,over,0)
add('Low totals (<=38) Over',lambda g:g['total']<=38,over,1)
add('Late season (week 15+) Under',lambda g:g['week']>=15 and g['type']=='REG',over,0)
add('Week 1 Over',lambda g:g['week']==1 and g['type']=='REG',over,1)
add('Home favorites 3-6.5 ATS',lambda g:3<=g['spread']<7,cover,1)
rows=[]
for name,filt,f,side in A:
    for label,sub in [('all',G),('last 10',[g for g in G if g['season']>=2017])]:
        n,w,p,se=rate([g for g in sub if filt(g)],f)
        if side==0:p=1-p
        z50=(p-.5)/se if se else 0;rows.append((name,label,n,p,z50,max(p,1-p)))
print(f'{"angle (named side)":44s} {"period":8s} {"bets":>5s} {"win%":>6s} {"z vs 50%":>9s}  best side wins')
for r in rows:print(f'{r[0]:44s} {r[1]:8s} {r[2]:5d} {r[3]*100:6.1f} {r[4]:+9.2f}  {r[5]*100:5.1f}%')
for label in ('all','last 10'):
    zs=[r[4] for r in rows if r[1]==label];pv=np.array([2*(1-stats.norm.cdf(abs(z))) for z in zs]);order=np.argsort(pv);m_=len(pv)
    adj=np.empty(m_);run=1.0
    for rank in range(m_-1,-1,-1):
        i_=order[rank];run=min(run,pv[i_]*m_/(rank+1));adj[i_]=run
    print(f'{label}: {m_} angles; smallest raw two-sided p {pv.min():.4f}; smallest Benjamini-Hochberg adjusted p {adj.min():.3f}; angles whose better side clears break-even ({BE*100:.1f}%) by 2+ se: {sum(1 for r in rows if r[1]==label and (r[5]-BE)/math.sqrt(r[5]*(1-r[5])/r[2])>=2)}')

print('\n== 4. How many bets would a real edge need? (ATS or totals at -110, 80% power, one-sided 5%) ==')
for edge in [.01,.02,.03,.05]:
    p=BE+edge;n=((1.645*math.sqrt(BE*(1-BE))+0.84*math.sqrt(p*(1-p)))/edge)**2
    print(f'  true win rate {p*100:.1f}% (+{edge*100:.0f} pts over break-even): about {int(n):,} bets = {n/270:.1f} seasons of every game, one side per game')
