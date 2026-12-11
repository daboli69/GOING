import json,math,random,sys
import numpy as np
D='/tmp/claude-0/s/827694363349/scratchpad/swarm/nba-first-basket/'
G=[]
for m in (11,12): G+=json.load(open(D+f'fb-{m}.json'))
G=[g for g in G if 'actual' in g and g['players'] and '2026-11-01'<=g['date']<='2026-12-11']
print('games',len(G))
random.seed(1);np.random.seed(1)
FL=.005
def ll(g):
    ids=[p[0] for p in g['players']];s=sum(p[3] for p in g['players'])
    if g['actual'] in ids:
        p=[q[3] for q in g['players'] if q[0]==g['actual']][0];base=s/10
    else: p=max(1-s,FL);base=max(1-s,FL)
    return -math.log(max(p,FL)),-math.log(max(base,FL)),g['actual'] in ids
rows=[ll(g) for g in G]
inl=np.mean([r[2] for r in rows]);print('winner among listed starters',inl)
d=np.array([r[1]-r[0] for r in rows])  # positive = GOING better
def boot(x,B=10000):
    idx=np.random.randint(0,len(x),(B,len(x)));return np.sort(x[idx].mean(1))
b=boot(d);print('H1 mean diff',d.mean(),b[250],b[9750],'p one-sided',(b<=0).mean())
res=[]
res.append(dict(test='H1 log loss vs uniform-over-starters (nats, higher=GOING better; not CLV)',n_games=len(G),net_clv_pts=None,ci_lo=float(b[250]),ci_hi=float(b[9750]),p_value=float((b<=0).mean()),mean=float(d.mean()),preregistered=True))
# H2
P=[];Y=[];GI=[]
for i,g in enumerate(G):
    for p in g['players']: P.append(p[3]);Y.append(int(p[0]==g['actual']));GI.append(i)
P=np.array(P);Y=np.array(Y);GI=np.array(GI)
def wilson(k,n,z=1.96):
    if n==0:return (0,0)
    p=k/n;c=(p+z*z/2/n)/(1+z*z/n);h=z*math.sqrt(p*(1-p)/n+z*z/4/n/n)/(1+z*z/n);return c-h,c+h
bins=[(0,.06),(.06,.10),(.10,.14),(.14,1)]
binout=[]
for lo,hi in bins:
    m=(P>=lo)&(P<hi);k=Y[m].sum();n=m.sum();w=wilson(k,n)
    print(f'bin {lo}-{hi}: rows {n} pred {P[m].mean():.4f} obs {k/n:.4f} wilson {w[0]:.3f}-{w[1]:.3f}')
    binout.append((lo,hi,int(n),float(P[m].mean()),float(k/n),w))
def slope(P,Y):
    x=np.log(P/(1-P));a,b_=0.,1.
    for _ in range(50):
        z=a+b_*x;p=1/(1+np.exp(-z));W=p*(1-p)
        X=np.c_[np.ones_like(x),x];H=X.T@(X*W[:,None])+1e-9*np.eye(2);gr=X.T@(Y-p)
        st=np.linalg.solve(H,gr);a+=st[0];b_+=st[1]
    return b_
s0=slope(P,Y);bs=[]
ug=np.arange(len(G));byg=[np.where(GI==i)[0] for i in ug]
for _ in range(1000):
    pick=np.random.randint(0,len(G),len(G));ix=np.concatenate([byg[i] for i in pick]);bs.append(slope(P[ix],Y[ix]))
