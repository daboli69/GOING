"""Follow-up to analysis.py (PREREG.md B2 interval and E): winner's-curse intervals, and a replay of a combined model
(price + every signal that passed C, fit on Nov 13-30) selecting entries on Dec 1-15, against BOOK on the same nights.
Usage: python3 -I replay2.py LEGS.pkl RESULTS.json FANATICS_MATCHED.json OUT.json"""
import sys, os, json, math, collections, random
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
from sklearn.linear_model import LogisticRegression
R = pd.read_pickle(sys.argv[1]); res = json.load(open(sys.argv[2])); fan_implied = lib.fanatics_model(sys.argv[3]); out_p = sys.argv[4]
rnd = random.Random(7)
lg = lambda p: math.log(p / (1 - p))
FEAT = {'blowout_risk': lambda df: df.abs_spread / 10 * df.sgn, 'back_to_back': lambda df: df.b2b * df.sgn,
        'stud': lambda df: df.stud * df.sgn, 'game_total_level': lambda df: df.tot_level * df.sgn,
        'going_projection_vs_book': lambda df: df.pm.apply(lg) - df.f.apply(lg), 'recent_hit_rate': lambda df: df.recent}
used = [k for k in FEAT if res['C'][k]['pass']]
df = R[R.pm.notna() & R.recent.notna()].copy()
for k in used: df[k] = FEAT[k](df)
df['lf'] = df.f.apply(lg)
cols = ['lf'] + used
m = LogisticRegression(C=1e6).fit(df[df.date < '2026-12-01'][cols].values, df[df.date < '2026-12-01'].won.values)
df['comb'] = m.predict_proba(df[cols].values)[:, 1]
print('combined weights', dict(zip(['intercept'] + cols, [round(float(x), 4) for x in [m.intercept_[0], *m.coef_[0]]])))
BLEND = (.00915, .86188, .16045)
df['page'] = 1 / (1 + np.exp(-(BLEND[0] + BLEND[1] * df.lf + BLEND[2] * df.pm.apply(lg))))

def five(cands):
    ents = []; usedp = set()
    for _ in range(5):
        t = lib.solve([c for c in cands if c['player'] not in usedp])
        if not t: break
        ents.append(t); usedp |= {c['player'] for c in t}
    return ents
out = {}
test = df[(df.date >= '2026-12-01') & (df.date <= '2026-12-15')]
for name, col in (('BOOK', 'f'), ('PAGE', 'page'), ('COMBINED', 'comb')):
    nights = []
    for date, night in test.groupby('date'):
        cands = []
        for r in night.itertuples():
            q = fan_implied(r.f)
            if q >= .99: continue
            cands.append({'game': r.game, 'player': r.player, 'f': getattr(r, col), 'fair': r.f, 'd': 1 / q, 'amer': lib.amer(q), 'won': bool(r.won),
                          'band': round(r.f * 20)})
        if len({c['game'] for c in cands}) < 3: continue
        br = collections.defaultdict(lambda: [0, 0.])
        for c in cands: br[c['band']][0] += c['won']; br[c['band']][1] += c['fair']
        ents = five(cands)
        nights.append({'date': date, 'legs': [(c['won'], c['f'], c['fair'], br[c['band']][0] / br[c['band']][1]) for t in ents for c in t],
                       'entries': [(all(c['won'] for c in t), math.prod(c['f'] for c in t), math.prod(c['fair'] for c in t)) for t in ents]})
    def stats(ns):
        L = [l for n in ns for l in n['legs']]
        return dict(hits_over_stated=sum(l[0] for l in L) / sum(l[1] for l in L), hits_over_fair=sum(l[0] for l in L) / sum(l[2] for l in L),
                    hits_over_same_band=sum(l[0] for l in L) / sum(l[2] * l[3] for l in L),
                    stated_any=np.mean([1 - math.prod(1 - e[1] for e in n['entries']) for n in ns]),
                    fair_any=np.mean([1 - math.prod(1 - e[2] for e in n['entries']) for n in ns]),
                    wins=sum(e[0] for n in ns for e in n['entries']), entries=sum(len(n['entries']) for n in ns))
    point = stats(nights); boots = collections.defaultdict(list)
    for _ in range(2000):
        s = stats([rnd.choice(nights) for _ in nights])
        for k in ('hits_over_stated', 'hits_over_fair', 'hits_over_same_band'): boots[k].append(s[k])
    point.update({k + '_ci': [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))] for k, v in boots.items()}); point['nights'] = len(nights)
    out[name] = point
    print(name, {k: (round(v, 3) if isinstance(v, float) else [round(x, 3) for x in v] if isinstance(v, list) else v) for k, v in point.items()})
out['weights'] = dict(zip(['intercept'] + cols, [float(x) for x in [m.intercept_[0], *m.coef_[0]]]))
# production fit on everything through Dec 17 for the page
full = df
mf = LogisticRegression(C=1e6).fit(full[cols].values, full.won.values)
out['weights_full'] = dict(zip(['intercept'] + cols, [float(x) for x in [mf.intercept_[0], *mf.coef_[0]]]))
json.dump(out, open(out_p, 'w'), indent=1, default=float)
