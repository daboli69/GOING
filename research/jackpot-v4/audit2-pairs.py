import sys,numpy as np,pandas as pd,itertools
sys.path.insert(0,'../f4');import lib
B=lib.board('held.csv.gz');B=B[((B.real==0)|(B.price_age_min<=90))&(B.void==0)].copy();B['c']=B.kalshi_mid.where(B.kalshi_mid.notna(),B.chance);B=B[B.c.between(.2,.8)]
r=[]
for (d,a),g in B.groupby(['date','athlete_id']):
    v=g[['s','side','c','won','game','decimal']].to_numpy()
    for x,y in itertools.combinations(range(len(v)),2):
        p,q=v[x],v[y]
        if p[0]==q[0] or p[1]!=q[1]:continue
        r.append((d,a,'+'.join(sorted((p[0],q[0]))),p[1],p[2]*q[2],p[3]*q[3]))
R=pd.DataFrame(r,columns=['d','a','k','side','p','w']);R['wt']=1/R.groupby(['d','a','k','side']).p.transform('size')
for c in('p','w'):R[c+'w']=R[c]*R.wt
for (k,s),g in R.groupby(['k','side']):
    n=g.groupby('d')[['pw','ww']].sum();b=[]
    rng=np.random.default_rng(1)
    for _ in range(300):
        i=rng.integers(0,len(n),len(n));z=n.iloc[i].sum();b.append(z.ww/z.pw)
    print(k,s,'player-nights',g.groupby(['d','a']).ngroups,'lift %.2f'%(n.ww.sum()/n.pw.sum()),'se %.2f'%np.std(b))
