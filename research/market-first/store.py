"""Readers for the raw store (capture_kalshi.py, capture_injury.py). Point-in-time helpers: a price at time t is the
last 1-minute candle that closed at or before t (Kalshi emits a candle only when the quote or a trade changed)."""
import gzip, json, glob, os, re, bisect
from datetime import datetime, timezone
import numpy as np

STAT = {'KXNBAPTS': 'Points', 'KXNBAREB': 'Rebounds', 'KXNBAAST': 'Assists', 'KXNBA3PT': 'Threes'}

class Market:
    __slots__ = ('ticker', 'player', 'team', 'strike', 'result', 'ts', 'bid', 'ask', 'trade_low', 'trade_high')
    def __init__(self, m, candles):
        self.ticker = m['ticker']; self.player = m['title'].split(':')[0].strip()
        self.team = re.match(r'[A-Z]+?(?=[A-Z][A-Z]+\d)', self.ticker.split('-')[2])
        self.team = self.team.group(0) if self.team else None
        self.strike = m.get('floor_strike'); self.result = m.get('result')
        c = sorted(candles, key=lambda x: x['end_period_ts'])
        f = lambda x, k: float((x.get(k) or {}).get('close_dollars') or 'nan')
        self.ts = np.array([x['end_period_ts'] for x in c], dtype=np.int64)
        self.bid = np.array([f(x, 'yes_bid') for x in c]); self.ask = np.array([f(x, 'yes_ask') for x in c])
        low = lambda x: float((x.get('price') or {}).get('low_dollars') or 'nan') if float(x.get('volume_fp') or 0) > 0 else np.nan
        high = lambda x: float((x.get('price') or {}).get('high_dollars') or 'nan') if float(x.get('volume_fp') or 0) > 0 else np.nan
        self.trade_low = np.array([low(x) for x in c]); self.trade_high = np.array([high(x) for x in c])
    def quote(self, t):
        """(bid, ask) as of unix time t, or None before the first candle."""
        i = bisect.bisect_right(self.ts, t) - 1
        return None if i < 0 else (self.bid[i], self.ask[i])
    def usable(self, t, max_spread=.06):
        q = self.quote(t)
        if q is None: return None
        b, a = q
        return q if (b > 0 and a < 1 and a - b <= max_spread + 1e-9) else None
    def traded_below(self, price, t0, t1):
        """A trade printed strictly below price in (t0, t1]: a resting Yes bid at price would have filled."""
        m = (self.ts > t0) & (self.ts <= t1); return bool(np.nanmin(self.trade_low[m], initial=np.inf) < price - 1e-9)
    def traded_above(self, price, t0, t1):
        m = (self.ts > t0) & (self.ts <= t1); return bool(np.nanmax(self.trade_high[m], initial=-np.inf) > price + 1e-9)

def load_event(path):
    d = json.load(gzip.open(path))
    candles = {c.get('market_ticker') or c.get('ticker'): c.get('candlesticks', []) for c in d['candles']}
    tip = int(datetime.fromisoformat(d['tip']).timestamp())
    markets = [Market(m, candles.get(m['ticker'], [])) for m in d['markets'] if m.get('strike_type') == 'greater']
    return {'event': d['event'], 'series': d['series'], 'stat': STAT.get(d['series']), 'tip': tip,
            'date': os.path.basename(os.path.dirname(path)), 'markets': markets}

def events(store, start=None, end=None):
    for p in sorted(glob.glob(os.path.join(store, 'kalshi', '*', '*.json.gz'))):
        day = os.path.basename(os.path.dirname(p))
        if (start and day < start) or (end and day > end): continue
        yield p

taker_fee = lambda p: .07 * p * (1 - p)
maker_fee = lambda p: .0175 * p * (1 - p)
