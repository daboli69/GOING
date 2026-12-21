# Tests on GOING's tracked NFL Kalshi legs (tracker/nfl-parlay-legs-*: about 15,000 graded legs, Nov 15 - Dec 20, one provider).
#   python3 kalshi_nfl_tests.py DIR   (DIR holds nfl-parlay-legs-YYYY-MM.json downloaded from the tracker history)
import json,glob,sys,math,collections,warnings
import numpy as np
warnings.filterwarnings('ignore')
from sklearn.linear_model import LogisticRegression
rows=[]
for f in sorted(glob.glob(sys.argv[1]+'/nfl-parlay-legs-20*.json')):
    try:rows+=json.load(open(f))
    except Exception:pass
imp=lambda a:(lambda n:100/(n+100) if n>0 else -n/(-n+100))(float(str(a).replace('+','')))
lg=lambda p:np.log(np.clip(p,1e-4,1-1e-4)/(1-np.clip(p,1e-4,1-1e-4)))
ll=lambda p,y:-(y*np.log(np.clip(p,1e-4,1-1e-4))+(1-y)*np.log(1-np.clip(p,1e-4,1-1e-4)))
D=[r for r in rows if r.get('result') in('won','lost') and r.get('price')]
for r in D:r['y']=1 if r['result']=='won' else 0;r['p']=imp(r['price'])
print(len(D),'graded Kalshi NFL legs,',len(set(r['game'] for r in D)),'games')
def clustered(arr,games):  # game-clustered standard error of a mean
    g=collections.defaultdict(float);n=len(arr)
    for a,gm in zip(arr,games):g[gm]+=a
    t=np.array(list(g.values()));return np.sqrt(((t-t.mean())**2).sum())/n if len(t)>1 else 0
print('\n== Is Kalshi\'s NFL price calibrated? (hit rate minus price, by market; game-clustered se) ==')
for st in ['Receiving','Receptions','Rushing','Rush Attempts','Passing','Pass Attempts','Completions','Anytime TD','First TD']:
    S=[r for r in D if r['stat']==st]
    if len(S)<200:continue
    y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);se=clustered(y-p,[r['game'] for r in S])
    m=LogisticRegression(C=1e6).fit(lg(p).reshape(-1,1),y)
    print(f'  {st:14s} n={len(S):5d} games={len(set(r["game"] for r in S)):3d} price {p.mean():.3f} hit {y.mean():.3f} diff {(y.mean()-p.mean())*100:+.1f} pts (se {se*100:.1f}) slope {m.coef_[0][0]:.2f}')
print('\n== Does GOING\'s own NFL probability add to the Kalshi price? (legs where the model gave a chance; 5-fold by whole game) ==')
S=[r for r in D if isinstance(r.get('chance'),(int,float)) and 0<r['chance']<1]
y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);c=np.array([r['chance'] for r in S])
games=sorted(set(r['game'] for r in S));fold={g:i%5 for i,g in enumerate(games)};f=np.array([fold[r['game']] for r in S])
def cv(X):
    pred=np.zeros(len(y))
    for k in range(5):
        m=LogisticRegression(C=1e6,max_iter=500).fit(X[f!=k],y[f!=k]);pred[f==k]=m.predict_proba(X[f==k])[:,1]
    return ll(pred,y)
base=cv(lg(p).reshape(-1,1))
print(f'  {len(S)} legs, {len(games)} games; log loss: price alone {ll(p,y).mean():.4f}, price recalibrated {base.mean():.4f}, GOING chance alone {ll(c,y).mean():.4f}')
for name,X in [('price + GOING chance',np.column_stack([lg(p),lg(c)]))]:
    l=cv(X);d=base-l;g=collections.defaultdict(float)
    for di,gm in zip(d,[r['game'] for r in S]):g[gm]+=di
    t=np.array(list(g.values()));se=t.std(ddof=1)*np.sqrt(len(t))/len(d)
    print(f'  {name}: gain {d.mean()*1000:+.2f}e-3 (game-clustered t {d.mean()/se:+.1f})')
print('\n== The prop pattern (rush-attempt Unders, passing-yard Overs) on this data ==')
for st,side in [('Rush Attempts','Under'),('Rush Attempts','Over'),('Passing','Over'),('Passing','Under')]:
    S=[r for r in D if r['stat']==st and r['side']==side and 0.2<r['p']<0.8]
    if len(S)<50:continue
    y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);se=clustered(y-p,[r['game'] for r in S])
    print(f'  {st} {side}: {len(S)} legs, {len(set(r["game"] for r in S))} games, hit {y.mean():.3f} vs price {p.mean():.3f}: {(y.mean()-p.mean())*100:+.1f} pts (se {se*100:.1f}, t {(y.mean()-p.mean())/se:+.1f})')
