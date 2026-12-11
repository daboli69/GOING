# Build per-fight table: quotes at T-24h, T-6h and close, outcomes, ensemble forecast.
import json,math,bisect,re,unicodedata,sys
sys.path.insert(0,'/home/user/GOING/research/edge/scripts')
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/ufc/'
def fee(P): return math.ceil(0.07*P*(1-P)*100-1e-9)/100
def ts(s):
    from datetime import datetime
    return datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()
def quote_at(c,t,maxspread=1.0):
    ends=[x[0] for x in c]
    i=bisect.bisect_right(ends,t+60)-1
    while i>=0:
        e,b,a=c[i][0],c[i][1],c[i][2]
        if b is not None and a is not None and 0<b<a<1 and a-b<=maxspread: return b,a,e
        i-=1
    return None
def norm(s): return re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower())
