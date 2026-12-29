# Each handed-in lean on the held-back nights, once (HIGHS-PREREG.md, 4). python3 judge_high_leans.py FULL_DIR FOLDER_A FOLDER_B FOLDER_C
import sys,math,importlib.util,numpy as np,pandas as pd
from scipy.stats import norm
def mod(n,p):s=importlib.util.spec_from_file_location(n,p+'/predict.py');m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
D,A,B,C=sys.argv[1:5];K=['date','athlete_id','game_id'];c=mod('c',C).build(D);b=mod('b',B).features(D);x=c[K+['season','new_high','base','final','led','out_n','o_us','u5','s_tl','pmd']].merge(b[K+['out_new','out_mid','out_old','hot3','ts','back_from_layoff','last_mean_minus_mean']],on=K)
L={'2+ regulars out':(x.out_n>=2,1),'3+ regulars out':(x.out_n>=3,1),'2+ out and fast opponent':((x.out_n>=2)&(x.o_us>=1),1),'no regular out':(x.out_new+x.out_mid+x.out_old==0,-1),'recently out regulars worth 40+ PRA':(x.out_new+x.out_mid>=40,1),'fast opponent':(x.o_us>=2,1),'slow opponent':(x.o_us<=-1.5,-1),
 'bigger role last five':(x.u5>=.05,1),'threes not falling':(x.s_tl<=-.15,1),'better last season by 4+':(x.last_mean_minus_mean>=4,1),'cold shooting season':(x.ts<=.53,1),'hot last three':(x.hot3>=.6,1),'first game after 10+ days':(x.back_from_layoff==1,-1)}
o=[]
def z(d):s=(d.new_high-d.base).groupby(d.date).sum();return s.sum()/math.sqrt((s**2).sum())
for n,(m,s) in L.items():
    d,h=x[m&(x.season<2025)],x[m&(x.season>=2025)];w=h[h.final.between(.002,.04)];o.append((norm.sf(s*z(h)),n,f"older {d.new_high.sum()/d.base.sum():.2f}x | held back {h.new_high.sum()} vs {h.base.sum():.1f} of {len(h)} ({h.new_high.sum()/h.base.sum():.2f}x, z {z(h):+.1f}) | long shots won {w.led.sum()} vs {w.final.sum():.1f} of {len(w)}"))
run=0
for i,(p,n,t) in enumerate(sorted(o)):run=max(run,min(1,p*(len(o)-i)));print(f"{n:38} {t} | Holm p {run:.4f} {'HOLDS UP' if run<.05 else ''}")
