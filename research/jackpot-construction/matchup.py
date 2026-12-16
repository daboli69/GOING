"""Do matchup and form signals make Overs hit more often than Kalshi's price says? Signals and splits fixed before
looking. Discovery: Nov 13-30; confirmation: Dec 1-16. Measure: hits / fair chance (Kalshi ask, band-calibrated),
favorable minus unfavorable. Intervals resample whole dates. BH at 10% across signals on the confirmation half."""
import json,math,random,collections
L=[json.loads(l) for l in open('legs-ctx.jsonl')]
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
KCAL=[(-1e9,-1000,.986),(-1000,-500,1.005),(-500,-300,1.0),(-300,-150,.998),(-150,150,1.003),(150,400,.971),(400,1000,.936),(1000,1e9,.82)]
def fair(p):
    a=int(str(p).replace('+',''))
    for lo,hi,c in KCAL:
        if lo<=a<hi: return min(.995,imp(p)*c)
for r in L: r['f']=fair(r['price'])
def terc(key,rows):
    v=sorted(r[key] for r in rows if isinstance(r[key],(int,float))); return v[len(v)//3],v[2*len(v)//3]
fav=lambda rk: rk is not None
SIG={}
def top3(rk): return rk and rk['total']>=3 and rk['rank']>rk['total']-rk['total']//3
def bot3(rk): return rk and rk['total']>=3 and rk['rank']<=rk['total']//3
for r in L:
    r['typeRankD']=r['typeRank']; r['posRankD']={'rank':r['posRank'],'total':r['posTotal']} if r['posRank'] else None
    r['gap']=(r['avg']-r['line'])/max(r['line'],.5) if r['avg'] is not None else None
    r['formEdge']=r['l10']-r['f'] if r['l10'] is not None else None
P=terc('pace',L); T=terc('total',L); G=terc('gap',L); F=terc('formEdge',L)
SIG={
 'Defense vs position (worst third vs best third)':(lambda r:top3(r['posRankD']),lambda r:bot3(r['posRankD'])),
 'Defense vs player type (worst third vs best third)':(lambda r:top3(r['typeRankD']),lambda r:bot3(r['typeRankD'])),
 'Pace (fastest third vs slowest third)':(lambda r:r['pace']>=P[1],lambda r:r['pace']<=P[0]),
 'Game total (highest third vs lowest third)':(lambda r:r['total'] is not None and r['total']>=T[1],lambda r:r['total'] is not None and r['total']<=T[0]),
 'Reads (more for than against vs the reverse)':(lambda r:r['readsFor']>r['readsAgainst'],lambda r:r['readsAgainst']>r['readsFor']),
 'Teammates out (2 or more vs none)':(lambda r:r['absences']>=2,lambda r:r['absences']==0),
 'Recent minutes trend (up 2+ vs down 2+)':(lambda r:(r['roleMinutes'] or 0)>=2,lambda r:r['roleMinutes'] is not None and r['roleMinutes']<=-2),
 'Season average above line (top third vs bottom third)':(lambda r:r['gap'] is not None and r['gap']>=G[1],lambda r:r['gap'] is not None and r['gap']<=G[0]),
 'Last-10 hit rate above price (top third vs bottom third)':(lambda r:r['formEdge']>=F[1],lambda r:r['formEdge']<=F[0]),
 'Close game (spread 4 or less vs 10 or more)':(lambda r:r['spread'] is not None and abs(r['spread'])<=4,lambda r:r['spread'] is not None and abs(r['spread'])>=10),
}
rnd=random.Random(11)
def ratio(rows): 
    f=sum(r['f'] for r in rows); return sum(r['won'] for r in rows)/f if f else float('nan')
def diff_ci(rows,a,b):
    byd=collections.defaultdict(list)
    for r in rows: byd[r['date']].append(r)
    ds=list(byd); out=[]
    for _ in range(1000):
        s=[r for d in (rnd.choice(ds) for _ in ds) for r in byd[d]]
        A=[r for r in s if a(r)]; B=[r for r in s if b(r)]
        if A and B: out.append(ratio(A)-ratio(B))
    out.sort(); n=len(out)
    p=2*min(sum(x<=0 for x in out),sum(x>=0 for x in out))/n
    return out[int(.025*n)],out[int(.975*n)],min(1,p)
halves={'Nov 13-30 (discovery)':[r for r in L if r['date']<'2026-12-01'],'Dec 1-16 (confirmation)':[r for r in L if r['date']>='2026-12-01']}
res={}
for name,(a,b) in SIG.items():
    res[name]={}
    for h,rows in halves.items():
        A=[r for r in rows if a(r)]; B=[r for r in rows if b(r)]
        lo,hi,p=diff_ci(rows,a,b)
        res[name][h]={'fav_n':len(A),'fav':ratio(A),'unfav_n':len(B),'unfav':ratio(B),'diff':ratio(A)-ratio(B),'ci':[lo,hi],'p':p}
# BH on confirmation p-values for signals whose discovery difference was positive
cand=[(n,res[n]['Dec 1-16 (confirmation)']['p']) for n in res if res[n]['Nov 13-30 (discovery)']['diff']>0]
cand.sort(key=lambda x:x[1]); m=len(cand); passed=set()
for i,(n,p) in enumerate(cand,1):
    if p<=.10*i/m: passed={c[0] for c in cand[:i]}
for n in res:
    d=res[n]['Nov 13-30 (discovery)']; c=res[n]['Dec 1-16 (confirmation)']
    print(f"{n}\n   Nov: favorable {d['fav']:.3f} (n={d['fav_n']}) vs {d['unfav']:.3f} (n={d['unfav_n']}) diff {d['diff']:+.3f} [{d['ci'][0]:+.3f},{d['ci'][1]:+.3f}]"
          f"\n   Dec: favorable {c['fav']:.3f} (n={c['fav_n']}) vs {c['unfav']:.3f} (n={c['unfav_n']}) diff {c['diff']:+.3f} [{c['ci'][0]:+.3f},{c['ci'][1]:+.3f}] p={c['p']:.3f}  {'CONFIRMED' if n in passed and c['diff']>0 else ''}")
json.dump({'results':res,'confirmed':sorted(passed)},open('matchup.json','w'),indent=1)
