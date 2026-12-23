# Part A2: league touchdowns against the closing lines, by week of 2026.  python3 scoring.py DIR
import csv,sys,math,collections
D=sys.argv[1];games={r['game_id']:r for r in csv.DictReader(open(D+'/games.csv'))};A,B=-3.118,1.2841
def tds(y):
    t=collections.Counter()
    for r in csv.DictReader(open(f'{D}/sp{y}.csv')):t[(r['game_id'],r['team'])]+=int(float(r['rushing_tds'] or 0))+int(float(r['receiving_tds'] or 0))
    return t
def rows(y):
    t=tds(y);out=[]
    for g,r in games.items():
        if r['season']!=str(y) or not r['home_score'] or r['home_score']=='NA' or not r['total_line'] or not r['spread_line']:continue
        T,S=float(r['total_line']),float(r['spread_line'])
        for team,p in((r['home_team'],(T+S)/2),(r['away_team'],(T-S)/2)):out.append((int(r['week']),g,p,t[(g,team)],r['game_type']))
    return out
if __name__=='__main__':
    for y in range(2019,2027):
        v=rows(y);m=sum(math.exp(A+B*math.log(max(3,x[2]))) for x in v);print(y,len(v),'team-games, TDs',sum(x[3] for x in v),'model',round(m),'ratio',round(sum(x[3] for x in v)/m,3))
    v=rows(2026)
    for w in sorted({x[0] for x in v}):
        k=[x for x in v if x[0]==w];m=sum(math.exp(A+B*math.log(max(3,x[2]))) for x in k);print('  week',w,len(k)//2,'games TDs',sum(x[3] for x in k),'expected',round(m,1))
