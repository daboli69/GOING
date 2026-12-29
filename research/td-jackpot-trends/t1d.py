# backs whose own team lead back is on the final injury report: value of the early price, whatever happened after
import pandas as pd,numpy as np,truth
J=pd.read_csv('inj26.csv');J=J[J.position.isin(['RB','WR','TE'])&(J.week>=12)].copy();J['k']=J.full_name.map(truth.N)
g=truth.g;gm={(r.season,r.week,t):r.gameday for r in g.itertuples() for t in(r.away_team,r.home_team)}
J['day']=[gm.get((2026,w,t)) for w,t in zip(J.week,J.team)]
T=pd.read_pickle('T.pkl');T['day']=T.ko.map(truth.day);s=truth.s.sort_values('week');lt={truth.N(r.player):r.team for r in s.itertuples()};T['team']=T.p.map(lt)
for b in('fanatics','draftkings'):
    B=T[(T.book==b)].copy()
    lead=B[B.d2880.lt(3.5)|B.d4320.lt(3.5)]   # a regular scorer by price
    for st in('Questionable','Doubtful','Out'):
        for pos in(['RB'],['WR','TE']):
            q=J[(J.report_status==st)&J.position.isin(pos)];m=lead.merge(q[['k','day']],left_on=['p','day'],right_on=['k','day'])
            key={(r.day,r.team):r.p for r in m.itertuples()}
            P=B[B.pos.isin(pos)&(B.res!='void')&B.fair.notna()&B.d90.notna()];P=P[[(d,t) in key and key[d,t]!=p for d,t,p in zip(P.day,P.team,P.p)]]
            print(b,st,pos,'regulars',len(m),'sat',(m.res=='void').sum(),'| mates',len(P),*[f"{c//60}h {100*(P[f'd{c}']*P.fair).mean():.1f}" for c in(4320,2880,1440,360,90,5)])
    q=J[(J.report_status=='Questionable')&(J.position=='RB')];m=lead.merge(q[['k','day']],left_on=['p','day'],right_on=['k','day']);key={(r.day,r.team):(r.p,r.res) for r in m.itertuples()}
    P=B[(B.pos=='RB')&(B.res!='void')&B.fair.notna()&B.d90.notna()];P=P[[(d,t) in key and key[d,t][0]!=p for d,t,p in zip(P.day,P.team,P.p)]].copy()
    P['lead']=[key[d,t][0] for d,t in zip(P.day,P.team)];P['sat']=[key[d,t][1]=='void' for d,t in zip(P.day,P.team)]
    for c in(4320,2880,1440,90):P[f'v{c}']=(100*P[f'd{c}']*P.fair).round(0)
    print(P[['day','p','lead','sat','d2880','d1440','d90','d5','v2880','v1440','v90','res']].to_string())
