from frozen import *;import json
from math import erf
cdf=lambda z:.5*(1+erf(z/2**.5))
g,r,q,qro=load()
last={};ex1=[]
o=set(zip(r.season[r.out],r.week[r.out],r.id[r.out]))
for s,w,h,a,hq,aq in zip(g.season,g.week,g.home,g.away,g.home_qb_id,g.away_qb_id):
    x=[]
    for t,k in((h,hq),(a,aq)):
        p=last.get(t,k);x.append(k if (s,w,p) in o or w==1 else p);last[t]=k if isinstance(k,str) else p
    ex1.append(x)
g['eh'],g['ea']=zip(*ex1)
g['A']=ex(KA*A(g));m=B(g,r,q,qro);g['B']=ex(KB*m);g['B_exp']=ex(KB*B(g,r,q,qro,2015,('eh','ea')));g['C']=ex(KC*C(g))
three=['A','B','C'];L=np.c_[tuple(lo(g[n]) for n in three)];g['AVG']=ex(L.mean(1));g['AVG_exp']=ex((L[:,0]+lo(g.B_exp)+L[:,2])/3)
d=g.y.notna()&(g.season>=2015);old=(g.season<=2023)&d;y=g.y;ok=(g.season<=2023)&g.y.notna()&g.spread_line.notna()
b=logit_fit(np.c_[np.ones(ok.sum()),g.spread_line[ok]],y[ok].values);g['fav']=ex(b[0]+b[1]*g.spread_line)
X=np.c_[np.ones(len(g)),L];w=logit_fit(X[old],y[old].values);g['FIT']=ex(X@w);print('fitted weights',w.round(3))
f=json.load(open('feed.json'));six={x['game_id']:(x.get('forecast') or {}) for x in f['games'] if x.get('final_score')}
g['SIX']=[((six.get(i) or {}).get('champion') or {}).get('p_home',np.nan) for i in g.game_id]
g['late']=[(six.get(i) or {}).get('timeliness') for i in g.game_id];print('feed',f['generated_at'],len(six),g[g.SIX.notna()].late.value_counts().to_dict())
hit=lambda p,y:((p>.5)==(y>.5))*1.
def fh(d):return np.where(d.spread_line==0,.5,hit(ex(d.spread_line),d.y))
def table(lab,d,names,ref):
    print(f'\n{lab}: {len(d)} games. Favorite {100*fh(d).mean():.1f}% LL {LL(d.y,d.fav).mean():.4f}')
    for n in names:
        a=LL(d.y,d[n])-LL(d.y,d[ref]);h=100*(hit(d[n],d.y)-(fh(d) if ref=='fav' else hit(d[ref],d.y)));z=[]
        for v in(a,pd.Series(np.asarray(h),index=d.index)):u=(v-v.mean()).groupby(d.w).sum();k=len(u);z+=[v.mean(),np.sqrt((u**2).sum()*k/(k-1))/len(d)]
        sl=logit_fit(np.c_[np.ones(len(d)),lo(d[n])],d.y.values)[1];hp=(fh(d) if n=='fav' else hit(d[n],d.y)).mean()
        print(f'  {n:8}{100*hp:5.1f}% LL {LL(d.y,d[n]).mean():.4f} Brier {((d[n]-d.y)**2).mean():.4f} slope {sl:.2f} | vs {ref} LL {z[0]:+.4f} ({z[1]:.4f}) p1 {cdf(z[0]/z[1]) if z[1] else .5:.4f} winners {z[2]:+.1f} ({z[3]:.1f})')
N=three+['AVG','FIT','B_exp','AVG_exp'];h=g[d&(g.season>=2024)]
table('OLDER (2015-23, settings chosen here)',g[old],N,'fav');table('HELD BACK',h,N,'fav')
for s in(2024,2025,2026):table(str(s),h[h.season==s],N,'fav')
table('SIX-MODEL GAMES',h[h.SIX.notna()],['fav']+N+['SIX'],'SIX')
g.to_pickle('judged.pkl')
