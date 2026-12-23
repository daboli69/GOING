# Parts A and B of PREREG.md.  python3 legs.py DIR   (nfl-parlay-legs-*.json, sp2026.csv, games.csv)
import json,glob,sys,math,collections,csv
import numpy as np
D=sys.argv[1];imp=lambda a:(lambda n:100/(n+100) if n>0 else -n/(-n+100))(float(str(a).replace('+','')))
lg=lambda p:np.log(p/(1-p));sg=lambda x:1/(1+np.exp(-x))
rows=[]
for f in sorted(glob.glob(D+'/nfl-parlay-legs-2026*.json')):rows+=json.load(open(f))
side=collections.defaultdict(dict)
for l in rows:
    if l['stat']!='Anytime TD' or l['provider']!='Kalshi' or not l['capturedAt']<l['tip'] or l['date']>'2026-12-21':continue
    k=(l['game'],l['player']);o=side[k].get(l['side'])
    if not o or o['capturedAt']<l['capturedAt']:side[k][l['side']]=l
R=[]
for (g,p),s in side.items():
    o=s.get('Over');u=s.get('Under')
    if not o or o['result'] not in('won','lost'):continue
    a=imp(o['price']);b=imp(u['price']) if u else None
    R.append(dict(game=g,week=int(g.split('_')[1]),team=o['team'],y=int(o['result']=='won'),ask=a,mid=(a+1-b)/2 if b is not None and 0<=a+b-1<=.06 else None,date=o['date'],pid=p))
y=np.array([r['y'] for r in R]);ask=np.array([r['ask'] for r in R]);wk=np.array([r['week'] for r in R]);gm=np.array([r['game'] for r in R])
c0=sg(lg(ask)-.10);mid=np.array([r['mid'] if r['mid'] is not None else np.nan for r in R]);c2=np.where(np.isnan(mid),c0,np.clip(mid,.003,.997))
def cl(v):
    t=collections.defaultdict(float)
    for a,g in zip(v,gm if len(v)==len(gm) else gsub):t[g]+=a
    t=np.array(list(t.values()));n=len(v);m=np.mean(v);return m,math.sqrt(((t-t.mean())**2).sum()*len(t)/(len(t)-1))/n
if __name__=='__main__':
    print(len(R),'legs',len(set(gm)),'games; midpoint available on',int((~np.isnan(mid)).sum()))
    print('\nA1. week: legs, games, stated (C0), scored, gap (clustered se)')
    for w in sorted(set(wk)):
        k=wk==w;gsub=gm[k];m,s=cl((y-c0)[k]);print(f'  {w}: {k.sum():4d} {len(set(gsub)):3d}  {c0[k].mean():.3f} {y[k].mean():.3f}  {100*m:+.1f} ({100*s:.1f})')
    for n,k in (('Nov 15 to Dec 9',np.array([r['date']<'2026-12-10' for r in R])),('Dec 10 to 21',np.array([r['date']>='2026-12-10' for r in R])),('all',np.ones(len(R),bool))):
        gsub=gm[k];m,s=cl((y-c0)[k]);print(f'  {n}: {k.sum()} legs, gap {100*m:+.1f} (se {100*s:.1f}, t {m/s:+.1f})')
    print('\nB. leave one week out')
    def fit(x,yy,slope):
        a,b=0.,1.
        for _ in range(50):
            p=sg(a+b*x);w=p*(1-p)
            if slope:
                H=np.array([[w.sum(),(w*x).sum()],[(w*x).sum(),(w*x*x).sum()]]);d=np.linalg.solve(H,[(yy-p).sum(),((yy-p)*x).sum()]);a+=d[0];b+=d[1]
            else:a+=(yy-p).sum()/w.sum()
        return a,b
    P={'C0 now':c0,'C1 ask':ask,'C2 midpoint':c2}
    for n,sl in(('C3 +constant',False),('C4 +constant, slope',True)):
        p=np.zeros(len(y))
        for w in set(wk):
            tr=wk!=w;a,b=fit(lg(c2[tr]),y[tr],sl);p[~tr]=sg(a+b*lg(c2[~tr]))
        P[n]=p;print('  ',n,'fit on all:',np.round(fit(lg(c2),y,sl),3))
    ll=lambda p:-(y*np.log(p)+(1-y)*np.log(1-p))
    for n,p in P.items():
        m,s=cl(ll(P['C0 now'])-ll(p));m2,s2=cl(ll(c2)-ll(p));print(f'  {n:22s} log loss {ll(p).mean():.5f}  average error {100*(y.mean()-p.mean()):+.1f}  gain over C0 {1000*m:+.2f}e-3 (t {m/s if s else 0:+.1f})  over C2 (t {m2/s2 if s2 else 0:+.1f})')
