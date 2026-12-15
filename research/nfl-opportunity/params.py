"""Freeze production parameters for C1-NFL: settings and priors (tune on 2024), dispersion by stat (fit 2019-2023),
display recalibration maps (Test B, Kalshi lines), and which stats passed Test A.
Usage: python3 -I params.py PG.pkl OUT.json"""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import STATS, ELIG, decayed, priors, means, fit_nb, fit_norm
H = os.path.dirname(os.path.abspath(__file__))
T = json.load(open(os.path.join(H, 'tune_results.json'))); A = json.load(open(os.path.join(H, 'test_a_results.json')))
B = json.load(open(os.path.join(H, 'test_b_results.json')))
h = T['chosen']; fam = {s: T['family'][s]['chosen'] for s in STATS}
d = pd.read_pickle(sys.argv[1]); d = d[d.season <= 2023].reset_index(drop=True)
pri = priors(d[d.season >= 2019]); P = means(d, pri, decayed(d, h['decay'], h['carry']), h)
disp = {}
for s, ycol in STATS.items():
    fit = d.group.isin(ELIG[s]) & (P.n_season >= 3) & (d.season >= 2019)
    c = (fit_nb if fam[s] == 'nb' else fit_norm)(d.loc[fit, ycol].values, P.loc[fit, 'c1_' + s].values)
    disp[s] = {'family': fam[s], 'c0': round(float(c[0]), 5), 'c1': round(float(c[1]), 5)}
market = {'Receptions': 'rec', 'Receiving': 'recyd', 'Rush Attempts': 'ratt', 'Rushing': 'rushyd', 'Passing': 'passyd'}
out = {'version': 'C1-NFL 2026-12-15', 'settings': h, 'priors': {g: {k: round(v, 5) for k, v in x.items()} for g, x in pri.items()},
       'dispersion': disp, 'markets': market,
       'recalibration': {market_name: B['frozen_map'][market_name] for market_name in market if market_name in B['frozen_map']},
       'validated': {s: bool(A['stats'][s]['pass']) for s in STATS},
       'evidence': {'testA': {s: {k: A['stats'][s][k] for k in ('n', 'diff', 'interval', 'baseline', 'pass')} for s in STATS},
                    'testB': {'lines': B['lines'], 'dates': B['dates'], 'raw': B['raw'], 'market': B['market'],
                              'rawMinusMarket': B['raw_minus_market'], 'walkForward': {k: B['walk_forward'][k] for k in ('lines', 'log_loss', 'minus_market', 'slope', 'backtest_net_of_fee')}}}}
json.dump(out, open(sys.argv[2], 'w'), indent=1); print(json.dumps(out['dispersion']), out['validated'])
