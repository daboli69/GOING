import json,collections,math,unicodedata,re,sys
snap=sys.argv[1] if len(sys.argv)>1 else 'snap1/snap.json'
d=json.load(open(snap))
def norm(s):
    s=unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower()
    return ' '.join(w for w in re.sub(r'[^a-z ]',' ',s).split() if w not in('jr','sr','ii','iii','iv'))
def imp(a): a=int(a); return 100/(a+100) if a>0 else -a/(-a+100)
SER={'points':'KXNBAPTS','rebounds':'KXNBAREB','assists':'KXNBAAST','threes':'KXNBA3PT'}
K={}
for m in d['kalshi']:
    if m['yes_bid'] is None or m['yes_ask'] is None: continue
    b,a=float(m['yes_bid']),float(m['yes_ask'])
    if a-b>0.04 or b<=0 or a>=1: continue
    name=norm(m['title'].split(':')[0])
    K[(m['series'],name,float(m['strike']))]=(b+a)/2
BANDS=[(-1e9,-1000,'-1000 or shorter'),(-1000,-500,'-999 to -500'),(-500,-300,'-499 to -300'),(-300,-150,'-299 to -150'),(-150,150,'-149 to +149'),(150,250,'+150 to +249'),(250,400,'+250 to +399'),(400,1000,'+400 to +999'),(1000,1e9,'+1000 or longer')]
def band(o):
    for lo,hi,n in BANDS:
        if lo<=o<hi: return n
    return BANDS[-1][2]
rows=collections.defaultdict(list)
for o in d['props']:
    st=o['prop_type']; mk=o['market']
    if st not in SER: continue
    if mk['type']=='milestone': strike=float(o['line_value'])-0.5; odds=mk.get('odds')
    elif mk['type']=='over_under': strike=float(o['line_value']); odds=mk.get('over_odds')
    else: continue
    if odds is None or abs(odds)<100: continue
    f=K.get((SER[st],norm(o.get('name')),strike))
    if f is None: continue
    rows[o['vendor']].append((band(odds),f,imp(odds),mk['type'],odds,o['name'],st,strike))
res={}
for v in sorted(rows,key=lambda v:-len(rows[v])):
    R=rows[v]; print(f'\n{v}: {len(R)} offers matched to a tight Kalshi quote')
    res[v]={}
    for _,_,b in BANDS:
        c=[x for x in R if x[0]==b]
        if len(c)<15: continue
        fair=sum(x[1] for x in c); q=sum(x[2] for x in c)
        logs=[math.log(x[1]/x[2]) for x in c]; mu=sum(logs)/len(c); sd=(sum((l-mu)**2 for l in logs)/(len(c)-1))**.5
        dec=sum(1/x[2] for x in c)/len(c)
        # cost per unit of log-odds bought: how much win chance a leg gives up per unit of ticket price it adds
        cost=-mu/math.log(dec)
        res[v][b]={'n':len(c),'ratio':math.exp(mu),'se':sd/len(c)**.5,'cost_per_log_price':cost,'better_than_fair':sum(x[1]>x[2] for x in c)/len(c)}
        print(f'  {b:17s} n={len(c):4d} fair/implied {math.exp(mu):.3f} ±{1.96*sd/len(c)**.5:.3f}  priced above fair {100*sum(x[1]>x[2] for x in c)/len(c):3.0f}%  chance lost per unit of log-price {cost:.3f}')
json.dump({'at':d['at'],'res':res},open(snap.replace('.json','-margin.json'),'w'),indent=1)
json.dump([dict(zip(('band','fair','implied','type','odds','name','stat','strike'),x)) for x in rows['fanatics']],open(snap.replace('.json','-fanatics-matched.json'),'w'))
