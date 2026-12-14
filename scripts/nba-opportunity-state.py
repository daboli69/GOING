"""GOING UP opportunity projections (C1-D). Reads hoopR player box scores for the previous and current season and
writes each player's pregame state: projected minutes, per-minute rates, shrunk make rates and stat means.
Usage: python3 -I scripts/nba-opportunity-state.py PREV.csv CURRENT.csv OUT.json
Method and validation: research/nba-opportunity/RESULTS.md. Parameters: scripts/data/nba-opportunity-params.json."""
import csv, json, math, os, sys
from datetime import datetime, timezone
P = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'nba-opportunity-params.json')))
S = P['settings']; EV = P['events']; RATE = P['positionRates']; LM = P['leagueMakes']
def f(x):
    try: return float(x)
    except (TypeError, ValueError): return 0.0
def rows(path):
    with open(path, newline='') as fh:
        for r in csv.DictReader(fh):
            if r.get('season_type') != '2' or not r.get('athlete_id'): continue
            yield r
def event(r):
    fga, tpa, fgm, tpm = f(r['field_goals_attempted']), f(r['three_point_field_goals_attempted']), f(r['field_goals_made']), f(r['three_point_field_goals_made'])
    v = {'p2a': fga-tpa, 'p3a': tpa, 'fta': f(r['free_throws_attempted']), 'oreb': f(r['offensive_rebounds']),
         'dreb': f(r['defensive_rebounds']), 'ast': f(r['assists']), 'p2m': fgm-tpm, 'p3m': tpm, 'ftm': f(r['free_throws_made'])}
    return [v[k] for k in EV]
def group(pos):
    return {'G': 'G', 'F': 'F', 'C': 'C'}.get((pos or 'G')[:1], 'F')
def build(prev_path, cur_path):
    games = {}
    for season, path in (('prev', prev_path), ('cur', cur_path)):
        for r in rows(path):
            played = str(r.get('did_not_play', '')).lower() != 'true' and f(r['minutes']) > 0
            games.setdefault(r['athlete_id'], []).append((r['game_date'], r['game_id'], season, played, r))
    out = {}
    for pid, gs in games.items():
        gs.sort(key=lambda x: (x[0], x[1]))
        Sx = [0.0]*len(EV); Smin = Mw = Mx = 0.0; last = None; recent = []; n = 0; info = None
        for date, gid, season, played, r in gs:
            if season != last:
                if last is not None:
                    Sx = [x*S['carry'] for x in Sx]; Smin *= S['carry']; Mw *= S['carry']; Mx *= S['carry']
                last = season; n = 0; recent = []
            if season == 'cur': info = r
            if not played: continue
            if Mw > 0:      # opportunity-implied points for this game at the make rates known before it
                p2 = (Sx[6] + S['a2']*LM['p2'])/(Sx[0] + S['a2']); p3 = (Sx[7] + S['a3']*LM['p3'])/(Sx[1] + S['a3'])
                pf = (Sx[8] + S['aft']*LM['ft'])/(Sx[2] + S['aft']); e = event(r)
                if season == 'cur':
                    recent.append({'date': date, 'game': gid, 'minutes': f(r['minutes']), 'minutesProjected': Mx/Mw,
                                   'points': f(r['points']), 'pointsFromOpportunities': 2*e[0]*p2 + 3*e[1]*p3 + e[2]*pf})
            e = event(r)
            Sx = [a*S['decay'] + b for a, b in zip(Sx, e)]; Smin = Smin*S['decay'] + f(r['minutes'])
            Mw = Mw*S['decay_min'] + 1; Mx = Mx*S['decay_min'] + f(r['minutes'])
            if season == 'cur': n += 1
        if not info or n == 0 or Mw == 0: continue
        g = group(info.get('athlete_position_abbreviation')); prior = RATE[g]; k = S['k']
        rate = {ev: (Sx[i] + k*prior[ev])/(Smin + k) for i, ev in enumerate(EV)}
        make = {'p2': (Sx[6] + S['a2']*LM['p2'])/(Sx[0] + S['a2']), 'p3': (Sx[7] + S['a3']*LM['p3'])/(Sx[1] + S['a3']),
                'ft': (Sx[8] + S['aft']*LM['ft'])/(Sx[2] + S['aft'])}
        out[pid] = {'name': info['athlete_display_name'], 'team': info['team_abbreviation'], 'group': g,
                    'gamesThisSeason': n, 'lastGame': gs[-1][0], 'minutes': round(Mx/Mw, 4),
                    'perMinute': {k2: round(v, 6) for k2, v in rate.items() if k2 in ('p2a', 'p3a', 'fta', 'oreb', 'dreb', 'ast')},
                    'makes': {k2: round(v, 6) for k2, v in make.items()},
                    'recent': [{k2: (round(v, 3) if isinstance(v, float) else v) for k2, v in x.items()} for x in recent[-10:]]}
    return out
if __name__ == '__main__':
    players = build(sys.argv[1], sys.argv[2])
    doc = {'schema': 'going.nba.opportunity-state/1', 'model': P['version'], 'built': datetime.now(timezone.utc).isoformat(timespec='seconds'),
           'params': {'nbSizeByMean': P['nbSizeByMean']}, 'players': players}
    os.makedirs(os.path.dirname(os.path.abspath(sys.argv[3])), exist_ok=True)
    json.dump(doc, open(sys.argv[3], 'w'), separators=(',', ':'))
    print(f'NBA opportunity state: {len(players)} players, model {P["version"]}')
