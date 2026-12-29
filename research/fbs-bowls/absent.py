"""Regular players who did not appear in a game, per team and game, from play-by-play participation (PREREG.md).
Shared by the test and the live forecast. `use` has one row per player, team, game and kind (passer, rusher, receiver)."""
import numpy as np, pandas as pd

QB_GAMES, SKILL_GAMES, QB_PLAYS, SKILL_SHARE, QB_VALUE_PLAYS = 4, 6, 30, .08, 30


def regulars(past, league):
    """past: a team's `use` rows before the game, with column n = games ago (0 = the last one)."""
    p = past[(past['kind'] == 'passer') & (past['n'] < QB_GAMES)].groupby('player_id').agg(plays=('plays', 'sum'), epa=('epa', 'sum'), name=('name', 'first'))
    qb = None
    if len(p) and p['plays'].max() >= QB_PLAYS:
        i = p['plays'].idxmax(); r = p.loc[i]
        qb = {'id': i, 'name': r['name'], 'value': float((r['epa'] / r['plays'] - league) * QB_VALUE_PLAYS)}
    s = past[(past['kind'] != 'passer') & (past['n'] < SKILL_GAMES)].groupby('player_id').agg(plays=('plays', 'sum'), name=('name', 'first'))
    s['share'] = s['plays'] / max(s['plays'].sum(), 1)
    s = s[(s['share'] >= SKILL_SHARE) & ~s.index.isin(p.index[p['plays'] >= 5])]
    return qb, [{'id': i, 'name': r['name'], 'share': float(r['share'])} for i, r in s.sort_values('share', ascending=False).iterrows()]


def missing(qb, skill, played):
    """Three numbers for one team: quarterback out, share of runs and targets out, the quarterback's value."""
    out = qb is not None and qb['id'] not in played
    return {'qb': float(out), 'skill': float(sum(x['share'] for x in skill if x['id'] not in played)), 'qbval': qb['value'] if out else 0.0}
