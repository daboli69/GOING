"""Production weights for the Jackpot leg chance (PREREG.md E, decided after replay2): price plus the signals whose sign
held in every fit. Recent hit rate and stud were dropped: their November coefficients were about zero and their sign
flipped in the combined fit. Usage: python3 -I weights.py LEGS.pkl OUT.json"""
import sys, json, math
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
R = pd.read_pickle(sys.argv[1]); lg = lambda p: math.log(p / (1 - p))
df = R[R.pm.notna() & R.abs_spread.notna()].copy()
X = pd.DataFrame({'price': df.f.apply(lg), 'blowout': df.abs_spread / 10 * df.sgn, 'b2b': df.b2b * df.sgn,
                  'total_level': df.tot_level * df.sgn, 'projection': df.pm.apply(lg) - df.f.apply(lg)})
out = {}
for name, part in (('nov', df.date < '2026-12-01'), ('dec', df.date >= '2026-12-01'), ('all', df.date == df.date)):
    m = LogisticRegression(C=1e6).fit(X[part].values, df[part].won.values)
    out[name] = dict(zip(['intercept'] + list(X.columns), [round(float(v), 5) for v in [m.intercept_[0], *m.coef_[0]]]), n=int(part.sum()))
    print(name, out[name])
json.dump(out, open(sys.argv[2], 'w'), indent=1)
