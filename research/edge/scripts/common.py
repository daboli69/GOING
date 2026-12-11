import json,math,bisect
import numpy as np
R=__import__('os').environ.get('EDGE_RAW','raw/')
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
def prop(a,c): return a/(a+c)
def additive(a,c): return a-(a+c-1)/2
def power(a,c):
    lo,hi=1.0,20.0
    if a+c<=1: return a/(a+c)
    for _ in range(60):
        k=(lo+hi)/2
        if a**k+c**k>1: lo=k
        else: hi=k
    return a**((lo+hi)/2)
def shin(a,c):
    s=a+c
    if s<=1: return a/s
    def ps(z): return [(math.sqrt(z*z+4*(1-z)*x*x/s)-z)/(2*(1-z)) for x in (a,c)]
    lo,hi=0.0,0.5
    for _ in range(60):
        z=(lo+hi)/2
        if sum(ps(z))>1: lo=z
        else: hi=z
    return ps((lo+hi)/2)[0]
METHODS={'proportional':prop,'power':power,'shin':shin,'additive':additive}
def load():
    picks=json.load(open(R+'picks-mapped.json'))
    C=json.load(open(R+'candles-picks.json'))
    return picks,C
def ts(iso):
    from datetime import datetime
    return datetime.fromisoformat(iso.replace('Z','+00:00')).timestamp()
def quote_at(candles,t):
    """last candle ending at or before t+60 with a two-sided quote: (bid,ask,end_ts)"""
    ends=[c[0] for c in candles]
    i=bisect.bisect_right(ends,t+60)-1
    while i>=0:
        e,b,a=candles[i][0],candles[i][1],candles[i][2]
        if b is not None and a is not None and 0<b<a<1: return b,a,e
        i-=1
    return None
def close_at(candles,start_ts):
    return quote_at(candles,start_ts-60)
