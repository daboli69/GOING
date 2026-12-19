"""Edge v3 (PREREG.md): diagnosis, tests T1-T5, promo values.
Usage: python3 -I analysis.py WORK_DIR PICKS_DIR OUT.json
WORK_DIR has legs.pkl and fanatics.pkl (build.py); PICKS_DIR has the tracker's picks-*.json."""
import sys, json, glob, math, random, collections, datetime, bisect
import numpy as np, pandas as pd
from scipy.stats import norm
work, picks_dir, out_p = sys.argv[1:4]
rnd = random.Random(20261219)
legs = pd.read_pickle(work + '/legs.pkl'); fan = pd.read_pickle(work + '/fanatics.pkl')

def imp(a):
    try: a = float(str(a).replace('+', ''))
    except Exception: return None
    if abs(a) < 100: return None
    return 100 / (a + 100) if a > 0 else -a / (-a + 100)
def fee(c): return math.ceil(.07 * c * (1 - c) * 100 - 1e-9) / 100 if 0 < c < 1 else 0
def at(path, t):
    """Price in force at minute t (the last change at or before t)."""
    if not path: return None
    i = bisect.bisect_right([p[0] for p in path], t) - 1
    return path[i][1] if i >= 0 else None

# ---------- Kalshi pairs: Over (Yes) and Under (No) legs of the same strike give a midpoint and spread over time.
K = legs[(legs.provider == 'Kalshi') & legs.path.notna()]
pairs = {}
for r in K.itertuples():
    pairs.setdefault((r.game, r.player, r.stat, r.line), {})[r.side] = r
def kalshi_state(key, side, t):
    p = pairs.get(key)
    if not p or 'Over' not in p or 'Under' not in p: return None
    ao, au = imp(at(p['Over'].path, t)), imp(at(p['Under'].path, t))
    if ao is None or au is None: return None
    mid_over = (ao + 1 - au) / 2
    return dict(mid=mid_over if side == 'Over' else 1 - mid_over, spread=ao + au - 1, ask=ao if side == 'Over' else au)
def kalshi_close(key, side, tip):
    p = pairs.get(key)
    if not p or 'Over' not in p or 'Under' not in p or tip is None: return None
    last = min(p['Over'].last_at or 0, p['Under'].last_at or 0)
    if not last or tip - last > 60 or last > tip: return None
    return kalshi_state(key, side, last)

def cluster_t(values, groups):
    g = collections.defaultdict(list)
    for v, k in zip(values, groups): g[k].append(v)
    G, N = len(g), len(values)
    if G < 2 or N == 0: return None, None
    m = sum(values) / N
    var = G / (G - 1) * sum((sum(x) - m * len(x)) ** 2 for x in g.values()) / N ** 2
    return m, (m / math.sqrt(var) if var > 0 else None)

# ---------- 1. Diagnosis on GOING's tracked NBA prop picks (Pick Tracker leans), Dec 10 on
pk = []
for f in sorted(glob.glob(picks_dir + '/picks-*.json')):
    for p in json.load(open(f)):
        m = (p.get('tools') or {}).get('nba-props')
        if not m or m.get('lean') is False or p.get('provider') != 'Kalshi' or p.get('result') not in ('won', 'lost'): continue
        if p['date'] < '2026-12-10': continue
        pk.append(p)
STAT = {'Points': 'Points', 'Rebounds': 'Rebounds', 'Assists': 'Assists', 'Threes': 'Threes'}
dk = legs[(legs.provider == 'DraftKings') & legs.path.notna()]
dk_index = {(r.game, r.player, r.stat, r.line, r.side): r for r in dk.itertuples()}
fan_index = {}
MK = {'points': 'Points', 'rebounds': 'Rebounds', 'assists': 'Assists', 'threes': 'Threes', 'threes made': 'Threes'}
name_of = {}
for r in legs.itertuples(): name_of[(r.game, r.name)] = r.player
for r in fan.itertuples():
    stat = MK.get(str(r.market).lower())
    pid = name_of.get((r.game, r.name))
    if not stat or not pid or not r.path: continue
    line = r.line - .5 if r.kind == 'milestone' else r.line
    fan_index[(r.game, pid, stat, line)] = r

