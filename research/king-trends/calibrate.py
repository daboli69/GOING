# Spread of each board around its projection, and whether the starting chances are honest. python3 -I calibrate.py DATA
import json,math,sys
D=sys.argv[1];S=[x for y in range(2019,2028) for x in json.load(open(f'{D}/slates-{y}.json'))]
tr=[s for s in S if s['season']<2025];te=[s for s in S if s['season']>=2025];print(len(tr),len(te))
for k,m in (('pra',22),('pts',16),('reb',7),('ast',5)):
    R=[r for s in tr for r in s['b'][k]['rows'] if r[3]>=m and r[2]>.0005]
    print(k,len(R),'bias',round(sum(r[4]-r[3] for r in R)/len(R),2),'scale',round(math.sqrt(sum((r[4]-r[3])**2/r[3] for r in R)/len(R)),3))
    for n,X in (('train',tr),('test',te)):
        o=[]
        for a,b in ((.0005,.01),(.01,.03),(.03,.07),(.07,.15),(.15,.3),(.3,1)):
            q=[(r[2],(r[0] in s['b'][k]['ids'])/len(s['b'][k]['ids'])) for s in X for r in s['b'][k]['rows'] if a<=r[2]<b]
            o.append(f"{sum(x[0] for x in q):.0f}/{sum(x[1] for x in q):.0f}")
        top=[max(s['b'][k]['rows'],key=lambda r:r[2]) for s in X]
        ll=sum(-math.log(max(1e-4,sum(r[2] for r in s['b'][k]['rows'] if r[0] in s['b'][k]['ids']))) for s in X)/len(X)
        rank=[min(sorted(s['b'][k]['rows'],key=lambda r:-r[2]).index(r)+1 for r in s['b'][k]['rows'] if r[0] in s['b'][k]['ids']) if any(r[0] in s['b'][k]['ids'] for r in s['b'][k]['rows']) else 99 for s in X]
        N=len(X);print('  ',n,'exp/act by chance',o,'ll',round(ll,3),'top pick won',round(sum(r==1 for r in rank)/N,3),'exp',round(sum(t[2] for t in top)/N,3),'2-5',round(sum(1<r<=5 for r in rank)/N,3),'6-15',round(sum(5<r<=15 for r in rank)/N,3),'16+',round(sum(r>15 for r in rank)/N,3))