bs=np.sort(bs);lo,hi=bs[25],bs[975];print('H2 slope',s0,lo,hi)
pv=float(2*min((np.array(bs)>=1).mean(),(np.array(bs)<=1).mean()))
res.append(dict(test='H2 calibration slope (1 = calibrated)',n_games=len(G),net_clv_pts=None,ci_lo=float(lo),ci_hi=float(hi),p_value=pv,mean=float(s0),preregistered=True))
m=P<.06;k=Y[m].sum();n=m.sum();w=wilson(k,n);from math import comb
# binomial two-sided approx via normal
pr=P[m].mean();z=(k-n*pr)/math.sqrt(n*pr*(1-pr));pl=math.erfc(abs(z)/math.sqrt(2))
res.append(dict(test='H2 longshot bin (p<0.06) obs vs pred hit rate',n_games=len(G),net_clv_pts=None,ci_lo=float(w[0]),ci_hi=float(w[1]),p_value=float(pl),mean=float(k/n-pr),preregistered=True))
# H3
fav=0;exp=0;n3=0;home=0;nh=0;hexp=0
for g in G:
    t=g['actualTeam'];a,h=g['a'],g['h'];tf=g['teamFirst']
    f=max(tf,key=tf.get);fav+= (t==f);exp+=tf[f];n3+=1
    home+=(t==h);hexp+=tf[h]
pr=exp/n3;z=(fav-exp)/math.sqrt(sum(max(tf.values())*(1-max(tf.values())) for tf in [g['teamFirst'] for g in G]))
p3=math.erfc(abs(z)/math.sqrt(2));print('fav team',fav,n3,fav/n3,pr,p3)
res.append(dict(test='H3 favored team scores first vs model mean',n_games=n3,net_clv_pts=None,ci_lo=float(wilson(fav,n3)[0]),ci_hi=float(wilson(fav,n3)[1]),p_value=float(p3),mean=float(fav/n3-pr),preregistered=True))
sd=math.sqrt(sum(g['teamFirst'][g['h']]*(1-g['teamFirst'][g['h']]) for g in G));z=(home-hexp)/sd;ph=math.erfc(abs(z)/math.sqrt(2))
print('home first',home,n3,home/n3,'model',hexp/n3,'vs 0.5 binom z',(home-n3/2)/math.sqrt(n3/4))
pb=math.erfc(abs((home-n3/2)/math.sqrt(n3/4))/math.sqrt(2))
res.append(dict(test='H3 home team scores first vs 0.5',n_games=n3,net_clv_pts=None,ci_lo=float(wilson(home,n3)[0]),ci_hi=float(wilson(home,n3)[1]),p_value=float(pb),mean=float(home/n3-.5),preregistered=True))
# H4
hit=0;ex=0;sv=0
for g in G:
    t=max(g['players'],key=lambda p:p[3]);hit+=(t[0]==g['actual']);ex+=t[3];sv+=t[3]*(1-t[3])
z=(hit-ex)/math.sqrt(sv);p4=math.erfc(abs(z)/math.sqrt(2));print('top player',hit,len(G),ex/len(G),p4)
res.append(dict(test='H4 top-ranked player hit rate vs mean p',n_games=len(G),net_clv_pts=None,ci_lo=float(wilson(hit,len(G))[0]),ci_hi=float(wilson(hit,len(G))[1]),p_value=float(p4),mean=float(hit/len(G)-ex/len(G)),preregistered=True))
print('sum of probs mean',np.mean([g['sum'] for g in G]),'ex-obs share starters',inl)
# halves
for nm,sel in (('Nov',lambda g:g['date']<'2026-12-01'),('Dec',lambda g:g['date']>='2026-12-01')):
    idx=[i for i,g in enumerate(G) if sel(g)];print(nm,len(idx),'H1 diff',d[idx].mean())
# fee table
fee=lambda P:math.ceil(0.07*P*(1-P)*100-1e-9)/100
print([(p,fee(p),round(fee(p)/p*100,1)) for p in (.03,.05,.08,.10,.15,.2)])
json.dump(res,open('results_full.json','w'),indent=1)
json.dump([{k:r[k] for k in('test','n_games','net_clv_pts','ci_lo','ci_hi','p_value','preregistered')} for r in res],open('results.json','w'),indent=1)
