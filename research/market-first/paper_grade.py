"""Grade the paper-trading log (paper_trader.py) once each game's ladders are stored: CLV to the close (tip - 2 min)
net of fees, maker fills from later trades, and settlement profit. Usage: python3 paper_grade.py STORE OUT.json"""
import sys, os, json, glob
import numpy as np
from datetime import datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from store import load_event, taker_fee, maker_fee
STORE, OUT = sys.argv[1], sys.argv[2]
orders = [json.loads(l) for l in open(os.path.join(STORE, 'paper', 'orders.jsonl'))] if os.path.exists(os.path.join(STORE, 'paper', 'orders.jsonl')) else []
cache, graded = {}, []
for o in orders:
    event = o['ticker'].rsplit('-', 2)[0] + '-' + o['ticker'].split('-')[1]
    paths = glob.glob(os.path.join(STORE, 'kalshi', '*', event + '.json.gz'))
    if not paths: continue
    if event not in cache: cache[event] = load_event(paths[0])
    E = cache[event]; m = next((x for x in E['markets'] if x.ticker == o['ticker']), None)
    if m is None: continue
    q = m.quote(E['tip'] - 120)
    if q is None: continue
    close = (q[0] + q[1]) / 2; t = datetime.fromisoformat(o['decided_at']).timestamp(); p = o['price']
    value = close if o['side'] == 'yes' else 1 - close
    if o['type'] == 'maker':
        filled = m.traded_below(p, t, E['tip'] - 120) if o['side'] == 'yes' else m.traded_above(1 - p, t, E['tip'] - 120)
        fee = maker_fee(p)
    else: filled, fee = True, taker_fee(p)
    won = None if m.result not in ('yes', 'no') else (m.result == o['side'])
    graded.append({**o, 'filled': filled, 'close': close, 'clv': (value - p - fee) if filled else None,
                   'profit': ((1 - p - fee) if won else (-p - fee)) if filled and won is not None else None})
summary = {}
for key in sorted({(g['signal'], g['type']) for g in graded}):
    xs = [g for g in graded if (g['signal'], g['type']) == key]; f = [g for g in xs if g['filled']]
    summary['|'.join(key)] = {'orders': len(xs), 'filled': len(f), 'mean_clv': round(float(np.mean([g['clv'] for g in f])), 4) if f else None,
                              'settled': sum(g['profit'] is not None for g in f), 'profit_per_contract': round(float(np.mean([g['profit'] for g in f if g['profit'] is not None])), 4) if any(g['profit'] is not None for g in f) else None}
json.dump({'orders': len(orders), 'graded': len(graded), 'summary': summary}, open(OUT, 'w'), indent=1)
print(json.dumps({'orders': len(orders), 'graded': len(graded), 'summary': summary}, indent=1))