def book_cost(provider, path_or_row, side, t, kind=None):
    if provider == 'DraftKings':
        return imp(at(path_or_row.path, t))
    # Fanatics: path entries [minute, over, under]
    pth = path_or_row.path
    i = bisect.bisect_right([p[0] for p in pth], t) - 1
    if i < 0: return None
    v = pth[i][1] if side == 'Over' else pth[i][2]
    return imp(v)

diag = []
for p in pk:
    key = (str(p['game']), str(p['id']), STAT.get(p['market']), float(p['line']))
    tc = datetime.datetime.fromisoformat(p['at'].replace('Z', '+00:00')).timestamp() / 60
    tip = datetime.datetime.fromisoformat(p['start'].replace('Z', '+00:00')).timestamp() / 60
    s = kalshi_state(key, p['side'], tc); c = kalshi_close(key, p['side'], tip)
    if not s or not c: continue
    cost = imp(p['odds']); cost = cost + fee(cost)
    y = 1 if p['result'] == 'won' else 0
    best = cost
    d = dk_index.get(key + (p['side'],))
    if d is not None:
        v = book_cost('DraftKings', d, p['side'], tc)
        if v: best = min(best, v)
    fz = fan_index.get(key)
    if fz is not None:
        v = book_cost('Fanatics', fz, p['side'], tc)
        if v: best = min(best, v)
    first_leg = pairs[key][p['side']]
    first_cost = imp(first_leg.first); first_cost = first_cost + fee(first_cost) if first_cost else None
    diag.append(dict(game=key[0], stat=key[2], side=p['side'], hours=(tip - tc) / 60, cost=cost, y=y, mid=s['mid'], spread=s['spread'],
                     close=c['mid'], close_cost=c['ask'] + fee(c['ask']), best=best, first_cost=first_cost,
                     band='under -150' if cost > .6 else '-150 to +150' if cost >= .4 else 'over +150'))
D = pd.DataFrame(diag)
def summarize(df):
    n = len(df)
    if not n: return None
    tot, t_tot = cluster_t(list(df.y - df.cost), list(df.game))
    return dict(picks=n, games=int(df.game.nunique()), edge_over_price=tot, t=t_tot,
                margin=float((df.cost - df.mid).mean()), timing=float((df.close - df.mid).mean()), side_vs_close=float((df.y - df.close).mean()),
                line_shopping=float((df.cost - df.best).mean()), share_better_elsewhere=float((df.best < df.cost - 1e-9).mean()),
                at_first_seen=float((df.cost - df.first_cost).dropna().mean()) if df.first_cost.notna().any() else None,
                at_close=float((df.cost - df.close_cost).mean()))
diagnosis = {'all': summarize(D)}
for col in ('stat', 'band'):
    for k, g in D.groupby(col): diagnosis[f'{col}: {k}'] = summarize(g)
D['when'] = pd.cut(D.hours, [-1, 1, 4, 1e9], labels=['under 1 h', '1-4 h', '4 h or more'])
for k, g in D.groupby('when', observed=True): diagnosis[f'before tip: {k}'] = summarize(g)
print('DIAG', json.dumps(diagnosis['all'], default=float))

# Other sports from the Pick Tracker: edge over price and the share the margin explains (Kalshi margin measured on NBA by band).
kal_margin = D.groupby('band').apply(lambda g: float((g.cost - g.mid).mean()), include_groups=False).to_dict()
other = collections.defaultdict(list)
for f in sorted(glob.glob(picks_dir + '/picks-*.json')):
    for p in json.load(open(f)):
        if p.get('result') not in ('won', 'lost') or not p.get('odds'): continue
        for t, m in (p.get('tools') or {}).items():
            if m.get('lean') is False or ':' in t or t == 'nba-props': continue
            c = imp(p['odds'])
            if c is None: continue
            if p.get('provider') == 'Kalshi': c += fee(c); marg = kal_margin.get('under -150' if c > .6 else '-150 to +150' if c >= .4 else 'over +150')
            else: marg = c - .5 if abs(c - .5238) < .03 else None
            other[t].append((1 if p['result'] == 'won' else 0) - c); other[t + '|margin'].append(marg)
