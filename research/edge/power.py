import math
from statistics import NormalDist
N=NormalDist()
fee=lambda P: math.ceil(0.07*P*(1-P)*100-1e-9)/100
print("price fee  breakeven-true-prob  edge-needed(pts)  roi-needed-at-fair")
for P in [.10,.20,.35,.50,.65,.80,.90]:
    f=fee(P);print(f"{P:.2f} {f:.2f} {P+f:.3f} {f*100:.1f} {f/(P+f)*100:.1f}%")
# sportsbook -110 two-way: breakeven 52.38%
print("DK -110 breakeven", 110/210)
# power: detect true ROI = +delta above zero (net of fees), alpha family-adjusted
def n_roi(P,delta,alpha,deff=2.0,power=.8):
    c=P+fee(P); p=c*(1+delta)   # true win prob giving net ROI delta
    sd=math.sqrt(p*(1-p))/c
    z=N.inv_cdf(1-alpha/2)+N.inv_cdf(power)
    return math.ceil((z*sd/delta)**2*deff)
def n_clv(sd,delta,alpha,deff=1.5,power=.8):
    z=N.inv_cdf(1-alpha/2)+N.inv_cdf(power); return math.ceil((z*sd/delta)**2*deff)
for k in [1,10]:
    a=.05/k
    print(f"family k={k}: ROI +3% at P=.5 n={n_roi(.5,.03,a)}; ROI +5% n={n_roi(.5,.05,a)}; at P=.2 ROI+5% n={n_roi(.2,.05,a)}")
    for sd in [.02,.04]:
        print(f"   CLV sd={sd}: detect +0.5pt n={n_clv(sd,.005,a)}, +1pt n={n_clv(sd,.01,a)}")
