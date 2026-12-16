import json,collections,random,math
L=[json.loads(l) for l in open('legs.jsonl')]
def imp(a):
    a=int(str(a).replace('+',''));return 100/(a+100) if a>0 else -a/(-a+100)
BANDS=[(-99999,-1000,'-1000 or shorter'),(-1000,-500,'-999 to -500'),(-500,-300,'-499 to -300'),(-300,-150,'-299 to -150'),(-150,150,'-149 to +149'),(150,400,'+150 to +399'),(400,1000,'+400 to +999'),(1000,99999,'+1000 or longer')]
def band(a):
    a=int(str(a).replace('+',''))
    for lo,hi,n in BANDS:
        if lo<=a<hi or (a>0 and lo<a<=hi and lo>=150): return n
    return BANDS[-1][2] if a>0 else BANDS[0][2]
def cell(rows):
    hits=sum(r['result']=='won' for r in rows); exp=sum(imp(r['price']) for r in rows)
    # cluster bootstrap by date
    byd=collections.defaultdict(list)
    for r in rows: byd[r['date']].append((r['result']=='won',imp(r['price'])))
    ds=list(byd); rs=[]
    rnd=random.Random(1)
    for _ in range(400):
        h=e=0
        for d in (rnd.choice(ds) for _ in ds):
            for a,b in byd[d]: h+=a;e+=b
        rs.append(h/e)
    rs.sort()
    return len(rows),hits/len(rows),exp/len(rows),hits/exp,rs[10],rs[389]
for prov in ('Kalshi','DraftKings'):
  for kind,sel in (('all',lambda r:True),('alternate/milestone',lambda r:r['alternate']),('main O/U',lambda r:not r['alternate'])):
    print(f'\n{prov} {kind}: band | n | hit | implied | hit/implied [95%]')
    for _,_,b in BANDS:
        rows=[r for r in L if r['provider']==prov and sel(r) and band(r['price'])==b and r['side']=='Over']
        if len(rows)<100: continue
        n,h,e,ra,lo,hi=cell(rows); print(f'  {b:18s} {n:6d} {h:.3f} {e:.3f} {ra:.3f} [{lo:.3f},{hi:.3f}]')