others = {}
for t in [k for k in other if '|' not in k]:
    v = other[t]; mg = [x for x in other[t + '|margin'] if x is not None]
    others[t] = dict(picks=len(v), edge_over_price=sum(v) / len(v), margin=sum(mg) / len(mg) if mg else None)

# ---------- 2. Tests
def book_lag(provider_rows, provider):
    flags = []
    for key, r, side in provider_rows:
        if key not in pairs: continue
        tip = r.tip
        times = sorted({p[0] for p in r.path} | {p[0] for p in pairs[key].get('Over').path} | {p[0] for p in pairs[key].get('Under').path}) if 'Over' in pairs[key] and 'Under' in pairs[key] else []
        for t in times:
            if tip is None or t > tip - 60: break
            s = kalshi_state(key, side, t)
            b = book_cost(provider, r, side, t)
            if not s or b is None or s['spread'] > .04: continue
            if b <= s['mid'] - .02:
                c = kalshi_close(key, side, tip)
                if not c: break
                y = None
                o = pairs[key][side]
                y = 1 if o.result == 'won' else 0 if o.result == 'lost' else None
                b15 = book_cost(provider, r, side, t + 15)
                before = kalshi_state(key, side, t - 30)
                flags.append(dict(game=key[0], t=t, tip=tip, gap=s['mid'] - b, clv=c['mid'] - b, res=None if y is None else y - b, provider=provider,
                                  hours=(tip - t) / 60, stat=key[2], move30=None if not before else s['mid'] - before['mid'],
                                  takeable=b15 is not None and abs(b15 - b) < 1e-9, price=b, date=datetime.datetime.utcfromtimestamp(t * 60).strftime('%Y-%m-%d')))
                break
    return flags
dk_rows = [((r.game, r.player, r.stat, r.line), r, r.side) for r in dk.itertuples()]
fan_rows = []
for key, r in fan_index.items():
    for side in ('Over', 'Under'): fan_rows.append((key, r, side))
T1 = book_lag(dk_rows, 'DraftKings')
T2 = book_lag(fan_rows, 'Fanatics')

# T3 speed: a Kalshi mid move of 4+ cents in 30 minutes, the book unchanged 10 minutes later: bet with the move.
T3 = []
for provider, rows in (('DraftKings', dk_rows), ('Fanatics', fan_rows)):
    for key, r, side in rows:
        p = pairs.get(key)
        if not p or 'Over' not in p or 'Under' not in p or r.tip is None: continue
        times = sorted({x[0] for x in p['Over'].path} | {x[0] for x in p['Under'].path})
        for t in times:
            if t + 10 > r.tip - 20: break
            now, before = kalshi_state(key, side, t), kalshi_state(key, side, t - 30)
            if not now or not before or now['spread'] > .04 or now['mid'] - before['mid'] < .04: continue
            b0, b1 = book_cost(provider, r, side, t - 30), book_cost(provider, r, side, t + 10)
            if b0 is None or b1 is None or abs(b1 - b0) > 1e-9: continue
            c = kalshi_close(key, side, r.tip)
            if not c: break
            o = p[side]; y = 1 if o.result == 'won' else 0 if o.result == 'lost' else None
            T3.append(dict(game=key[0], clv=c['mid'] - b1, res=None if y is None else y - b1, provider=provider, gap=now['mid'] - b1))
            break

def test_of(rows, field='clv'):
    v = [r[field] for r in rows if r.get(field) is not None]; g = [r['game'] for r in rows if r.get(field) is not None]
    m, t = cluster_t(v, g)
    p = None if t is None else float(1 - norm.cdf(t))
    return dict(n=len(v), games=len(set(g)), mean=m, t=t, p_one_sided=p)
tests = {'T1 book lag DraftKings': test_of(T1), 'T2 book lag Fanatics': test_of(T2), 'T3 speed after Kalshi move': test_of(T3)}
# Robustness (not new tests): only prices still posted 15 minutes after the flag, i.e. ones that could be taken.
for name, rows in (('T1', T1), ('T2', T2)):
    tests[name + ' takeable 15 min later (robustness)'] = dict(test_of([r for r in rows if r['takeable']]), secondary=True)
