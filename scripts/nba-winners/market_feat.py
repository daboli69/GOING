import numpy as np
FNAMES=['kf','sl','tr','hc','sd','dv1','dv2','dvE','dvv1','db1','db2','dbE','dbb','kv1xb2b','late_kf','late_sl','tot','dtot','rh','ra','gn','v1h','v1a','trh','tra','kfxtot','volh','vola','tdiff']
def feats(g,p,o):
    """per-game features from earlier dates. o: filter output, o[:,0]=predicted line"""
    n=len(g);L=-g.home_spread_close.values.astype(float);T=g.total_close.values.astype(float);M=(g.home_score-g.away_score).values.astype(float)
    h,a,d,s=p['h'],p['a'],p['d'],p['s']
    V1=np.zeros(30);V2=V1.copy();VE=V1.copy();VOL=V1+2.;B1=V1.copy();B2=V1.copy();BE=V1.copy();BL=V1.copy();LB=V1.copy();TR=V1.copy()
    tb=215.;F=np.zeros((n,len(FNAMES)));cs=None;k=0
    while k<n:
        if s[k]!=cs:
            cs=s[k]
            for z in(V1,V2,VE,B1,B2,BE,BL,LB): z[:]=0
            TR*=.5
        e=k
        while e<n and d[e]==d[k]: e+=1
        for i in range(k,e):
            H,A=h[i],a[i];gn=p['GN'][i].min();late=max(0,(gn-60)/22);tot=tb+TR[H]+TR[A]
            F[i]=[o[i,0],o[i,1],o[i,2],o[i,3],o[i,4]**.5,V1[H]-V1[A],V2[H]-V2[A],VE[H]-VE[A],V1[H]*LB[H]-V1[A]*LB[A],B1[H]-B1[A],B2[H]-B2[A],BE[H]-BE[A],
              BL[H]-BL[A],V1[H]*(p['R'][i,0]==1)-V1[A]*(p['R'][i,1]==1),late*o[i,0],late*o[i,1],tot,TR[H]-TR[A],p['R'][i,0],p['R'][i,1],gn,V1[H],V1[A],0,0,o[i,0]*(tot-220)/20,VOL[H],VOL[A],TR[H]*TR[A]/10]
        for i in range(k,e):
            if not np.isfinite(L[i]+T[i]+M[i]): continue
            H,A=h[i],a[i];v=np.clip(L[i]-o[i,0],-10,10);b=np.clip(M[i]-L[i],-25,25);r=T[i]-tb-TR[H]-TR[A]
            tb+=.01*r;TR[H]+=.09*r;TR[A]+=.09*r
            for t,q in((H,1),(A,-1)):
                V2[t]=V1[t];V1[t]=q*v;VE[t]=.7*VE[t]+.3*q*v;VOL[t]=.9*VOL[t]+.1*abs(v)
                B2[t]=B1[t];B1[t]=q*b;BE[t]=.8*BE[t]+.2*q*b;BL[t]=.95*BL[t]+.05*q*b
                LB[t]=p['R'][i,0 if q>0 else 1]==1
        k=e
    return F
