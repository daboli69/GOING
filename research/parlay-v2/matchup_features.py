import pickle,numpy as np,collections,warnings
warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
rows=[r for r in pickle.load(open('rows.pkl','rb')) if r['result'] in('won','lost') and r['provider']=='Kalshi' and r['pairedPrice'] and r['form'] and (r['form'].get('season') or {}).get('n',0)>=15 and r['context']]
imp=lambda a:(lambda n:100/(n+100) if n>0 else -n/(-n+100))(float(str(a).replace('+','')))
lg=lambda p:np.log(np.clip(p,1e-4,1-1e-4)/(1-np.clip(p,1e-4,1-1e-4)))
D=[]
for r in rows:
    c=r['context'];pr=c.get('posRank') or {}
    if not pr.get('total') or c.get('pace') is None:continue
    p=imp(r['price']);q=imp(r['pairedPrice']);mid=(p+1-q)/2
    over=r['side']=='Over'
    rank=pr['rank']/pr['total']   # 1/30 = toughest defense vs the position, 1.0 = softest
    soft=(rank-.5)*(1 if over else -1)     # >0: matchup helps this side
    f=r['form']
    D.append(dict(date=r['date'],game=r['game'],stat=r['stat'],y=1 if r['result']=='won' else 0,mid=mid,spread=p+q-1,
      soft=soft,pace=(c['pace']-99)/5*(1 if over else -1),total=((c.get('total') or 220)-220)/15*(1 if over else -1),
      blow=abs(c.get('spread') or 0)/10*(-1 if over else 1),
      reads=((c.get('readsFor') or 0)-(c.get('readsAgainst') or 0)),
      szn=f['season']['rate'],l10=(f.get('last10') or {}).get('rate'),
      edge=(r['avg']-r['line'] if over else r['line']-r['avg'])/max(1.0,abs(r['line'])**.5)))
print(len(D),'Kalshi graded legs with matchup context')
def ll(p,y):p=np.clip(p,1e-4,1-1e-4);return -(y*np.log(p)+(1-y)*np.log(1-p))
def X(a,fs):
    cols=[]
    for f in fs:
        if f=='mkt':cols.append(lg(np.array([d['mid'] for d in a])))
        elif f=='szn':cols.append(lg(np.array([d['szn'] for d in a])*.9+.05))
        else:cols.append(np.array([d[f] if d[f] is not None else 0 for d in a],float))
    return np.column_stack(cols)
def test(sub,name,cut='2026-12-06'):
    games=sorted(set(d['game'] for d in sub));fold={g:i%5 for i,g in enumerate(games)}
    print(f'\n{name}: {len(sub)} legs, {len(games)} games, dates {min(d["date"] for d in sub)}..{max(d["date"] for d in sub)} (5-fold, whole games held out)')
    te=sub;yte=np.array([d['y'] for d in te])
    base=None
    for nm,fs in [('market only',['mkt']),('+ defense vs position',['mkt','soft']),('+ pace/total',['mkt','pace','total']),('+ blowout risk',['mkt','blow']),('+ engine reads',['mkt','reads']),('+ season hit rate',['mkt','szn']),('+ ALL matchup+season',['mkt','soft','pace','total','blow','reads','szn','edge'])]:
        pred=np.zeros(len(te))
        for k in range(5):
            tri=[i for i,d in enumerate(te) if fold[d['game']]!=k];tei=[i for i,d in enumerate(te) if fold[d['game']]==k]
            if not tei or not tri:continue
            m=LogisticRegression(C=1e6,max_iter=800).fit(X([te[i] for i in tri],fs),yte[tri]);pred[tei]=m.predict_proba(X([te[i] for i in tei],fs))[:,1]
        l=ll(pred,yte)
        if base is None:base=l
        d=base-l;gs=collections.defaultdict(float)
        for i,dd in enumerate(te):gs[dd['game']]+=d[i]
        arr=np.array(list(gs.values()));se=arr.std(ddof=1)*np.sqrt(len(arr))/len(te)
        print(f'  {nm:24s} LL {l.mean():.4f} gain {d.mean()*1000:+.2f}e-3 t {d.mean()/se:+.1f}  coef {np.round(m.coef_[0][1:],3)}')
test(D,'all Kalshi legs')
for st in['Points','Rebounds','Assists','Threes']:test([d for d in D if d['stat']==st],st)
test([d for d in D if d['spread']<=.04 and .35<=d['mid']<=.9],'tradeable band (35-90%)')
