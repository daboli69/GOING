import pickle,numpy as np,collections
from sklearn.linear_model import LogisticRegression
rows=[r for r in pickle.load(open('rows.pkl','rb')) if r['result'] in('won','lost') and r['provider']=='Kalshi' and r['pairedPrice']]
def imp(a):
    n=float(str(a).replace('+',''));return 100/(n+100) if n>0 else -n/(-n+100)
X=[];Y=[];S=[];G=[];Dt=[]
for r in rows:
    p=imp(r['price']);q=imp(r['pairedPrice']);sp=p+q-1
    mid=(p+1-q)/2
    X.append(mid);Y.append(1 if r['result']=='won' else 0);S.append(sp);G.append(r['game']);Dt.append(r['date'])
X=np.array(X);Y=np.array(Y);S=np.array(S)
print(len(X),'Kalshi graded legs with both sides; mean spread',S.mean().round(3))
ll=lambda p:-(Y*np.log(np.clip(p,1e-4,1-1e-4))+(1-Y)*np.log(1-np.clip(p,1e-4,1-1e-4))).mean()
print('LL mid',ll(X).round(4))
lg=lambda p:np.log(np.clip(p,1e-4,1-1e-4)/(1-np.clip(p,1e-4,1-1e-4)))
m=LogisticRegression(C=1e6).fit(lg(X).reshape(-1,1),Y);print('slope',m.coef_[0][0].round(3),'intercept',m.intercept_[0].round(3))
for lo,hi in [(0,.1),(.1,.2),(.2,.3),(.3,.4),(.4,.5),(.5,.6),(.6,.7),(.7,.8),(.8,.9),(.9,.95),(.95,1.0)]:
    k=(X>=lo)&(X<hi)
    if k.sum()>50:print(f'{lo:.2f}-{hi:.2f} n={k.sum():6d} mid {X[k].mean():.3f} hit {Y[k].mean():.3f}  diff {(Y[k].mean()-X[k].mean())*100:+.1f}')
for lim in(.02,.04,.08):
    k=S<=lim;print('spread<=',lim,k.sum(),'LL',-(Y[k]*np.log(np.clip(X[k],1e-4,1-1e-4))+(1-Y[k])*np.log(1-np.clip(X[k],1e-4,1-1e-4))).mean().round(4),'hit-mid',((Y[k]-X[k]).mean()*100).round(2))
