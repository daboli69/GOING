"""Python copy of the v1 margin Elo (scripts/fbs-ensemble-core.mjs eloModel), used as one input to v2.
Games: dicts with season, start, homeId, awayId, neutral, hs, as (None before kickoff), sorted by start.
Returns the pregame Elo margin (points) per game id and the final ratings."""
import math

ELO = {'k': 40, 'hfa': 55, 'perPoint': 25, 'carry': .85, 'fbs': 1500, 'fcs': 1100}


def team_class(games):
    n = {}
    for g in games:
        for t in (g['awayId'], g['homeId']):
            k = (g['season'], t); n[k] = n.get(k, 0) + 1
    return lambda s, t: 'fbs' if n.get((s, t), 0) >= 6 else 'fcs'


def replay(games, state=None):
    cls = team_class(games)
    r = dict(state['ratings']) if state else {}
    season = state['season'] if state else None
    out = {}

    def base(s, t): return ELO['fbs'] if cls(s, t) == 'fbs' else ELO['fcs']

    def get(t, s):
        if t not in r: r[t] = base(s, t)
        return r[t]

    def new_season(s):
        nonlocal season
        if season == s: return
        if season is not None:
            for t in list(r): r[t] = ELO['carry'] * r[t] + (1 - ELO['carry']) * base(s, t)
        season = s

    for g in games:
        s = g['season']; new_season(s)
        nf = 0 if g['neutral'] else ELO['hfa']
        h, a = get(g['homeId'], s), get(g['awayId'], s)
        out[g['id']] = (h - a + nf) / ELO['perPoint']
        if g.get('hs') is None or g.get('as') is None or (isinstance(g['hs'], float) and math.isnan(g['hs'])): continue
        d = h - a + nf
        exp = 1 / (1 + 10 ** (-d / 400)); m = g['hs'] - g['as']; won = 1 if m > 0 else 0 if m < 0 else .5
        mult = math.log(abs(m) + 1) * 2.2 / ((d if won == 1 else -d) * .001 + 2.2)
        delta = ELO['k'] * mult * (won - exp)
        r[g['homeId']] = h + delta; r[g['awayId']] = a - delta
    return out, {'season': season, 'ratings': r}
