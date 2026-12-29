# teammates of a regular who sat: did the early price beat the late one? (hindsight), and how do prices move by kind
import pandas as pd,numpy as np,truth
from t1 import CP
T=pd.read_pickle('T.pkl');s=truth.s;T['day']=T.ko.map(truth.day)
tm={(truth.N(r.player),r.gameday):r.team for r in s.itertuples()};T['team']=[tm.get((p,d)) for p,d in zip(T.p,T.day)]
last=s.sort_values('week');lt={truth.N(r.player):r.team for r in last.itertuples()};T['team']=T.team.fillna(T.p.map(lt))
for b in('fanatics','draftkings'):
    B=T[T.book==b]
    # a real scratch: priced 4.5 or shorter 2+ days out, price moved or left afterwards
    for lab,ps in(('RB',['RB']),('WR/TE',['WR','TE'])):
        q=B[(B.res=='void')&B.pos.isin(ps)&B.d2880.lt(4.5)];out=set(zip(q.game,q.team))
        for c in(4320,2880,1440,360,90):
            P=B[(B.res!='void')&B.pos.isin(ps)&B.fair.notna()&B[f'd{c}'].notna()&B.d90.lt(8)&B.d90.notna()];k=np.array([(a,t) in out for a,t in zip(P.game,P.team)],bool)
            f=lambda x:f"n {len(x)} g {x.game.nunique()} early {100*(x[f'd{c}']*x.fair).mean():.1f} at90 {100*(x.d90*x.fair).mean():.1f} last {100*(x.d5*x.fair).mean():.1f}"
            print(b,lab,c/60,'teammate out:',f(P[k]),'| rest:',f(P[~k]))
