import pickle,numpy as np,math,collections
from sklearn.linear_model import LogisticRegression
rows=[r for r in pickle.load(open('rows.pkl','rb')) if r['result'] in('won','lost')]
def imp(a):
    try:n=float(str(a).replace('+',''))
    except:return None
    if abs(n)<100:return None
    return 100/(n+100) if n>0 else -n/(-n+100)
D=[]
for r in rows:
    o=imp(r['price']);u=imp(r['pairedPrice']) if r['pairedPrice'] else None
    if o is None:continue
    f=r['form'] or {}
    s=(f.get('season') or {});l10=(f.get('last10') or {});ven=(f.get('venue') or {})
    side_over=r['side']=='Over'
    avg=r['avg'];line=r['line']
    if avg is None or line is None or not s.get('n'):continue
    edge=(avg-line) if side_over else (line-avg)
    # price is for the leg's own side. Kalshi: price=Over ask? check below by provider using paired
    nv=None
    if u is not None and r['provider']=='DraftKings': nv=o/(o+u)
    D.append(dict(date=r['date'],game=r['game'],prov=r['provider'],y=1 if r['result']=='won' else 0,raw=o,paired=u,nv=nv,
      szn=s['rate'],sn=s['n'],l10=l10.get('rate') if l10.get('n') else None,ven=ven.get('rate') if ven.get('n') else None,edge=edge,side=r['side']))
print(len(D),collections.Counter(d['prov'] for d in D))
def ll(p,y):
    p=np.clip(p,1e-4,1-1e-4);return -np.mean(y*np.log(p)+(1-y)*np.log(1-p))
for prov in['Kalshi','DraftKings']:
    S=[d for d in D if d['prov']==prov]
    y=np.array([d['y'] for d in S]);raw=np.array([d['raw'] for d in S])
    print(prov,len(S),'hit',y.mean().round(3),'mean raw implied',raw.mean().round(3),'LL raw',ll(raw,y).round(4))
    if prov=='DraftKings':
        sub=[d for d in S if d['nv']]
        yy=np.array([d['y'] for d in sub]);nv=np.array([d['nv'] for d in sub]);print('  with pair',len(sub),'hit',yy.mean().round(3),'mean nv',nv.mean().round(3),'LL nv',ll(nv,yy).round(4),'LL raw',ll(np.array([d['raw'] for d in sub]),yy).round(4))
    # reliability by bucket on raw
    b=collections.defaultdict(list)
    for d in S:b[min(int(d['raw']*10),9)].append(d)
    print('  bucket: n, mean price, hit')
    for k in sorted(b):print('   ',k/10,len(b[k]),round(np.mean([d['raw'] for d in b[k]]),3),round(np.mean([d['y'] for d in b[k]]),3))
pickle.dump(D,open('D.pkl','wb'))
