import numpy as np,pandas as pd
def logit(X,y,it=25,l2=1e-3):
    X=np.c_[np.ones(len(X)),X];b=np.zeros(X.shape[1])
    for _ in range(it):
        p=1/(1+np.exp(-X@b));W=p*(1-p);d=np.linalg.solve((X*W[:,None]).T@X+l2*np.eye(len(b)),X.T@(y-p)-l2*b);b+=d
        if abs(d).max()<1e-9:break
    return b
pred=lambda b,X:1/(1+np.exp(-(np.c_[np.ones(len(X)),X]@b)))
def eff(e,cl):   # mean residual, cluster t
    n=len(e)
    if n<50:return n,0,np.nan,np.nan
    m=e.mean();s=np.bincount(cl,weights=e-m);G=len(np.unique(cl));se=np.sqrt((s**2).sum()*G/max(G-1,1))/n
    return n,G,100*m,m/se
