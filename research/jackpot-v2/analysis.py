"""Jackpot v2 analyses B, C and D (PREREG.md).
Usage: python3 -I analysis.py LEGS.jsonl PROJ.pkl EFFECTS.json SIZES.json SEED.json UPDATE.json FANATICS_MATCHED.json OUT.json"""
import sys, os, json, math, collections, random
import numpy as np, pandas as pd
from scipy.stats import nbinom
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lib
legs_p, proj_p, eff_p, size_p, seed_p, upd_p, fan_p, out_p = sys.argv[1:9]
rnd = random.Random(20261218)
E = json.load(open(eff_p)); SZ = json.load(open(size_p)); fan_implied = lib.fanatics_model(fan_p)
STAT = {'Points': 'pts', 'Rebounds': 'reb', 'Assists': 'ast', 'Threes': 'tpm'}
lg = lambda p: math.log(p / (1 - p))
sig = lambda x: 1 / (1 + math.exp(-x))
BLEND = (.00915, .86188, .16045)

# ---- game lines
games = {}
for g in json.load(open(seed_p)) + json.load(open(upd_p)):
    if g.get('sp') is not None: games[str(g['id'])] = g
tots = sorted(g['tot'] for g in games.values() if g.get('season') == 2027 and g.get('tot'))
med_tot = tots[len(tots) // 2]

# ---- projections and player history (pregame only)
d = pd.read_pickle(proj_p); d = d[d.season == 2027].sort_values('date')
key = {(str(r.gid), str(r.pid)): r for r in d.itertuples()}
hist = collections.defaultdict(list)
for r in d.itertuples():
    if r.played: hist[str(r.pid)].append(r)
d['use'] = d.c1_pts + 1.5 * d.c1_ast
d['rk'] = d[d.n_season >= 5].groupby(['team', 'gid']).use.rank(ascending=False, method='first')
stud = {(str(r.gid), str(r.pid)) for r in d.itertuples() if (r.rk <= 2 if r.rk == r.rk else False) or r.c1_pts >= 24}

def model_mean(r, s):
    e = E[f'{s} both']['effects']; miss = {'pts': r.miss_pts, 'reb': r.miss_reb, 'ast': r.miss_ast, 'tpm': r.miss_pts}[s]
    return getattr(r, 'c1_' + s) * e['const'] * e['b2b'] ** r.b2b * e['rest3'] ** r.rest3 * e['home'] ** r.home * \
        e['miss_min_s'] ** (r.miss_min / 48) * e['miss_stat_s'] ** (miss / 10)

def prior_games(pid, date):
    return [h for h in hist[pid] if h.date < date][-10:]

# ---- legs
seen = {}; rows = []
for l in open(legs_p):
    x = json.loads(l)
    if x['provider'] != 'Kalshi' or x['stat'] not in STAT or x['side'] not in ('Over', 'Under'): continue
    k = (x['game'], x['player'], x['stat'], x['side'], x['line'])
    if k in seen: continue
    seen[k] = 1
    try: f = lib.kfair(x['price'])
    except Exception: continue
    if not (.01 < f < .99): continue
    s = STAT[x['stat']]; over = x['side'] == 'Over'; sgn = 1 if over else -1
    row = dict(date=x['date'], game=str(x['game']), player=str(x['player']), name=x['name'], team=x['team'], stat=s, side=x['side'],
               line=x['line'], f=f, won=x['result'] == 'won', sgn=sgn)
    g = games.get(row['game'])
    if g:
        row['abs_spread'] = abs(g['sp']); row['tot_level'] = (g['tot'] - med_tot) / 10 if g.get('tot') else 0.
    r = key.get((row['game'], row['player']))
    if r is not None and r.n_season >= 5:
        mu = model_mean(r, s); size = SZ[s]
        po = float(nbinom.sf(math.floor(x['line']), size, size / (size + mu)))
        pm = min(.995, max(.005, po if over else 1 - po))
        prev = prior_games(row['player'], r.date)
        mins = [h.min for h in prev]
        row.update(pm=pm, m_proj=r.m_proj, b2b=int(r.b2b), rest3=int(r.rest3), stud=int((row['game'], row['player']) in stud),
                   min_cv=float(np.std(mins) / max(np.mean(mins), 1)) if len(mins) >= 5 else None,
                   recent=(np.mean([(getattr(h, s) > x['line']) == over for h in prev]) - f) if len(prev) >= 5 else None)
    rows.append(row)
R = pd.DataFrame(rows)
R.to_pickle(out_p.replace('.json', '-legs.pkl'))
print(len(R), 'Kalshi legs;', R.pm.notna().sum(), 'with pregame projections;', R.abs_spread.notna().sum(), 'with game lines')

# ---- C. signals against the price
FEATURES = {
    'minutes_projected': lambda df: (df.m_proj - 28) / 10 * df.sgn,
    'minutes_spread': lambda df: df.min_cv * df.sgn,
    'blowout_risk': lambda df: df.abs_spread / 10 * df.sgn,
    'blowout_risk_starters': lambda df: df.abs_spread / 10 * df.sgn * (df.m_proj >= 28),
    'back_to_back': lambda df: df.b2b * df.sgn,
    'rest_3plus': lambda df: df.rest3 * df.sgn,
    'stud': lambda df: df.stud * df.sgn,
    'game_total_level': lambda df: df.tot_level * df.sgn,
    'going_projection_vs_book': lambda df: df.pm.apply(lg) - df.f.apply(lg),
    'recent_hit_rate': lambda df: df.recent,
}
from sklearn.linear_model import LogisticRegression
def ll(y, p): p = np.clip(p, 1e-4, 1 - 1e-4); return -(y * np.log(p) + (1 - y) * np.log(1 - p))
C = {}
for name, fx in FEATURES.items():
    df = R.copy(); df['x'] = fx(df); df = df[df.x.notna() & df.pm.notna()]
    df['lf'] = df.f.apply(lg)
    tr, te = df[df.date < '2026-12-01'], df[df.date >= '2026-12-01']
    if len(tr) < 500 or len(te) < 500: continue
    def fit(part):
        m = LogisticRegression(C=1e6).fit(part[['lf', 'x']].values, part.won.values); return m
    m = fit(tr)
    p = m.predict_proba(te[['lf', 'x']].values)[:, 1]
    diff = ll(te.won.values, p) - ll(te.won.values, te.f.values)
    byd = collections.defaultdict(list)
    for i, dt in enumerate(te.date.values): byd[dt].append(i)
    ds = list(byd); bs = []
    for _ in range(1000):
        ii = [i for dd in (rnd.choice(ds) for _ in ds) for i in byd[dd]]; bs.append(diff[ii].mean())
    bs.sort()
    halves = [fit(h).coef_[0][1] for h in (tr, te)]
    pv = 2 * min(sum(b >= 0 for b in bs), sum(b <= 0 for b in bs)) / len(bs)
    C[name] = dict(n_fit=len(tr), n_test=len(te), coef=float(m.coef_[0][1]), coef_halves=[float(h) for h in halves],
                   logloss_change=float(diff.mean()), ci=[bs[25], bs[974]], p=min(1., pv))
# Benjamini-Hochberg at 10%
ps = sorted((v['p'], k) for k, v in C.items()); mcount = len(ps); bh = set()
for i, (p, k) in enumerate(ps, 1):
    if p <= .10 * i / mcount: bh = {kk for _, kk in ps[:i]}
for k, v in C.items():
    v['pass'] = bool(v['ci'][1] < 0 and np.sign(v['coef_halves'][0]) == np.sign(v['coef_halves'][1]) and k in bh)
    print(f"C {k:26s} test n={v['n_test']:6d} coef {v['coef']:+.3f} halves {v['coef_halves'][0]:+.3f}/{v['coef_halves'][1]:+.3f} "
          f"logloss {v['logloss_change']:+.5f} [{v['ci'][0]:+.5f},{v['ci'][1]:+.5f}] p={v['p']:.3f} {'PASS' if v['pass'] else ''}")

# ---- B. walk-forward replay
def night_cands(night, chance):
    out = []
    for r in night.itertuples():
        q = fan_implied(r.f)
        if q >= .99: continue
        c = chance(r)
        if c is None: continue
        out.append({'game': r.game, 'player': r.player, 'f': c, 'fair': r.f, 'q': q, 'd': 1 / q, 'amer': lib.amer(q), 'won': bool(r.won),
                    'name': r.name, 'stat': r.stat, 'side': r.side, 'line': r.line, 'band': round(r.f * 20)})
    return out
def five(cands):
    ents = []; used = set()
    for _ in range(5):
        t = lib.solve([c for c in cands if c['player'] not in used])
        if not t: break
        ents.append(t); used |= {c['player'] for c in t}
    return ents
MODELS = {'BOOK': lambda r: r.f, 'PAGE': lambda r: None if r.pm != r.pm else sig(BLEND[0] + BLEND[1] * lg(r.f) + BLEND[2] * lg(r.pm))}
B = {}
for mname, chance in MODELS.items():
    nights = []
    last = '2026-12-15' if mname == 'PAGE' else '2026-12-17'
    for date, night in R[(R.date <= last)].groupby('date'):
        if mname == 'PAGE': night = night[night.pm.notna()]
        cands = night_cands(night, chance)
        if len({c['game'] for c in cands}) < 3: continue
        ents = five(cands)
        if not ents: continue
        bandrate = collections.defaultdict(lambda: [0, 0.])
        for c in cands: bandrate[c['band']][0] += c['won']; bandrate[c['band']][1] += c['fair']
        nights.append(dict(date=date, entries=[dict(legs=[{k: c[k] for k in ('name', 'stat', 'side', 'line', 'amer', 'f', 'fair', 'won')} for c in t],
                                                     stated=math.prod(c['f'] for c in t), fair=math.prod(c['fair'] for c in t),
                                                     won=all(c['won'] for c in t), price=math.prod(c['d'] for c in t)) for t in ents],
                           band_ratio={str(b): v[0] / v[1] for b, v in bandrate.items() if v[1] > 0},
                           chosen=[(c['won'], c['f'], c['fair'], c['band']) for t in ents for c in t]))
    ch = [c for n in nights for c in n['chosen']]
    hits = sum(c[0] for c in ch); stated = sum(c[1] for c in ch); fair = sum(c[2] for c in ch)
    # winner's curse: chosen legs' hits/fair vs the same bands' hits/fair that night
    exp_band = sum(c[2] * n['band_ratio'].get(str(c[3]), 1) for n in nights for c in n['chosen'])
    wins = sum(e['won'] for n in nights for e in n['entries']); probs = [e['stated'] for n in nights for e in n['entries']]
    # Poisson-binomial: P(wins <= observed)
    dist = np.zeros(len(probs) + 1); dist[0] = 1
    for p in probs: dist[1:] = dist[1:] * (1 - p) + dist[:-1] * p; dist[0] *= (1 - p)
    p_low = float(dist[:wins + 1].sum())
    nightly_any = [1 - math.prod(1 - e['stated'] for e in n['entries']) for n in nights]
    B[mname] = dict(nights=len(nights), legs=len(ch), hits=hits, stated=stated, fair=fair, hits_over_stated=hits / stated, hits_over_fair=hits / fair,
                    hits_over_same_band=hits / exp_band, entries=len(probs), entry_wins=wins, expected_entry_wins=sum(probs),
                    p_wins_this_low_or_lower=p_low, nights_any_hit=sum(any(e['won'] for e in n['entries']) for n in nights),
                    expected_nights_any=sum(nightly_any), detail=nights)
    print(f"B {mname}: {len(nights)} nights, legs {hits}/{len(ch)} hit, hits/stated {hits/stated:.3f}, hits/fair {hits/fair:.3f}, "
          f"hits/same-band {hits/exp_band:.3f}; entries won {wins} of {len(probs)} (expected {sum(probs):.2f}, P(this low or lower) {p_low:.2f}); "
          f"nights with a hit {B[mname]['nights_any_hit']} (expected {B[mname]['expected_nights_any']:.2f})")
# B4: PAGE vs BOOK on common nights: realized hits / fair of chosen legs, difference
common = sorted(set(n['date'] for n in B['PAGE']['detail']) & set(n['date'] for n in B['BOOK']['detail']))
bynight = {m: {n['date']: n for n in B[m]['detail']} for m in B}
def rr(m, ds): return sum(c[0] for d_ in ds for c in bynight[m][d_]['chosen']) / sum(c[2] for d_ in ds for c in bynight[m][d_]['chosen'])
def anyfair(m, ds): return sum(1 - math.prod(1 - e['fair'] for e in bynight[m][d_]['entries']) for d_ in ds)
bs = []
for _ in range(2000):
    s = [rnd.choice(common) for _ in common]; bs.append(rr('PAGE', s) - rr('BOOK', s))
bs.sort()
B['PAGE_vs_BOOK'] = dict(nights=len(common), page=rr('PAGE', common), book=rr('BOOK', common), diff=rr('PAGE', common) - rr('BOOK', common),
                         ci=[bs[50], bs[1949]], fair_any_page=anyfair('PAGE', common) / len(common), fair_any_book=anyfair('BOOK', common) / len(common))
print('B4 PAGE vs BOOK', {k: (round(v, 4) if isinstance(v, float) else v) for k, v in B['PAGE_vs_BOOK'].items()})

# ---- D. same-game pairs
D = {}
pick = {}
for r in R.itertuples():
    k = (r.game, r.player, r.stat, r.side)
    if k not in pick or abs(r.f - .5) < abs(pick[k].f - .5): pick[k] = r
bygame = collections.defaultdict(list)
for r in pick.values(): bygame[r.game].append(r)
def bucket(sp): return 'all' if sp is None else ('spread<6' if sp < 6 else 'spread 6-10' if sp <= 10 else 'spread>10')
acc = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0., 0]))
for g, L in bygame.items():
    for i in range(len(L)):
        for j in range(i + 1, len(L)):
            a, b = L[i], L[j]
            if a.player == b.player or a.stat != b.stat: continue
            rel = 'teammates' if a.team == b.team else 'opponents'
            sides = 'Over+Over' if a.side == b.side == 'Over' else 'Under+Under' if a.side == b.side else 'Over+Under'
            for bk in ('all', bucket(a.abs_spread if a.abs_spread == a.abs_spread else None)):
                cell = acc[f'{rel} same stat {sides} | {bk}'][g]
                cell[0] += a.won and b.won; cell[1] += a.f * b.f; cell[2] += 1
for name, per in acc.items():
    gl = list(per); tot = [sum(per[g][0] for g in gl), sum(per[g][1] for g in gl)]
    if tot[1] < 30: continue
    bs = []
    for _ in range(1000):
        s = [rnd.choice(gl) for _ in gl]; bs.append(sum(per[g][0] for g in s) / sum(per[g][1] for g in s))
    bs.sort()
    D[name] = dict(pairs=sum(per[g][2] for g in gl), games=len(gl), ratio=tot[0] / tot[1], ci=[bs[25], bs[974]])
for k in sorted(D): print(f"D {k:48s} pairs {D[k]['pairs']:6d} ratio {D[k]['ratio']:.3f} [{D[k]['ci'][0]:.3f},{D[k]['ci'][1]:.3f}]")

json.dump(dict(C=C, B={k: ({kk: vv for kk, vv in v.items() if kk != 'detail'} if isinstance(v, dict) else v) for k, v in B.items()},
               B_detail={k: B[k]['detail'] for k in ('PAGE', 'BOOK')}, D=D), open(out_p, 'w'), indent=1, default=float)
