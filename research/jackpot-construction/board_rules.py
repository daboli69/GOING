"""Construction rules on Fanatics' real board, fair chance from tight Kalshi quotes at the same minute."""
import json,math,sys,collections,unicodedata,re
sys.argv=['x','fanatics']
exec(open('backtest.py').read().split("book=sys.argv")[0])
snap=sys.argv[1] if len(sys.argv)>1 and sys.argv[1].endswith('.json') else 'snap1/snap.json'
import glob
snaps=sorted(glob.glob('snap*/snap.json'))
def norm(s):
    s=unicodedata.normalize('NFKD',s or '').encode('ascii','ignore').decode().lower()
    return ' '.join(w for w in re.sub(r'[^a-z ]',' ',s).split() if w not in('jr','sr','ii','iii','iv'))
SER={'points':'KXNBAPTS','rebounds':'KXNBAREB','assists':'KXNBAAST','threes':'KXNBA3PT'}
out={}
for sp in snaps:
    d=json.load(open(sp)); K={}
    for m in d['kalshi']:
        if m['yes_bid'] is None or m['yes_ask'] is None: continue
        b,a=float(m['yes_bid']),float(m['yes_ask'])
        if a-b>0.04 or b<=0 or a>=1: continue
        K[(m['series'],norm(m['title'].split(':')[0]),float(m['strike']))]=(b+a)/2
    C=[]
    for o in d['props']:
        if o['vendor']!='fanatics' or o['prop_type'] not in SER: continue
        mk=o['market']
        if mk['type']=='milestone': strike=float(o['line_value'])-.5; odds=mk.get('odds')
        elif mk['type']=='over_under': strike=float(o['line_value']); odds=mk.get('over_odds')
        else: continue
        if odds is None or abs(odds)<100: continue
        f=K.get((SER[o['prop_type']],norm(o['name']),strike))
        if not f: continue
        q=imp(odds); C.append({'game':o['game_id'],'player':o['player_id'],'f':f,'q':q,'d':1/q,'amer':odds,'name':o['name'],'stat':o['prop_type'],'line':strike,'won':None})
    print(f"\n{sp} at {d['at']}: {len(C)} Fanatics offers with a tight Kalshi quote, {len({c['game'] for c in C})} games")
    res={}
    for name,rule in RULES.items():
        t=rule([dict(c) for c in C])
        if not t: print(f'  {name:50s} no ticket'); continue
        ch=math.prod(c['f'] for c in t); pr=math.prod(c['d'] for c in t)
        res[name]={'chance':ch,'price':pr,'legs':[(c['name'],c['stat'],c['line']+.5,c['amer'],round(c['f'],3)) for c in t]}
        print(f"  {name:50s} {100*ch:.2f}% at +{round(100*(pr-1))}  {len(t)} legs  "+'; '.join(f"{c['name']} {c['stat']} {c['line']+.5:g}+ {c['amer']:+d} (fair {100*c['f']:.0f}%)" for c in t))
    out[sp]=res
json.dump(out,open('board-rules.json','w'),indent=1)
