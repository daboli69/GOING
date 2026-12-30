# Early or late? The same picker run on Fanatics' prices 4 hours before the reading time, 1 hour before it, and at it (an hour before the
# first tip), on the 13 nights with real Fanatics prices. Judged on closing prices for players who played; sitting is added from the measured
# rates by hours to tip, because a player ruled out in between has often left the board and would be missed here.
import judge as J, numpy as np, pandas as pd
from concurrent.futures import ProcessPoolExecutor
lib = J.lib
S = '/tmp/claude-0/s/827694363349/scratchpad/'
lo = lambda p: np.log(np.clip(p, .005, .995) / (1 - np.clip(p, .005, .995)))
sg = lambda x: 1 / (1 + np.exp(-x))
B = pd.concat([lib.board(S + 'fj/find/legs.csv.gz'), J.B], ignore_index=True)
B = B[(B.real == 1) & (B.void == 0) & (B.price_age_min <= 90)].copy()
B['close'] = B.kalshi_mid_close.fillna(B.kalshi_mid).fillna(B.fair_close).fillna(B.fair).fillna(B.own_chance)
B = B[B.price_4h_older.notna() & B.price_1h_older.notna()].reset_index(drop=True)
bands = [-1000, -500, -300, -150, 150, 250, 400, 1000]
ratio = np.array([.946, .933, .932, .932, .933, .911, .866, .779, .632])
def own(a):
    a = np.asarray(a, float)
    return np.minimum(.995, 1 / lib.dec(a) * ratio[np.searchsorted(bands, a, side='right')])
def job(x):
    d, seed = x
    N = B[B.date == d]
    if seed:
        r = np.random.default_rng(seed)
        ids = N.athlete_id.unique()
        N = N[N.athlete_id.isin(r.choice(ids, int(len(ids) * .65), replace=False))]
    out = []
    for name, col in (('4 hours earlier', 'price_4h_older'), ('1 hour earlier', 'price_1h_older'), ('an hour before first tip', 'price')):
        n = N.copy()
        n['decimal'] = lib.dec(n[col])
        l = lo(own(n[col]))
        g = (lo(n.model_plain) - l).where(n.model_plain.notna(), 0)
        p = sg(l + .184 * g + .708 * n['lean'].fillna(0) * np.where(n.side == 'Over', 1, -1))
        for t in lib.tickets(n, p, target=21., step=.005):
            q = B.loc[t]
            out.append(dict(m=name, date=d, seed=seed, n=len(t), c=q.close.prod(), won=q.won.min(), still=lib.dec(q.price).prod() >= 21))
    return out
if __name__ == '__main__':
    X = [(d, s) for s in range(0, 7) for d in sorted(B.date.unique())]
    with ProcessPoolExecutor(4) as e:
        R = pd.DataFrame(sum(e.map(job, X), []))
    print(R.groupby([R.seed == 0, 'm']).agg(k=('c', 'size'), legs=('n', 'mean'), chance=('c', 'mean'), won=('won', 'mean'), still=('still', 'mean')).round(4))
    p = R.groupby(['date', 'm']).c.mean().unstack()
    print(p.round(4))
    late = p['an hour before first tip']
    for c in p:
        d = p[c] - late
        print(c, 'against late', round(d.mean(), 4), 'se', round(d.std() / len(d) ** .5, 4), 'nights better', (d > 0).sum(), 'of', len(d))