print('\n== How many games would a prop edge need to be detected? ==')
S=[r for r in D if 0.2<r['p']<0.8];y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S])
per=len(S)/len(set(r['game'] for r in S));se_game=clustered(y-p,[r['game'] for r in S])*math.sqrt(len(S))*math.sqrt(len(set(r['game'] for r in S)))/math.sqrt(len(S))
print(f'  about {per:.0f} usable legs per game; the day-to-day noise in (hit - price) per game-average is {se_game*100:.2f} pts per sqrt(game).')
for edge in [.01,.02,.03]:
    n=((1.645+0.84)*se_game/edge)**2;print(f'  a true edge of {edge*100:.0f} points over price on all legs needs about {n:.0f} games ({n/16:.0f} NFL weeks) to detect at 80% power; one season is ~270 games')

print('\n== Over vs Under on Kalshi NFL props: hit rate minus price (price 20%-80%), game-clustered se ==')
tab={}
for st in ['Receiving','Receptions','Rushing','Rush Attempts','Passing','Pass Attempts','Completions']:
    for side in ['Over','Under']:
        S=[r for r in D if r['stat']==st and r['side']==side and 0.2<r['p']<0.8]
        if len(S)<100:continue
        y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);se=clustered(y-p,[r['game'] for r in S])
        print(f'  {st:14s} {side:5s} n={len(S):4d} price {p.mean():.3f} hit {y.mean():.3f}  {(y.mean()-p.mean())*100:+5.1f} pts (se {se*100:.1f}, t {(y.mean()-p.mean())/se:+.1f})')
        tab[(st,side)]=(len(S),(y.mean()-p.mean()))
O=[r for r in D if r['side']=='Over' and 0.2<r['p']<0.8 and r['stat'] in('Receiving','Receptions','Rushing','Rush Attempts','Passing','Pass Attempts','Completions')]
U=[r for r in D if r['side']=='Under' and 0.2<r['p']<0.8 and r['stat'] in('Receiving','Receptions','Rushing','Rush Attempts','Passing','Pass Attempts','Completions')]
for nm,S in (('all yardage and volume Overs',O),('all yardage and volume Unders',U)):
    y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);se=clustered(y-p,[r['game'] for r in S])
    print(f'  {nm}: n={len(S)}, hit {y.mean():.3f} vs price {p.mean():.3f}: {(y.mean()-p.mean())*100:+.1f} pts (se {se*100:.1f}, t {(y.mean()-p.mean())/se:+.1f})')
print('\n== GOING\'s TD chance vs the Kalshi price, by market and side (price 3%-90%) ==')
for st in ['Anytime TD','First TD']:
    for side in ['Over','Under']:
        S=[r for r in D if r['stat']==st and r['side']==side and isinstance(r.get('chance'),(int,float)) and 0.03<r['p']<0.9 and 0<r['chance']<1]
        if len(S)<200:continue
        y=np.array([r['y'] for r in S]);p=np.array([r['p'] for r in S]);c=np.array([r['chance'] for r in S])
        games=sorted(set(r['game'] for r in S));fold={g:i%5 for i,g in enumerate(games)};f=np.array([fold[r['game']] for r in S])
        def cv(X):
            pred=np.zeros(len(y))
            for k in range(5):
                m=LogisticRegression(C=1e6,max_iter=500).fit(X[f!=k],y[f!=k]);pred[f==k]=m.predict_proba(X[f==k])[:,1]
            return ll(pred,y)
        b=cv(lg(p).reshape(-1,1));l=cv(np.column_stack([lg(p),lg(c)]));d=b-l;g=collections.defaultdict(float)
        for di,gm in zip(d,[r['game'] for r in S]):g[gm]+=di
        t=np.array(list(g.values()));se=t.std(ddof=1)*np.sqrt(len(t))/len(d)
        print(f'  {st:11s} {side:5s} n={len(S):5d} price {p.mean():.3f} GOING {c.mean():.3f} hit {y.mean():.3f}; log-loss gain from adding GOING {d.mean()*1000:+.2f}e-3 (t {d.mean()/se:+.1f})')
