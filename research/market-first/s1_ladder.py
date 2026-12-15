"""S1 ladder shape (PREREG.md). At tip - 60 minutes fit a negative binomial to each player's usable strikes; strikes off
the fitted curve by at least THETA are signals; CLV to the close (tip - 2 minutes) for taker and maker entries.
Usage: python3 -I s1_ladder.py STORE OUT.json [--counts-only]"""
import sys, os, json, math
import numpy as np
from scipy.optimize import minimize
from scipy.stats import nbinom
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from store import events, load_event, taker_fee, maker_fee
STORE, OUT = sys.argv[1], sys.argv[2]; COUNTS = '--counts-only' in sys.argv
START, END, THETAS, PRIMARY = '2026-11-15', '2026-12-14', (.03, .04, .06), .04

def fit(strikes, mids):
    """Least squares NB fit of P(X > floor_strike) to the mids; returns (mean, size)."""
    k = np.floor(np.array(strikes))
    def loss(x):
        mu, size = math.exp(x[0]), math.exp(x[1])
        return float(np.sum((nbinom.sf(k, size, size / (size + mu)) - mids) ** 2))
    best = None
    for mu0 in (np.median(strikes), np.mean(strikes) + 1):
        for s0 in (2., 8., 30.):
            r = minimize(loss, [math.log(max(mu0, .5)), math.log(s0)], method='Nelder-Mead', options={'xatol': 1e-4, 'fatol': 1e-8, 'maxiter': 800})
            if best is None or r.fun < best.fun: best = r
    mu, size = math.exp(best.x[0]), math.exp(best.x[1])
    return mu, size, nbinom.sf(k, size, size / (size + mu))

rows, ladders = [], 0
for path in events(STORE, START, END):
    e = load_event(path)
    td, tc = e['tip'] - 3600, e['tip'] - 120
    by = {}
    for m in e['markets']: by.setdefault(m.player, []).append(m)
    for player, ms in by.items():
        use = [(m, m.usable(td)) for m in ms]; use = [(m, q) for m, q in use if q]
        if len(use) < 3: continue
        ladders += 1
        strikes = np.array([m.strike for m, _ in use]); mids = np.array([(b + a) / 2 for _, (b, a) in use])
        mu, size, fitted = fit(strikes, mids)
        for (m, (b, a)), mid, f in zip(use, mids, fitted):
            close = m.quote(tc)
            if close is None: continue
            cm = (close[0] + close[1]) / 2; d = mid - f
            yes = d < 0
            taker = (cm - a - taker_fee(a)) if yes else (b - cm - taker_fee(1 - b))
            # maker: rest a Yes bid at b (or a No bid at 1 - a, i.e. sell Yes at a); fills only if traded through
            filled = m.traded_below(b, td, tc) if yes else m.traded_above(a, td, tc)
            maker = ((cm - b - maker_fee(b)) if yes else (a - cm - maker_fee(1 - a))) if filled else None
            rows.append({'date': e['date'], 'event': e['event'], 'stat': e['stat'], 'player': player, 'strike': m.strike,
                         'mid': mid, 'fitted': float(f), 'd': float(d), 'spread': a - b, 'close': cm, 'taker': float(taker),
                         'maker': maker, 'filled': filled, 'result': m.result, 'fit_mean': mu, 'fit_size': size})
out = {'window': [START, END], 'ladders': ladders, 'strikes': len(rows)}
for th in THETAS: out[f'signals_{th}'] = sum(abs(r['d']) >= th for r in rows)
if COUNTS:
    print(json.dumps(out)); sys.exit(0)
rng = np.random.default_rng(20261215)
dates = sorted({r['date'] for r in rows}); di = {d: i for i, d in enumerate(dates)}
def boot(sel, key):
    vals = np.array([r[key] for r in sel]); g = np.array([di[r['date']] for r in sel])
    sums, cnt = np.bincount(g, vals, len(dates)), np.bincount(g, minlength=len(dates))
    bs = [sums[ix].sum() / max(cnt[ix].sum(), 1) for ix in (rng.integers(0, len(dates), len(dates)) for _ in range(2000))]
    return [round(float(x), 4) for x in np.percentile(bs, [2.5, 97.5])]
for th in THETAS:
    sig = [r for r in rows if abs(r['d']) >= th]; mk = [r for r in sig if r['maker'] is not None]
    res = {'signals': len(sig), 'taker_clv': round(float(np.mean([r['taker'] for r in sig])), 4) if sig else None,
           'taker_interval': boot(sig, 'taker') if sig else None, 'maker_fill_rate': round(len(mk) / max(len(sig), 1), 3),
           'maker_clv': round(float(np.mean([r['maker'] for r in mk])), 4) if mk else None, 'maker_interval': boot(mk, 'maker') if mk else None,
           'settled_win_rate': round(float(np.mean([(r['result'] == 'yes') == (r['d'] < 0) for r in sig if r['result'] in ('yes', 'no')])), 4) if sig else None}
    if th == PRIMARY and sig:
        # placebo: same number of usable strikes at random, random side (taker)
        pl = []
        for _ in range(200):
            pick = rng.choice(len(rows), len(sig), replace=False); side = rng.random(len(sig)) < .5
            v = []
            for i, yes in zip(pick, side):
                r = rows[i]; a, b = r['mid'] + r['spread'] / 2, r['mid'] - r['spread'] / 2
                v.append((r['close'] - a - taker_fee(a)) if yes else (b - r['close'] - taker_fee(1 - b)))
            pl.append(np.mean(v))
        res['placebo_95th'] = round(float(np.percentile(pl, 95)), 4); res['placebo_mean'] = round(float(np.mean(pl)), 4)
        res['pass'] = bool(len(sig) >= 300 and res['taker_interval'][0] > 0 and res['taker_clv'] > res['placebo_95th'])
    out[f'theta_{th}'] = res
json.dump({'summary': out, 'rows': rows}, open(OUT, 'w'))
print(json.dumps(out, indent=1))
