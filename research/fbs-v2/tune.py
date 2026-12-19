"""Development-only tuning (2015-2023): leave-one-season-out within development for the margin and total models,
over a small grid of rating half-life and prior strength. Holdout seasons are never read here."""
import os, sys, json, itertools
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import run

DEV = list(range(2015, 2024))
MX = ['epa_diff', 'succ_diff', 'expl_diff', 'points_diff']
TX = ['epa_sum', 'succ_sum', 'expl_sum', 'points_sum', 'pace_sum']


def design(d, cols, post=True):
    X = d[cols].copy()
    if post:
        X['post'] = d['post']
        X['post_pts'] = d['post'] * d['points_diff']
    X['early'] = (d[['n_h', 'n_a']].min(axis=1) < 3).astype(float) * d['points_diff']
    X.insert(0, 'c', 1.0)
    return X.values.astype(float)


def ols(X, y):
    return np.linalg.lstsq(X, y, rcond=None)[0]


def loso(df, total=False):
    d = df[df['season'].isin(DEV)].dropna(subset=['points_diff'])
    errs = []
    for s in DEV:
        tr, te = d[d['season'] != s], d[d['season'] == s]
        y = 'total' if total else 'margin'; cols = TX if total else MX
        b = ols(design(tr, cols, not total), tr[y].values)
        errs.append(np.abs(design(te, cols, not total) @ b - te[y].values))
    return float(np.mean(np.concatenate(errs)))


if __name__ == '__main__':
    res = []
    for hl, ls in itertools.product([4, 8, 16], [0.5, 1, 2, 4]):
        df = run(hl, ls)
        res.append({'halflife': hl, 'lam': ls, 'margin_mae': round(loso(df), 3), 'total_mae': round(loso(df, True), 3)})
        print(res[-1], flush=True)
    json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'tune.json'), 'w'), indent=1)
