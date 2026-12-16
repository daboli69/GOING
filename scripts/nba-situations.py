"""Per-player game history for situational splits on GOING UP (the Jackpot's "why this leg"): every regular-season
game he played in the last two seasons, with minutes, points, rebounds, assists and threes, flagged when it was the
second night of a back-to-back for him (he also played the day before).
Usage: python3 nba-situations.py BOX_PREV.csv BOX_CUR.csv OUT.json"""
import sys, csv, json, os
from datetime import date, datetime, timezone

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None

games = {}
for path in sys.argv[1:3]:
    if not os.path.exists(path): continue
    with open(path, newline='', encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r.get('season_type') != '2' or str(r.get('did_not_play', '')).lower() == 'true': continue
            mins = num(r.get('minutes'))
            if not mins: continue
            pid = r['athlete_id']
            if not pid: continue
            games.setdefault(pid, {})[r['game_date'][:10]] = [r['game_date'][:10], round(mins), int(num(r.get('points')) or 0),
                int(num(r.get('rebounds')) or 0), int(num(r.get('assists')) or 0), int(num(r.get('three_point_field_goals_made')) or 0),
                1 if str(r.get('home_away', '')).lower() == 'home' else 0]
out = {}
for pid, by in games.items():
    rows = [by[d] for d in sorted(by)]
    prev = None
    for row in rows:
        d = date.fromisoformat(row[0])
        row.append(1 if prev is not None and (d - prev).days == 1 else 0)   # second night of a back-to-back
        prev = d
    out[pid] = rows
doc = {'schema': 'going.nba.situations/1', 'built': datetime.now(timezone.utc).isoformat(timespec='seconds'),
       'columns': ['date', 'min', 'pts', 'reb', 'ast', 'tpm', 'home', 'b2b'], 'players': out}
os.makedirs(os.path.dirname(os.path.abspath(sys.argv[3])), exist_ok=True)
json.dump(doc, open(sys.argv[3], 'w'), separators=(',', ':'))
print(f'NBA situations: {len(out)} players, {sum(len(v) for v in out.values())} games, {sum(r[-1] for v in out.values() for r in v)} second nights')
