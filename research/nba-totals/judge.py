# Grades the three programs and their average. python3 judge.py GAMES.csv A.csv B.csv C.csv [FACTS_DIR]   (rules: PREREG.md)
import sys,json,math,numpy as np,pandas as pd
from scipy.stats import norm,binomtest
from scipy.optimize import minimize
g=pd.read_csv(sys.argv[1],dtype={'game_id':str});g['dev']=g.home_score+g.away_score-g.total_close;out={}
for n,f in zip('ABC',sys.argv[2:5]):
    p=pd.read_csv(f,dtype={'game_id':str}).drop_duplicates('game_id').set_index('game_id');assert g.game_id.isin(p.index).all(),n
    for c in('edge','p_over','bet'):g[c+n]=g.game_id.map(p[c]).astype(float)
    g['z'+n]=g['edge'+n]/g.loc[(g.season<2025)&(g['edge'+n]!=0),'edge'+n].std()
g['edgeALL']=g[['zA','zB','zC']].mean(axis=1)
old=g.season<2025;late=~old
def slope(d,c):
    x=d[c]-d[c].mean();y=d.dev-d.dev.mean();b=(x*y).sum()/(x*x).sum();u=(x*(y-b*x)).groupby(d.date).sum();return b,b*(x*x).sum()/math.sqrt((u**2).sum())
def rec(d,c):
    d=d[(d.dev!=0)&(d[c]!=0)];w=int((np.sign(d.dev)==np.sign(d[c])).sum());return w,len(d)
fm=lambda w,n:f'{w}-{n-w} ({100*w/max(n,1):.1f}%)' + (f' [{100*binomtest(w,n).proportion_ci().low:.0f} to {100*binomtest(w,n).proportion_ci().high:.0f}]' if n else '')
for n in('A','B','C','ALL'):
    for lab,m in(('older',old),('HELD BACK',late),*((str(y),g.season==y) for y in(2025,2026,2027))):
        d=g[m];b,t=slope(d,'edge'+n);line=f"{n:3} {lab:9} slope {b:+.2f} t {t:+.2f} | all sides {fm(*rec(d,'edge'+n))}"
        r=dict(slope=b,t=t,all=rec(d,'edge'+n))
        cut=d['edge'+n].abs().quantile(.9);r['top']=rec(d[d['edge'+n].abs()>=cut],'edge'+n);line+=f" | top 10% {fm(*r['top'])}"
        if n!='ALL':
            q=d[d.dev!=0];p=q['p_over'+n].clip(.01,.99);r['bets']=rec(d[d['bet'+n]>0],'edge'+n);r['logloss']=float(-(np.where(q.dev>0,np.log(p),np.log(1-p))).mean()-math.log(2));line+=f" | bets {fm(*r['bets'])} | log loss vs 50% {r['logloss']:+.4f}"
        out[n+' '+lab]=r;print(line)
s=np.sign(g[['edgeA','edgeB','edgeC']]);agree=(s.sum(axis=1).abs()==3)
for lab,m in(('older',old),('HELD BACK',late)):r=[rec(g[m&agree],'edgeALL'),rec(g[m&~agree],'edgeALL')];out['agree '+lab]=r;print(lab,'all three agree',fm(*r[0]),'| not',fm(*r[1]))
print('correlation of edges, held back\n',g.loc[late,['edgeA','edgeB','edgeC']].corr().round(2).to_string());ps=sorted((norm.sf(out[n+' HELD BACK']['t']),n) for n in 'ABC');print('Holm',[(n,round(min(1,p*(3-i)),3)) for i,(p,n) in enumerate(ps)])
if len(sys.argv)>5:
    E=g.set_index('game_id');sd=E.edgeALL[old.values].std();soft=lambda z:(lambda e:e/e.sum())(np.exp(z-z.max()))
    for k,mn in(('pra',25),('pts',18),('reb',8),('ast',5)):
        P=[];N=[]
        for y in range(2019,2028):
            for date,n,best,rows in json.load(open(f'{sys.argv[5]}/facts-{y}.json')):
                R=[(r[10][k],E.edgeALL.get(r[2],0)/sd,E.dev.get(r[2],0)) for r in rows]
                P+=[(y,date,s[3]-s[0],e,dv) for s,e,dv in R if s[0]>=mn]
                F=[(s,e) for s,e,_ in R if s[1]>.0005 or s[3]==best[k]];w=np.array([s[3]==best[k] for s,_ in F],float)
                if n>=3 and len(R)>=40 and w.sum():N.append((y,np.log([max(s[1],1e-4) for s,_ in F]),np.array([[int(c) for c in s[4]] for s,_ in F],float),np.array([e for _,e in F]),w/w.sum()))
        P=pd.DataFrame(P,columns=['y','date','res','e','dv']);P['dev']=P.res
        for lab,m in(('older',P.y<2025),('HELD BACK',P.y>=2025)):b,t=slope(P[m],'e');print(k,lab,f'player result per 1 sd of combined edge {b:+.2f} t {t:+.2f} n {m.sum()}');out[f'{k} {lab}']=[b,t]
        nx=N[0][2].shape[1]
        def fit(T,new):
            M=[np.column_stack([a,X]+([e] if new else [])) for _,a,X,e,_ in T];pen=np.r_[0,np.full(nx,30.),[0]*new]
            def f(w):
                L=0;G=np.zeros(len(pen))
                for t,A in zip(T,M):q=soft(A@w);L-=(t[4]*np.log(np.maximum(q,1e-12))).sum();G-=A.T@(t[4]-q)
                return L+(pen*w*w).sum()/2,G+pen*w
            w0=np.zeros(len(pen));w0[0]=.8;return minimize(f,w0,jac=True,method='L-BFGS-B').x
        tr=[t for t in N if t[0]<2025];te=[t for t in N if t[0]>=2025];L={}
        for new in(0,1):
            w=fit(tr,new);L[new]=np.array([-(t[4]*np.log(np.maximum(soft(np.column_stack([t[1],t[2]]+([t[3]] if new else []))@w),1e-12))).sum() for t in te])
        d=L[0]-L[1];tt=d.mean()/(d.std(ddof=1)/math.sqrt(len(d)));print(k,f'leader model: today {L[0].mean():.4f} with edge {L[1].mean():.4f} t {tt:+.2f} nights {len(d)} weight {w[-1]:+.3f}');out[k+' leader']=[L[0].mean(),L[1].mean(),tt]
json.dump(out,open('/dev/stdout' if '-j' in sys.argv else sys.argv[2].rsplit('/',1)[0]+'/judged.json','w'),default=float)
