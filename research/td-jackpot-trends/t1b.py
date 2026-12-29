import pickle,numpy as np,pandas as pd,datetime as dt
from t1 import CP,D
from truth import res as tres,POS
import json
A=pickle.load(open('a.pkl','rb'));ip=lambda a:None if a is None else (100/(a+100) if a>0 else -a/(-a+100))
dec=lambda a:np.nan if a is None else 1/ip(a)
def res(r,b):
    v=[x[0] for x in r.values() if x[0]]
    return 'won' if 'won' in v else 'lost' if 'lost' in v else 'void' if v else None
# conflicts lost/won between books: use DK/Fanatics agreement else drop
def res2(r):
    s={k:x[0] for k,x in r.items() if x[0]}
    bk=[s[b] for b in('fanatics','draftkings') if s.get(b) in('won','lost')]
    if len(bk)==2 and bk[0]!=bk[1]:return None
    return bk[0] if bk else s.get('kalshi') if s.get('kalshi') in('won','lost') else ('void' if 'void' in s.values() else None)
K={}
for r in A:
    if r['book']=='kalshi':K[r['game'],r['p']]=r
rows=[]
for r in A:
    if 'dst' in r['p'] or r['nm'].endswith('D/ST'):continue
    k=K.get((r['game'],r['p']));f=None
    if k:
        y,n=k['px'][9],k['un'][9]
        if y is not None and n is not None:
            a,b=ip(y),1-ip(n)
            if 0<=a-b<=.06:f=(a+b)/2
    rows.append(dict(game=r['game'],ko=r['ko'],book=r['book'],p=r['p'],res=tres(r['p'],r['ko'],r['res'].get(r['book'],(None,))[0]),pos=POS.get(r['p']),fair=f,**{f'd{c}':dec(x) for c,x in zip(CP,r['px'])},opent=(r['tip']-r['open'][0])/60,openp=dec(r['open'][1])))
T=pd.DataFrame(rows);T.to_pickle('T.pkl')
if __name__=='__main__':
    print(len(T),T.groupby('book').res.value_counts().unstack());print(T[T.res!='void'].groupby('book').fair.agg(['size','count']))
    def se(d,g):
        x=d-d.mean();s=x.groupby(g).sum();n=s.size;return np.sqrt((s**2).sum()*n/(n-1))/len(d)
    def run(b,lo,hi):
        B=T[T.book==b];C=B[[f'd{c}' for c in CP]];first=C.bfill(axis=1).iloc[:,0]
        print(f'\n== {b} price {lo} to {hi}')
        for c in CP:
            d=B[f'd{c}'];q=B[d.between(lo,hi)];sit=(q.res=='void').mean()
            # selection: by the checkpoint price, and by the 90 minute price; both shown
            P=B[(B.res!='void')&d.notna()&B.d90.notna()&(np.sqrt(d*B.d90)).between(lo,hi)];F=P[P.fair.notna()]
            if len(F)<100:print(c/60,'few',len(F));continue
            v,v0=F[f'd{c}']*F.fair,F.d90*F.fair;dv=v-v0;w=(P.res=='won');dr=P[f'd{c}']*w-P.d90*w
            tick=v.mean()**3/11*(1-sit)**3
            print(f'{c/60:6.1f}h n {len(F):4d} g {F.game.nunique()} value {100*v.mean():.1f} at90 {100*v0.mean():.1f} diff {100*dv.mean():+.2f} t {dv.mean()/(se(dv,F.game)+1e-12):+.1f} | ret {100*(P[f"d{c}"]*w).mean():.1f} vs {100*(P.d90*w).mean():.1f} diff {100*dr.mean():+.2f} t {dr.mean()/(se(dr,P.game)+1e-12):+.1f} | sit {100*sit:.1f}% of {len(q)} | ticket {100*tick:.2f}%')
    for b in('fanatics','draftkings'):
        for lo,hi in((1,99),(1,4.5),(1,2.5),(2.5,4),(4,99)):run(b,lo,hi)
