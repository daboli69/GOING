import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
import collections
E=json.load(open(R+'t3-events.json'));C=json.load(open(R+'candles-t3.json'))
def mid_at(c,t):
    q=quote_at(c,t)
    return None if not q or t-q[2]>900 else prop(q[1],1-q[0])
shares=collections.defaultdict(list);pre=[];bets=[];bets0=[];moves=[]
for e in E:
    T=e['t'];st=ts(e['start'])
    for tk in e['mates']:
        c=C.get(tk) or []
        p0=mid_at(c,T-60);ph=mid_at(c,T-3600);cl=close_at(c,st)
        if p0 is None or not cl: continue
        pc=prop(cl[1],1-cl[0]);mv=pc-p0;moves.append(mv)
        if abs(mv)>=.02:
            for k in (5,15,30,60):
                pk=mid_at(c,T+k*60)
                if pk is not None: shares[k].append((pk-p0)/mv)
            if ph is not None: pre.append((p0-ph)/mv)
        for lag,store in ((15,bets),(0,bets0)):
            q=quote_at(c,T+lag*60)
            if q and q[2]>=T+lag*60-60 and q[2]<st:
                a=q[1];f=fee(a);store.append(dict(game=e['event'],clv=pc-a-f,gross=pc-a))
print('events',len(E),'teammate markets with quotes',len(moves))
print('mean move report->close %+.4f, share of moves up %.2f, |move|>=2pt: %d'%(np.mean(moves),np.mean([m>0 for m in moves]),sum(abs(m)>=.02 for m in moves)))
for k,v in shares.items(): print('share of eventual move done %3d min after report: median %.2f mean %.2f n %d'%(k,np.median(v),np.mean(v),len(v)))
print('move in the hour BEFORE the report, as share of report->close move: median %.2f'%np.median(pre))
def clus(rs,k):
    g=collections.defaultdict(list)
    for r in rs:g[r['game']].append(r[k])
    G_=list(g.values());n=sum(len(x) for x in G_);m=sum(sum(x) for x in G_)/n
    v=len(G_)/(len(G_)-1)*sum((sum(x)-m*len(x))**2 for x in G_)/n**2
    from statistics import NormalDist
    return n,m,m-1.96*v**.5,m+1.96*v**.5,1-NormalDist().cdf(m/v**.5)
for nm,b in (('buy teammate YES at report time',bets0),('buy teammate YES 15 min after report',bets)):
    n,m,lo,hi,p=clus(b,'clv');_,g,_,_,_=clus(b,'gross')
    print(f'{nm}: n={n} gross CLV {g:+.4f} net CLV {m:+.4f} [{lo:+.4f},{hi:+.4f}] p={p:.3f}')
json.dump(dict(p_clv=clus(bets,'clv')[4],median15=float(np.median(shares[15])),n=len(bets)),open(R+'t3-results.json','w'))
