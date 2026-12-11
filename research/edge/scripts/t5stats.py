import sys,json,random,math
sys.path.insert(0,'.')
R=json.load(open('raw/t5-rows.json'))
R=[r for r in R if r['res'] in('yes','no')]
random.seed(11)
def clus(rows,f,key='game',B=4000):
    g={}
    for r in rows:g.setdefault(r[key],[]).append(f(r))
    ks=list(g);n=sum(len(v) for v in g.values());m=sum(sum(v) for v in g.values())/n
    bs=[]
    for _ in range(B):
        s=[random.choice(ks) for _ in ks];tot=sum(sum(g[k]) for k in s);cnt=sum(len(g[k]) for k in s);bs.append(tot/cnt)
    bs.sort();p=sum(b<=0 for b in bs)/B
    return m,bs[int(.025*B)],bs[int(.975*B)],p,n,len(ks)
out={}
def show(name,rows,f,key='game'):
    if not rows:print(name,'n=0');return
    m,lo,hi,p,n,k=clus(rows,f,key);out[name]=dict(mean=m,lo=lo,hi=hi,p=p,n=n,clusters=k)
    print(f"{name:55s} mean {m:+.4f} ({lo:+.4f},{hi:+.4f}) p={p:.3f} n={n} clusters={k}")
Y=[r for r in R if r['taker']=='yes']
show('YES price minus pricer fair',Y,lambda r:r['yp']-r['fair'])
show('YES price minus independence',Y,lambda r:r['yp']-r['ind'])
show('pricer fair minus independence',R,lambda r:r['fair']-r['ind'])
# value of each traded side, at pricer fair and at independence
show('value at pricer fair, all trades (fair-cost-fee)',R,lambda r:r['valueFair'])
flag=[r for r in R if r['valueFair']>=.02]
show('value at pricer fair, flagged cheap (>=.02)',flag,lambda r:r['valueFair'])
show('realized return, flagged cheap',flag,lambda r:((1 if r['won'] else 0)-r['cost']-__import__('math').ceil(0.07*r['cost']*(1-r['cost'])*100-1e-9)/100)/r['cost'])
show('realized minus pricer, flagged (won-fairside)',flag,lambda r:(1 if r['won'] else 0)-(r['fair'] if r['taker']=='yes' else 1-r['fair']))
flagI=[r for r in R if r['valueInd']>=.02]
show('value at independence, flagged cheap',flagI,lambda r:r['valueInd'])
# NO side: since YES is overpriced vs fair, buying NO
NO=[dict(r,c=1-r['yp']) for r in R]
def nov(r):
    c=1-r['yp'];f=math.ceil(0.07*c*(1-c)*100-1e-9)/100;return (1-r['fair'])-c-f
show('buy NO at traded price: value at pricer fair',R,nov)
def nor(r):
    c=1-r['yp'];f=math.ceil(0.07*c*(1-c)*100-1e-9)/100;return ((1 if r['res']=='no' else 0)-c-f)/c
show('buy NO at traded price: realized return',R,nor)
# calibration: combo-level
C={}
for r in R:C.setdefault(r['combo'],r)
cs=list(C.values())
for k in('yp','fair','ind'):
    print('combo-level mean',k,round(sum(c[k] for c in cs)/len(cs),4))
print('combo-level YES hit rate',round(sum(c['res']=='yes' for c in cs)/len(cs),4),'combos',len(cs))
def ll(c,k):p=min(max(c[k],1e-4),1-1e-4);return -math.log(p if c['res']=='yes' else 1-p)
for k in('yp','fair','ind'):print('combo log loss',k,round(sum(ll(c,k) for c in cs)/len(cs),4))
show('combo log loss: pricer minus traded price (combo level)',cs,lambda c:ll(c,'fair')-ll(c,'yp'))
json.dump(out,open('raw/t5-results.json','w'),indent=1)
show('realized minus independence, flagged by independence',flagI,lambda r:(1 if r['won'] else 0)-(r['ind'] if r['taker']=='yes' else 1-r['ind']))
show('realized return, flagged by independence',flagI,lambda r:((1 if r['won'] else 0)-r['cost']-math.ceil(0.07*r['cost']*(1-r['cost'])*100-1e-9)/100)/r['cost'])
# per-game NO return to show concentration
g={}
for r in R:g.setdefault(r['game'],[]).append(nor(r))
for k,v in g.items():print(k,len(v),round(sum(v)/len(v),3))
json.dump(out,open('raw/t5-results.json','w'),indent=1)
