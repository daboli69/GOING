import os
# Parse Barttorvik super_sked CSVs into one game table (completed games plus upcoming games).
import csv, ast, re, sys, json, datetime as dt
RAW = os.environ.get('CBB_DATA', '.cache/cbb-research/') + 'raw/'
OUT = os.environ.get('CBB_DATA', '.cache/cbb-research/') + 'games.json'
PRED = re.compile(r'^(.+?) (-?\d+(?:\.\d+)?), (\d+)-(\d+) \((\d+)%\)$')

def num(x):
    try:
        return float(x)
    except Exception:
        return None

games = []
for year in range(2019, 2028):
    try:
        rows = list(csv.reader(open(f'{RAW}sked{year}.csv')))
    except FileNotFoundError:
        continue
    for x in rows:
        if len(x) < 55:
            continue
        m, d, y = x[1].split('/')
        date = dt.date(2000 + int(y), int(m), int(d)).isoformat()
        g = dict(season=year, date=date, muid=x[0], t1=x[8], t2=x[14], neutral=x[7] == '1', type=int(num(x[6]) or 0),
                 done=x[23] == '1')
        # Pregame T-Rank prediction archived at tip (col 54); current prediction for games not yet played (col 4).
        pre = None
        if x[54].strip():
            try:
                L = ast.literal_eval(x[54])
                pre = dict(s1=num(L[3]), s2=num(L[4]), text=L[2])
            except Exception:
                pre = None
        cur = PRED.match(x[4].strip())
        g['tv_cur'] = dict(text=x[4], s1=num(x[13]), s2=num(x[19])) if cur else None
        if pre and pre['s1'] is not None:
            pm = PRED.match(pre['text'].strip())
            wp_fav = int(pm.group(5)) / 100 if pm else None
            fav = pm.group(1) if pm else None
            g['tv'] = dict(s1=pre['s1'], s2=pre['s2'], wp2=(wp_fav if fav == g['t2'] else 1 - wp_fav) if wp_fav is not None else None)
        else:
            g['tv'] = None
        if g['done']:
            try:
                B = ast.literal_eval(x[50])
            except Exception:
                B = None
            g['p1'] = num(x[27]); g['p2'] = num(x[28]); g['poss'] = num(x[25])
            if B and len(B) >= 35:
                # fgm fga 3pm 3pa ftm fta oreb dreb reb ast stl blk to pf pts, team1 then team2
                g['b1'] = [float(v or 0) for v in B[4:19]]
                g['b2'] = [float(v or 0) for v in B[19:34]]
        games.append(g)
json.dump(games, open(OUT, 'w'))
print(len(games), sum(g['done'] for g in games), sum(1 for g in games if g['tv']))
import collections
print(collections.Counter((g['season'], g['tv'] is not None) for g in games if g['done']))
