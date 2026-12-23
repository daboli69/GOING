# Parts A3 and C of PREREG.md.  python3 pairs.py DIR
import sys,math,collections,csv,itertools
import numpy as np
from scipy import stats,optimize
sys.argv=[sys.argv[0],sys.argv[1]]
from legs import R,y,c0,ask,gm,sg,lg,cl
from scoring import rows,tds
D=sys.argv[1]
m,s=cl((lambda p:-(y*np.log(p)+(1-y)*np.log(1-p)))(c0)-(lambda p:-(y*np.log(p)+(1-y)*np.log(1-p)))(ask));print(f'C1 over C0: t {m/s:.3f}')
rng=np.random.default_rng(7);G=sorted(set(gm));idx={g:np.where(gm==g)[0] for g in G}
def scale(p,yy):   # constant on the log-odds that makes the average chance equal the hit rate
    return sg(lg(p)+optimize.brentq(lambda a:sg(lg(p)+a).mean()-yy.mean(),-2,2))
def pairs(gs,p):
    o={'mates':[0,0.,0],'opp':[0,0.,0]}
    for g in gs:
        i=idx[g];t=np.array([R[k]['team'] for k in i]);q=p[i];v=y[i]
        for a,b in itertools.combinations(range(len(i)),2):
            k=o['mates' if t[a]==t[b] else 'opp'];k[0]+=v[a]*v[b];k[1]+=q[a]*q[b];k[2]+=1
    return o
per=lambda p:{g:pairs([g],p) for g in G}
def report(name,gs):
    k=np.isin(gm,gs)
    for lab,p in(('as stated',c0),('single chances scaled to match',np.where(k,0,c0))):
        if lab!='as stated':p=c0.copy();p[k]=scale(c0[k],y[k])
        pp={g:pairs([g],p) for g in gs};out=[]
        for t in('mates','opp'):
            O=np.array([pp[g][t][0] for g in gs],float);E=np.array([pp[g][t][1] for g in gs]);n=sum(pp[g][t][2] for g in gs)
            b=[O[j].sum()/E[j].sum() for j in(rng.integers(0,len(gs),len(gs)) for _ in range(2000))];out.append(f'{t} {O.sum()/E.sum():.2f} [{np.quantile(b,.025):.2f}, {np.quantile(b,.975):.2f}] ({n} pairs)')
        print(f'  {name}, {lab}:',' | '.join(out))
print('\nA3. both scored / independent (model: teammates 0.90, opponents 1.03)')
date={r['game']:r['date'] for r in R}
report('Dec 10-21',[g for g in G if date[g]>='2026-12-10']);report('Nov 15-Dec 9',[g for g in G if date[g]<'2026-12-10']);report('all',G)
print('\nC. team touchdowns: fit 2019-2024, score 2025-2026')
def games(years):
    out=[]
    for yr in years:
        t=collections.defaultdict(list)
        for w,g,p,n,_ in rows(yr):t[g].append((p,n))
        out+=[v for v in t.values() if len(v)==2]
    return np.array(out,float)
tr,te=games(range(2019,2025)),games([2025,2026])
x_,w_=np.polynomial.hermite_e.hermegauss(40);w_=w_/w_.sum()
def ll(v,a,b,T,rho):
    mu=np.exp(a+b*np.log(np.maximum(3,v[:,:,0])));q=np.minimum(.95,mu/T);n=v[:,:,1]
    hi=stats.norm.ppf(np.clip(stats.binom.cdf(n,T,q),1e-12,1-1e-12));lo=stats.norm.ppf(np.clip(stats.binom.cdf(n-1,T,q),1e-12,1-1e-12))
    r=max(rho,0);s=math.sqrt(1-r);P=0
    for z,w in zip(x_,w_):
        f=stats.norm.cdf((hi-math.sqrt(r)*z)/s)-stats.norm.cdf((lo-math.sqrt(r)*z)/s);P=P+w*f[:,0]*f[:,1]
    return np.log(np.maximum(P,1e-12))
cur=(-3.118,1.2841,7,.14);best=None
for T in(7,8,9,10,12):
    if te[:,:,1].max()>T and T==7:pass
    f=optimize.minimize(lambda z:-ll(tr[tr[:,:,1].max(1)<=T] if False else np.dstack([tr[:,:,0],np.minimum(tr[:,:,1],T)]),z[0],z[1],T,z[2]).mean(),[-3.1,1.28,.1],method='Nelder-Mead',options=dict(maxiter=140,xatol=1e-3,fatol=1e-6))
    print(f'  tries {T}: a {f.x[0]:.3f} b {f.x[1]:.3f} link {f.x[2]:.3f}  train log likelihood {-f.fun:.5f}')
    if best is None or -f.fun>best[0]:best=(-f.fun,(f.x[0],f.x[1],T,max(f.x[2],0)))
cap=lambda v,T:np.dstack([v[:,:,0],np.minimum(v[:,:,1],T)])
d=ll(cap(te,7),*best[1][:2],best[1][2],best[1][3])-ll(cap(te,7),*cur);print(f'  refit {np.round(best[1],3)} vs current on {len(te)} held-out games: gain {d.mean():+.5f} a game, t {d.mean()/(d.std(ddof=1)/math.sqrt(len(d))):+.2f}')
