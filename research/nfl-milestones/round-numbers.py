# Do players who need a round number get it more often? Fixed before looking: final two regular-season weeks, 1999-2025; season totals entering the game;
# needs 0.4 to 1.6 times his per-game average; the same players' and others' distance to "nothing" numbers is the comparison. Logit on log(need/avg).
import pandas as pd,numpy as np
from concurrent.futures import ProcessPoolExecutor
C=['player_id','player_display_name','season','week','season_type','team','passing_yards','passing_tds','rushing_yards','receiving_yards','receptions','rushing_tds','receiving_tds','def_sacks','carries','targets','attempts']
def rd(y):
    d=pd.read_csv(f'wk/{y}.csv',usecols=lambda c:c in C,low_memory=False);return d[d.season_type=='REG']
M={'rushing_yards':([1000,1500],[700,800,900,1100,1200,1300,1400],'carries'),'receiving_yards':([1000,1500],[700,800,900,1100,1200,1300,1400],'targets'),'receptions':([100],[60,70,80,90,110],'targets'),'passing_yards':([4000,5000],[3300,3600,3800,4200,4400,4600],'attempts'),'td':([10],[6,7,8,9,11,12,13],'touch'),'passing_tds':([30,40],[23,26,28,32,33,36],'attempts'),'def_sacks':([10],[6,7,8,9,11,12,13],None)}
if __name__=='__main__':
    with ProcessPoolExecutor(4) as e:D=pd.concat(e.map(rd,range(1999,2026)))
    D=D.fillna(0);D['td']=D.rushing_tds+D.receiving_tds;D['touch']=D.carries+D.targets
    last=D.groupby('season').week.transform('max');out=[]
    for back in (0,1):
        W=D[D.week==last-back];P=D[D.week<last-back].groupby(['season','player_id'])
        for s,(real,fake,use) in M.items():
            tot=P[s].sum();n=P[s].count();q=W.set_index(['season','player_id']);t=tot.reindex(q.index);g=n.reindex(q.index);avg=t/g
            u=P[use].mean().reindex(q.index) if use else None
            for k in real+fake:
                need=k-t;r=need/avg;ok=(need>0)&(r.between(.4,1.6))&(g>=8)
                x=pd.DataFrame(dict(s=s,back=back,k=k,real=int(k in real),r=r[ok],hit=(q[s][ok]>=need[ok]).astype(int),rel=(q[s]/avg)[ok]))
                if use:x['use']=(q[use]/u)[ok]
                out.append(x.reset_index())
    X=pd.concat(out);X['lr']=np.log(X.r)
    from sklearn.linear_model import LogisticRegression
    def fit(x):
        A=np.c_[x.lr,x.real];m=LogisticRegression(C=1e6).fit(A,x.hit);b=m.coef_[0]
        z=x.copy();p0=m.predict_proba(np.c_[z.lr,0*z.real])[:,1];return b[1],z[z.real==1].hit.mean(),p0[(z.real==1).to_numpy()].mean()
    rng=np.random.default_rng(1)
    for lab,x in [('ALL',X)]+[(s,X[X.s==s]) for s in M]+[('last week',X[X.back==0]),('week before',X[X.back==1]),('since 2015',X[X.season>=2015])]:
        ids=x.season.unique();b=[];
        for _ in range(60):
            y=pd.concat([x[x.season==i] for i in rng.choice(ids,len(ids))]);
            if y[y.real==1].hit.nunique()>1:f=fit(y);b.append(f[1]-f[2])
        f=fit(x);R=x[x.real==1];F=x[x.real==0]
        print(f"{lab:16s} real n {len(R):5d} hit {f[1]:.3f} expected {f[2]:.3f} extra {f[1]-f[2]:+.3f} se {np.std(b):.3f} | output vs avg {R.rel.mean():.2f} v {F.rel.mean():.2f}"+(f" usage {R.use.mean():.2f} v {F.use.mean():.2f}" if 'use' in x and R.use.notna().any() else ''))
    X.to_pickle('X.pkl')
