"""GOING LONG opportunity state (model C1-NFL) from nflverse weekly stats and snap counts, standard library only.
Usage: python3 -I scripts/nfl-opportunity-state.py WEEK_PREV.csv WEEK_CUR.csv SNAPS_PREV.csv SNAPS_CUR.csv PLAYERS.csv OUT.json
Method and validation: research/nfl-opportunity (PREREG.md, test_a_results.json, test_b_results.json).
Parameters: scripts/data/nfl-opportunity-params.json. Each player's decayed sums cover games already played, so the
browser projection for the next game uses only earlier games."""
import csv, json, os, sys
from datetime import datetime, timezone
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'nfl-opportunity-params.json')))
RAW = ['targets', 'receptions', 'receiving_yards', 'carries', 'rushing_yards', 'attempts', 'passing_yards']
GROUP = {'QB': 'QB', 'RB': 'RB', 'FB': 'RB', 'WR': 'WR', 'TE': 'TE'}
f = lambda v: float(v) if v not in (None, '', 'NA') else 0.0

def build(week_prev, week_cur, snaps_prev, snaps_cur, players_csv):
    pfr = {}
    with open(players_csv, newline='', encoding='utf-8') as fh:
        for r in csv.DictReader(fh):
            if r.get('pfr_id') and r.get('gsis_id'): pfr.setdefault(r['pfr_id'], r['gsis_id'])
    games = {}                               # (player, game_id) -> row
    for path in (week_prev, week_cur):
        with open(path, newline='', encoding='utf-8') as fh:
            for r in csv.DictReader(fh):
                g = GROUP.get(r.get('position'))
                if not g: continue
                games[(r['player_id'], r['game_id'])] = {'player': r['player_id'], 'name': r.get('player_display_name') or r.get('player_name'),
                    'team': r['team'], 'group': g, 'season': int(r['season']), 'week': int(r['week']), 'stats': [f(r.get(k)) for k in RAW]}
    for path in (snaps_prev, snaps_cur):
        with open(path, newline='', encoding='utf-8') as fh:
            for r in csv.DictReader(fh):
                g = GROUP.get(r.get('position')); gid = pfr.get(r.get('pfr_player_id'))
                if not g or not gid or f(r.get('offense_snaps')) <= 0 or (gid, r['game_id']) in games: continue
                games[(gid, r['game_id'])] = {'player': gid, 'name': r['player'], 'team': r['team'], 'group': g,
                    'season': int(r['season']), 'week': int(r['week']), 'stats': [0.0] * len(RAW)}
    by = {}
    for row in games.values(): by.setdefault(row['player'], []).append(row)
    cur_season = max(r['season'] for r in games.values())
    S = P['settings']; out = {}
    for pid, rows in by.items():
        rows.sort(key=lambda r: (r['season'], r['week']))
        s = [0.0] * len(RAW); g = 0.0; season = None; n = 0
        for r in rows:
            if season is not None and r['season'] != season:
                s = [x * S['carry'] for x in s]; g *= S['carry']; n = 0
            season = r['season']
            s = [x * S['decay'] + v for x, v in zip(s, r['stats'])]; g = g * S['decay'] + 1
            if season == cur_season: n += 1
        last = rows[-1]
        if last['season'] != cur_season or n == 0: continue
        out[pid] = {'name': last['name'], 'team': last['team'], 'group': last['group'], 'gamesThisSeason': n,
                    'lastWeek': last['week'], 'games': round(g, 5), 'sums': dict(zip(RAW, [round(x, 4) for x in s]))}
    return out, cur_season

if __name__ == '__main__':
    players, season = build(*sys.argv[1:6])
    doc = {'schema': 'going.nfl.opportunity-state/1', 'model': P['version'], 'season': season,
           'built': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'params': {k: P[k] for k in ('settings', 'priors', 'dispersion', 'markets', 'recalibration', 'validated')},
           'players': players}
    os.makedirs(os.path.dirname(os.path.abspath(sys.argv[6])), exist_ok=True)
    json.dump(doc, open(sys.argv[6], 'w'), separators=(',', ':'))
    print(f'NFL opportunity state: {len(players)} players, season {season}, model {P["version"]}')
