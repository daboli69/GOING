import pickle,numpy as np,collections
from sklearn.linear_model import LogisticRegression
D=pickle.load(open('D.pkl','rb'))
lg=lambda p:np.log(np.clip(p,1e-4,1-1e-4)/(1-np.clip(p,1e-4,1-1e-4)))
def ll(p,y):
    p=np.clip(p,1e-4,1-1e-4);return -(y*np.log(p)+(1-y)*np.log(1-p))
def run(prov,cut):
    S=[d for d in D if d['prov']==prov and d['sn']>=10 and d['l10'] is not None and d['ven'] is not None]
    tr=[d for d in S if d['date']<cut];te=[d for d in S if d['date']>=cut]
    def X(a,feats):
        cols=[]
        for f in feats:
            if f=='mkt':cols.append(lg(np.array([d['raw'] for d in a])))
            elif f=='szn':cols.append(lg(np.array([d['szn'] for d in a])*0.9+0.05))
            elif f=='l10':cols.append(lg(np.array([d['l10'] for d in a])*0.9+0.05))
            elif f=='ven':cols.append(lg(np.array([d['ven'] for d in a])*0.9+0.05))
            elif f=='edge':cols.append(np.array([d['edge'] for d in a]))
        return np.column_stack(cols)
    ytr=np.array([d['y'] for d in tr]);yte=np.array([d['y'] for d in te])
    print(f'{prov}: train {len(tr)} (<{cut}) test {len(te)}; games test {len(set(d["game"] for d in te))}')
    base=ll(np.array([d['raw'] for d in te]),yte);print('  market price as-is        LL',base.mean().round(4))
    res={}
    for name,feats in [('market recalibrated',['mkt']),('+ season rate',['mkt','szn']),('+ last10',['mkt','l10']),('+ venue',['mkt','ven']),('+ avg vs line',['mkt','edge']),('+ all stats',['mkt','szn','l10','ven','edge'])]:
        m=LogisticRegression(C=1e6,max_iter=500).fit(X(tr,feats),ytr);p=m.predict_proba(X(te,feats))[:,1]
        l=ll(p,yte);res[name]=l
        d=(res['market recalibrated']-l) if name!='market recalibrated' else np.zeros_like(l)
        # game-clustered bootstrap SE of the improvement
        gs=collections.defaultdict(float);gn=collections.Counter()
        for i,dd in enumerate(te):gs[dd['game']]+=d[i];gn[dd['game']]+=1
        arr=np.array(list(gs.values()));N=sum(gn.values())
        se=arr.std(ddof=1)*np.sqrt(len(arr))/N if len(arr)>1 else 0
        print(f'  {name:22s} LL {l.mean():.4f}  gain vs recalibrated {d.mean()*1000:+.2f} (x1e-3)  t {d.mean()/se if se>0 else 0:+.1f}  coef {np.round(m.coef_[0],3)}')
for prov in['Kalshi','DraftKings']:run(prov,'2026-12-06')
