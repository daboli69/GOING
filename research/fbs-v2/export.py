"""Freeze the tested v2 model for production: margin and total coefficients fitted on development seasons (as in
evaluate.py), the residual SD, the market-anchored layer, last season's final ratings (next season's prior),
returning production and the Elo state before 2022. Writes scripts/data/fbs-v2-state.json."""
import os, sys, json
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import model
from tune import design, ols, TX
from evaluate import SETTINGS, DEV
from elo import replay

df = model.run(SETTINGS['halflife'], SETTINGS['lam'], SETTINGS['carry'])
v1 = pd.read_csv(os.path.join(HERE, 'data', 'v1_rows.csv'), dtype={'id': str})
df['id'] = df['id'].astype(str); df = df.merge(v1, on='id', how='left').dropna(subset=['points_diff', 'elo', 'v1_margin'])
dev = df[df['season'].isin(DEV)]
MXf = SETTINGS['margin_features']
bm = ols(design(dev, MXf), dev['margin'].values); bt = ols(design(dev, TX, False), dev['total'].values)
res = json.load(open(os.path.join(HERE, 'results.json')))
lines = json.load(open(os.path.join(HERE, 'data', 'lines.json')))
old = sorted([g for g in lines if g.get('start') and g.get('homeId') and g.get('awayId') and g['season'] < 2022], key=lambda g: g['start'])
_, elo_state = replay(old)
ret = pd.read_csv(os.path.join(HERE, 'data', 'returning.csv'), dtype={'team': str})
pack = lambda R: {m: [float(R[m][0]), float(R[m][1]), {k: float(v) for k, v in R[m][2].items()}, {k: float(v) for k, v in R[m][3].items()}] for m in model.METRICS}
state = {'settings': SETTINGS, 'margin_features': MXf, 'total_features': TX, 'bm': list(map(float, bm)), 'bt': list(map(float, bt)),
         'sd': res['sd'], 'anchor': res['anchor_coef'], 'finals': {str(s): pack(model.FINALS[s]) for s in (2025, 2026) if s in model.FINALS},
         'rp': {str(s): dict(zip(g['team'], map(float, g['rp']))) for s, g in ret[ret['season'] >= 2025].groupby('season')},
         'elo': {'season': elo_state['season'], 'ratings': {k: float(v) for k, v in elo_state['ratings'].items()}}}
out = os.path.join(HERE, '..', '..', 'scripts', 'data', 'fbs-v2-state.json')
json.dump(state, open(out, 'w'))
print('wrote', out, os.path.getsize(out) // 1024, 'KB')
