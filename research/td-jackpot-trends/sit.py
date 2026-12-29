# How often a player priced +350 or shorter ends up sitting, by hours to kickoff. Only prices that still moved after that moment count.
import json,gzip,glob,truth
from t1 import mn,D,CP
from lib import N
dec=lambda a:1+a/100 if a>0 else 1+100/-a
R=[]
for f in glob.glob(D+'h_*.gz'):
    j=json.load(gzip.open(f));tip=mn(j['commence_time'])
    for b in j['bookmakers']:
        if b['key']=='kalshi':continue
        for m in b['markets']:
            if m['key']!='player_anytime_td' or m.get('period'):continue
            for o in m['outcomes']:
                v=sorted((mn(s['recorded_at']),s['price']) for s in o['snapshots'] if s['price'] is not None and mn(s['recorded_at'])<=tip)
                if v and 'D/ST' not in o['name']:R.append((b['key'],tip,v,truth.res(N(o['name']),j['commence_time'],None)=='void',tip-mn(o['last_seen_at']) if o['last_seen_at'] else 0))
for b in('fanatics','draftkings'):
    for c in CP:
        P=[(sat,v[-1][0]>tip-c) for bk,tip,v,sat,ls in R if bk==b and ls<=c for w in [[x for x in v if x[0]<=tip-c]] if w and dec(w[-1][1])<=4.5]
        a=[s for s,m in P if m];print(b,c/60,'hours: still listed',len(P),f'{sum(s for s,_ in P)/len(P):.3f}','| still moving',len(a),f'{sum(a)/len(a):.3f}')