for name, rows in (('T1', T1), ('T2', T2), ('T3', T3)):
    tests[name + ' outcome minus price (secondary)'] = dict(test_of(rows, 'res'), secondary=True)

# T4 market selection and T5 early lines on the decision log's Selected legs.
sel = []
for r in legs[legs.selected].drop_duplicates(['game', 'player', 'stat', 'line', 'side']).itertuples():
    key = (r.game, r.player, r.stat, r.line)
    s = kalshi_state(key, r.side, r.captured) if r.captured else None
    c = kalshi_close(key, r.side, r.tip)
    f = kalshi_state(key, r.side, r.first_at) if r.first_at else None
    if not s or not c: continue
    cost = imp(r.price)
    if cost is None: continue
    if r.provider == 'Kalshi': cost = cost + fee(cost)
    sel.append(dict(game=r.game, stat=r.stat, alt=r.alternate, band='under -150' if cost > .6 else '-150 to +150' if cost >= .4 else 'over +150',
                    hours=(r.tip - r.captured) / 60, clv=c['mid'] - s['mid'], early=(c['mid'] - f['mid']) if f else None))
S = pd.DataFrame(sel)
if len(S):
    S['when'] = pd.cut(S.hours, [-1, 1, 4, 1e9], labels=['under 1 h', '1-4 h', '4 h or more'])
    groups = [('stat', v) for v in ('Points', 'Rebounds', 'Assists', 'Threes')] + [('alt', True), ('alt', False)] + \
             [('band', b) for b in ('under -150', '-150 to +150', 'over +150')] + [('when', w) for w in ('under 1 h', '1-4 h', '4 h or more')]
    for col, val in groups:
        g = S[S[col] == val]
        tests[f'T4 market selection: {col}={val}'] = test_of(g.to_dict('records'))
    tests['T5 early lines'] = test_of([dict(game=r['game'], clv=r['early']) for r in sel if r['early'] is not None])

# Benjamini-Hochberg at 10% over the primary tests, and t >= 3.
prim = [(k, v) for k, v in tests.items() if not v.get('secondary') and v.get('p_one_sided') is not None]
prim.sort(key=lambda kv: kv[1]['p_one_sided']); m = len(prim); passed_bh = set()
for i, (k, v) in enumerate(prim, 1):
    if v['p_one_sided'] <= .10 * i / m: passed_bh = {kk for kk, _ in prim[:i]}
for k, v in tests.items():
    if v.get('secondary'): continue
    # Added after the first run (disclosed in RESULTS.md): a t clustered on fewer than 20 games is not interpretable,
    # so such a group cannot pass. This only removes passes.
    v['pass'] = bool(k in passed_bh and (v.get('t') or 0) >= 3 and (v.get('mean') or 0) > 0 and (v.get('games') or 0) >= 20)
print('TESTS'); [print(' ', k, {kk: (round(vv, 4) if isinstance(vv, float) else vv) for kk, vv in v.items()}) for k, v in tests.items()]

# ---------- 4. Promotions: NBA Jackpot at the book's chance, FanCash share by number of winning entries.
promo = {}
for name, chance, decimal, pool in (('Fanatics NBA Jackpot', .048, 21.0, 100000), ('Fanatics NFL TD Jackpot (Sunday)', .085, 11.0, 100000)):
    stake = 5
    parlay_ev = stake * (chance * decimal - 1)
    rows = []
    for winners in (10, 50, 100, 250, 500, 1000, 2500, 5000):
        share = pool / winners
        rows.append(dict(winners=winners, ev_per_entry=parlay_ev + chance * share, roi=(parlay_ev + chance * share) / stake))
    breakeven = chance * pool / (-parlay_ev) if parlay_ev < 0 else None
    promo[name] = dict(chance=chance, decimal=decimal, parlay_ev=parlay_ev, by_winners=rows, breakeven_winners=breakeven)

json.dump(dict(diagnosis=diagnosis, others=others, kalshi_margin_by_band=kal_margin, tests=tests, promo=promo,
               counts=dict(diag_picks=len(D), selected=len(S), T1=len(T1), T2=len(T2), T3=len(T3))), open(out_p, 'w'), indent=1, default=float)
pd.DataFrame(T1 + T2).to_pickle(work + '/flags.pkl')
