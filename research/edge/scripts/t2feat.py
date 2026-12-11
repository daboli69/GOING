import sys;sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from common import *
import re,unicodedata,collections,datetime as dt
picks,C=load()
nba=json.load(open(R+'nba-2027.json'));nhl=json.load(open(R+'nhl-20262027.json'))
inj=json.load(open(R+'injury.json'))
def norm(s):
    s=unicodedata.normalize('NFKD',str(s));s=''.join(c for c in s if not unicodedata.combining(c)).lower()
    s=re.sub(r'[^a-z]','',s);return re.sub(r'(jr|sr|ii|iii|iv)$','',s)
STAT={'KXNBAPTS':6,'KXNBAREB':9,'KXNBAAST':8,'KXNBA3PT':7,'KXNHLGOAL':6,'KXNHLSAVE':9}
def statval(series,log):
    if series=='KXNHLPTS': return (log[6] or 0)+(log[7] or 0)
    return log[STAT[series]]
# NBA: team full name and injury lookups
team_full={k:v[0] for k,v in nba['teams'].items()}
reports=sorted(((v['t'],v['rows']) for v in inj.values()),key=lambda x:x[0])
rep_t=[r[0] for r in reports]
def injury_out(team_abbr,game_date,t):
    """names (normalized) listed Out for this team on the last report at or before t, for this game date"""
    i=bisect.bisect_right(rep_t,t)-1
    if i<0: return None
    full=team_full.get(team_abbr);gd=dt.date.fromisoformat(game_date).strftime('%m/%d/%Y')
    if t-rep_t[i]>6*3600: return None
    out=set()
    for r in reports[i][1]:
        if r['team']==full and r['date']==gd and r['status'] in('Out','Doubtful'):
            last,_,first=r['player'].partition(', ');out.add(norm(first+last))
    return out
nba_name={pid:norm(v[0]) for pid,v in nba['players'].items()}
team_players=collections.defaultdict(list)
for pid,lg in nba['pg'].items():
    for tm in {l[2] for l in lg}: team_players[tm].append((pid,[l for l in lg if l[2]==tm]))
def prior(logs,date): return [l for l in logs if l[1]<date]
rows=[];seen={}
for p in picks:
    seen[p['ticker']]=p  # last capture per ticker wins (picks are ordered by capture)
for tk,p in seen.items():
    if p['res'] not in('yes','no'): continue
    c=C.get(tk) or [];t=ts(p['at']);st=ts(p['start'])
    q=quote_at(c,t)
    if not q: continue
    b,a,e=q
    if t-e>600: continue
    cl=close_at(c,st)
    pm=prop(a,1-b)
    s=p['series'];date=p['date']
    logs=(nba['pg'] if p['sport']=='nba' else nhl['logs']).get(str(p['id']),[])
    pl=prior(logs,date)
    if p['sport']=='nba': mins=[l[5] for l in pl if l[5]]
    else: mins=[l[5]/60 for l in pl if l[5]]
    vals=[statval(s,l) for l in pl if l[5]]
    vals=[v for v in vals if v is not None]
    if len(mins)<3 or not vals: continue
    season_min=np.mean(mins);l5=np.mean(mins[-5:]) if p['sport']=='nhl' else np.mean(mins[:5])
    # nba pg logs are newest first; nhl logs oldest first
    if p['sport']=='nba': l5=np.mean(mins[:5])
    else: l5=np.mean(mins[-5:])
    avg=np.mean(vals)
    gdates=sorted({l[1] for l in pl}) 
    last_game=gdates[-1] if gdates else None
    rest=(dt.date.fromisoformat(date)-dt.date.fromisoformat(last_game)).days if last_game else 7
    # teammates newly out (NBA only): 20+ mpg teammates who played the team's previous game, now listed Out
    tm_out=0
    if p['sport']=='nba':
        out=injury_out(p['team'],date,t)
        if out is None: tm_out=np.nan
        else:
            prev=None
            for pid,lg in team_players[p['team']]:
                if pid==str(p['id']): continue
                pr=[l for l in lg if l[1]<date]
                if not pr: continue
                if np.mean([l[5] for l in pr])<20: continue
                if pr[0][1]==last_game and nba_name.get(pid) in out: tm_out+=1
    vol=sum((x[3] or 0) for x in c if x[0]<=t+60)
    go=p['prob']
    if go is not None: go=go if p['side']=='Over' else 1-go
    elif p['sport']=='nba':
        # GOING's earlier NBA estimate: season hit rate over the line, shrunk with 3 hits and 3 misses
        go=(sum(1 for v in vals if v>p['line'])+3)/(len(vals)+6)
    rows.append(dict(ticker=tk,sport=p['sport'],series=s,date=date,game=p['game'],y=1 if p['res']=='yes' else 0,a=a,b=b,pm=pm,
        pclose=prop(cl[1],1-cl[0]) if cl else None,
        f_go=(math.log(min(max(go,1e-3),1-1e-3)/(1-min(max(go,1e-3),1-1e-3)))-math.log(pm/(1-pm))) if go is not None else ((p['proj']-p['line'])/math.sqrt(max(p['line'],1)) if p.get('proj') is not None else np.nan),
        f_min=l5-season_min,f_tmout=tm_out,f_b2b=1 if rest==1 else 0,f_rest=min(rest,5),f_line=(p['line']-avg)/math.sqrt(max(avg,.5)),
        f_spread=a+(1-b)-1,f_age=(t-ts(p['mopen']))/3600,f_vol=math.log1p(vol)))
json.dump(rows,open(R+'t2-rows.json','w'))
print(len(rows),collections.Counter(r['sport'] for r in rows))
for k in ['f_go','f_min','f_tmout','f_b2b','f_rest','f_line','f_spread','f_age','f_vol']:
    v=np.array([r[k] for r in rows],dtype=float);print(k,'nan %d mean %.3f sd %.3f'%(np.isnan(v).sum(),np.nanmean(v),np.nanstd(v)))
