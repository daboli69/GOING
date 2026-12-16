import json,collections,math,random,itertools
L=[json.loads(l) for l in open('legs.jsonl')]
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
# Kalshi Overs only; price = ask, which the band study found close to fair from -1000 to +399
legs=[r for r in L if r['provider']=='Kalshi' and r['side']=='Over' and -1000<=int(str(r['price']).replace('+',''))<=400]
byg=collections.defaultdict(list)
for r in legs: byg[(r['date'],r['game'])].append(r)
pairs=collections.defaultdict(list)   # rel -> list of (h1h2, p1p2, gamekey)
rnd=random.Random(7)
for g,rs in byg.items():
    # one leg per player-stat (the strike nearest even money) so ladders do not dominate
    best={}
    for r in rs:
        k=(r['player'],r['stat']); p=imp(r['price'])
        if k not in best or abs(p-.5)<abs(imp(best[k]['price'])-.5): best[k]=r
    rs=list(best.values())
    for a,b in itertools.combinations(rs,2):
        if a['player']==b['player']: rel='same player, different stat'
        elif a['team']==b['team']: rel='teammates, same stat' if a['stat']==b['stat'] else 'teammates, different stat'
        else: rel='opponents, same stat' if a['stat']==b['stat'] else 'opponents, different stat'
        sub=rel+' · '+('/'.join(sorted((a['stat'],b['stat']))))
        h=(a['result']=='won')*(b['result']=='won'); pp=imp(a['price'])*imp(b['price'])
        ha=(a['result']=='won'); hb=(b['result']=='won')
        pairs[rel].append((h,pp,g,ha,hb,imp(a['price']),imp(b['price'])))
        pairs[sub].append((h,pp,g,ha,hb,imp(a['price']),imp(b['price'])))
def stat(c):
    # joint hits / product of each leg's own hit rate in the same pairs (removes leg miscalibration)
    n=len(c); h=sum(x[0] for x in c)
    ind=sum(x[3] for x in c)*sum(x[4] for x in c)/n
    # also vs prices
    pp=sum(x[1] for x in c)
    games=list({x[2] for x in c}); byg=collections.defaultdict(list)
    for x in c: byg[x[2]].append(x)
    rs=[]
    for _ in range(300):
        s=[x for gg in (rnd.choice(games) for _ in games) for x in byg[gg]]
        hh=sum(x[0] for x in s); pr=sum(x[1] for x in s)
        rs.append(hh/pr if pr else 1)
    rs.sort()
    return n,h/pp,rs[7],rs[292]
out={}
for rel in sorted(pairs,key=lambda k:(' · ' in k,k)):
    c=pairs[rel]
    if len(c)<300: continue
    n,r,lo,hi=stat(c); out[rel]={'pairs':n,'joint_vs_prices':round(r,3),'ci':[round(lo,3),round(hi,3)]}
    print(f'{rel:55s} pairs={n:6d}  both hit / product of prices {r:.3f} [{lo:.3f},{hi:.3f}]')
json.dump(out,open('cohit.json','w'),indent=1)
