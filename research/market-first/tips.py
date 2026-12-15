"""Tip times (UTC) for NBA games from hoopR/ESPN box scores, keyed by ET date and Kalshi team codes.
Usage: python3 tips.py BOX_2027.csv OUT.json"""
import sys, csv, json
from datetime import datetime
from zoneinfo import ZoneInfo
ESPN_TO_KALSHI = {'GS': 'GSW', 'NY': 'NYK', 'SA': 'SAS', 'NO': 'NOP', 'UTAH': 'UTA', 'WSH': 'WAS', 'PHO': 'PHX', 'BKN': 'BKN'}
games = {}
for r in csv.DictReader(open(sys.argv[1], newline='', encoding='utf-8')):
    if r.get('season_type') != '2': continue
    g = games.setdefault(r['game_id'], {'time': r['game_date_time'], 'home': None, 'away': None})
    code = ESPN_TO_KALSHI.get(r['team_abbreviation'], r['team_abbreviation'])
    g['home' if r['home_away'] == 'home' else 'away'] = code
out = {}
for g in games.values():
    t = datetime.fromisoformat(g['time'].replace('Z', '+00:00'))
    day = t.astimezone(ZoneInfo('America/New_York')).date().isoformat()
    out[f"{day}|{g['away']}|{g['home']}"] = t.isoformat()
json.dump(out, open(sys.argv[2], 'w'), indent=0); print(len(out), 'games', list(out.items())[:2])
