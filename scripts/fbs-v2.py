"""GOING FBS v2 forecasts in production: the model tested in research/fbs-v2 (same code, frozen coefficients from
scripts/data/fbs-v2-state.json) on this season's plays. Play files come from the public espn_cfb_pbp release and are
re-downloaded only when the release file changes (about daily). Writes site/data/college/fbs-v2.json.
  python3 scripts/fbs-v2.py [--now ISO]
"""
import os, sys, json, math, urllib.request
import numpy as np, pandas as pd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RESEARCH = os.path.join(ROOT, 'research', 'fbs-v2'); sys.path[:0] = [RESEARCH, os.path.join(ROOT, 'research', 'fbs-bowls')]
import model, pbp, elo
from tune import design
from absent import regulars

COLLEGE = os.path.join(ROOT, 'site', 'data', 'college'); CACHE = os.path.join(ROOT, '.cache', 'fbs-v2')
STATE = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fbs-v2-state.json')))
os.makedirs(CACHE, exist_ok=True)


def remote_stamp(year):
    req = urllib.request.Request(pbp.URL.format(year), method='HEAD')
    try:
        with urllib.request.urlopen(req, timeout=30) as r: return r.headers.get('Last-Modified') or ''
    except Exception: return ''


def season_tables(year):
    """Team-game rows and player yards for one season, cached until the release file changes."""
    tg, py, pg, stamp_file = (os.path.join(CACHE, f'{k}_{year}') for k in ('tg.csv', 'py.csv', 'pg.csv', 'stamp.txt'))
    stamp = remote_stamp(year)
    old = open(stamp_file).read() if os.path.exists(stamp_file) else None
    if not (os.path.exists(tg) and os.path.exists(pg) and (old == stamp or not stamp)):
        a, _, p, u = pbp.season(year, players=True)
        a.to_csv(tg, index=False); p.to_csv(py, index=False); u.to_csv(pg, index=False); open(stamp_file, 'w').write(stamp)
    a = pd.read_csv(tg, dtype={'game_id': str, 'pos_team_id': str, 'def_pos_team_id': str})
    p = pd.read_csv(py, dtype={'pos_team_id': str, 'player_id': str})
    for c in ('pos_team_id', 'def_pos_team_id'): a[c] = a[c].str.replace(r'\.0$', '', regex=True)
    for c in ('pos_team_id', 'player_id'): p[c] = p[c].str.replace(r'\.0$', '', regex=True)
    return a, p


def team_rows(a, games):
    """Same transformation as research/fbs-v2/dataset.py."""
    g = games.set_index('id')[['homeId', 'awayId', 'hs', 'as', 't', 'home_field', 'season']]
    tg = a[a['game_id'].isin(g.index)].drop(columns=['season'], errors='ignore').join(g, on='game_id')
    tg = tg[(tg['pos_team_id'] == tg['homeId']) | (tg['pos_team_id'] == tg['awayId'])].copy()
    tg['is_home'] = (tg['pos_team_id'] == tg['homeId']).astype(int) * tg['home_field']
    tg['is_away'] = (tg['pos_team_id'] == tg['awayId']).astype(int) * tg['home_field']
    tg['points'] = np.where(tg['pos_team_id'] == tg['homeId'], tg['hs'], tg['as'])
    n = tg['ng_plays'].clip(lower=1)
    tg['epa'] = tg['ng_epa'] / n; tg['succ'] = tg['ng_succ'] / n; tg['expl'] = tg['ng_expl'] / n
    tg['pace'] = tg['all_plays']; tg['w_rate'] = tg['ng_plays'].clip(upper=80) / 60
    return tg.dropna(subset=['epa', 'points'])


def returning(py_last, py_now):
    tot = lambda p: p.groupby(['pos_team_id', 'player_id'])['yards'].sum().reset_index()
    last, now = tot(py_last), tot(py_now)
    back = set(zip(now['pos_team_id'], now['player_id']))
    last['yp'] = last['yards'].clip(lower=0); last['back'] = [(t, p) in back for t, p in zip(last['pos_team_id'], last['player_id'])]
    return {t: d.loc[d['back'], 'yp'].sum() / max(d['yp'].sum(), 1) for t, d in last.groupby('pos_team_id')}


def bowl_players(year, gs, now):
    """For every team with a bowl still to play: its regular quarterback, its regular runners and receivers and everyone who
    has had the ball this season (research/fbs-bowls). Also who had the ball in each finished bowl, to check the calls."""
    u = pd.read_csv(os.path.join(CACHE, f'pg.csv_{year}'), dtype={'game_id': str, 'pos_team_id': str, 'player_id': str})
    for c in ('game_id', 'pos_team_id', 'player_id'): u[c] = u[c].str.replace(r'\.0$', '', regex=True)
    u = u.merge(gs[['id', 't', 'post', 'done']], left_on='game_id', right_on='id'); u = u[u['done']]
    qb_plays = u[u['kind'] == 'passer']; league = qb_plays['epa'].sum() / max(qb_plays['plays'].sum(), 1)
    soon = gs[~gs['done'] & (gs['post'] == 1)]
    teams = {}
    for t in sorted(set(soon['homeId']) | set(soon['awayId'])):
        past = u[u['pos_team_id'] == t].sort_values('t').copy(); order = list(dict.fromkeys(past['game_id']))
        if len(order) < 3: continue
        past['n'] = past['game_id'].map({g: len(order) - 1 - i for i, g in enumerate(order)})
        qb, skill = regulars(past, league); names = past.dropna(subset=['name']).drop_duplicates('player_id', keep='last')
        teams[t] = {'qb': qb and {**qb, 'value': round(qb['value'], 2)}, 'skill': [{**x, 'share': round(x['share'], 3)} for x in skill],
                    'roster': [[i, n] for i, n in zip(names['player_id'], names['name'])]}
    played = {g: sorted(set(d['player_id'])) for g, d in u[u['post'] == 1].groupby('game_id')}
    return teams, played


def unpack(R): return {m: (v[0], v[1], v[2], v[3]) for m, v in R.items()}


def main():
    now = pd.Timestamp(sys.argv[sys.argv.index('--now') + 1]) if '--now' in sys.argv else pd.Timestamp.now(tz='UTC')
    hist = json.load(open(os.path.join(COLLEGE, 'fbs-history.json')))
    games = pd.DataFrame(hist)
    games['t'] = pd.to_datetime(games['start'], utc=True)
    games['home_field'] = 1 - games['neutral'].fillna(0).astype(int)
    games['post'] = (games['type'] == 'POST').astype(int)
    games['done'] = games['as'].notna() & (games['t'] < now)
    upcoming = games[~games['done'] & (games['t'] > now - pd.Timedelta(hours=4))].sort_values('t')
    season = int(upcoming['season'].min()) if len(upcoming) else int(games['season'].max())
    s = STATE['settings']; lam = {m: 3.0 * s['lam'] for m in model.METRICS}
    finals = {k: unpack(v) for k, v in STATE['finals'].items()}
    a_now, py_now = season_tables(season)
    if str(season - 1) not in finals:
        # New season: last season's final ratings from its plays, with its own prior from the season before.
        a_last, py_last = season_tables(season - 1)
        _, py_prev = season_tables(season - 2)
        rs = team_rows(a_last, games[games['season'] == season - 1])
        teams = sorted(set(rs['pos_team_id']) | set(rs['def_pos_team_id']))
        rp = {(season - 1, t): v for t, v in returning(py_prev, py_last).items()}
        prior = model.make_prior(finals.get(str(season - 2)), teams, season - 1, rp, s['carry'], rs)
        finals[str(season - 1)] = model.fit(rs, teams, prior, lam, rs['t'].max() + pd.Timedelta(days=1), s['halflife'] * 3)
    rp_now = STATE['rp'].get(str(season))
    if rp_now is None:
        _, py_last = season_tables(season - 1); rp_now = returning(py_last, py_now)
    rp = {(season, t): v for t, v in rp_now.items()}
    gs = games[games['season'] == season]
    rs = team_rows(a_now, gs[gs['done']])
    teams = sorted(set(rs['pos_team_id']) | set(rs['def_pos_team_id']) | set(gs['homeId']) | set(gs['awayId']))
    prior = model.make_prior(finals[str(season - 1)], teams, season, rp, s['carry'], rs)
    past = rs[rs['t'] < now - pd.Timedelta(hours=6)]
    R = model.fit(past, teams, prior, lam, now, s['halflife']) if len(past) else model.prior_ratings(prior, teams)
    played = past['pos_team_id'].value_counts()
    ordered = sorted([{**g, 'hs': g['hs'] if g['as'] is not None else None} for g in hist if g.get('start')], key=lambda g: g['start'])
    elo_margin, elo_now = elo.replay(ordered, STATE['elo'])
    rows = []
    for _, g in upcoming.iterrows():
        r = {'id': g['id'], 'post': g['post'], 'n_h': played.get(g['homeId'], 0), 'n_a': played.get(g['awayId'], 0), 'elo': elo_margin.get(g['id'], 0.0)}
        r.update(model.features(R, g['homeId'], g['awayId'], g['home_field']))
        rows.append(r)
    out = {'updated': pd.Timestamp.now(tz='UTC').isoformat(), 'season': season, 'through': str(rs['t'].max())[:10] if len(rs) else None, 'games': {}}
    if rows:
        d = pd.DataFrame(rows)
        d['margin'] = design(d, STATE['margin_features']) @ np.array(STATE['bm'])
        d['total'] = design(d, STATE['total_features'], False) @ np.array(STATE['bt'])
        for _, r in d.iterrows():
            out['games'][r['id']] = {'margin': round(float(r['margin']), 1), 'total': round(float(r['total']), 1),
                                     'wpH': round(0.5 * (1 + math.erf(r['margin'] / STATE['sd'] / math.sqrt(2))), 3)}
    names = {**dict(zip(games['homeId'], games['homeName'])), **dict(zip(games['awayId'], games['awayName']))}
    abbr = {**dict(zip(games['homeId'], games['home'])), **dict(zip(games['awayId'], games['away']))}
    mu, h, o, dd = R['points']; _, _, eo, ed = R['epa']; _, _, po, pdd = R['pace']
    fbs_teams = set(gs['homeId']) | set(gs['awayId'])
    ranked = sorted([t for t in fbs_teams if t in o and played.get(t, 0) >= 6], key=lambda t: -(o[t] - dd[t]))
    # Centred on the average FBS team (the fits include FCS opponents, which sit far below).
    fbs = [t for t in fbs_teams if t in o and played.get(t, 0) >= 6]
    avg = lambda d: float(np.mean([d[t] for t in fbs])) if fbs else 0.0
    ao, ad, aeo, aed, ap = avg(o), avg(dd), avg(eo), avg(ed), float(np.mean([po[t] + pdd.get(t, 0) for t in fbs])) if fbs else 0.0
    out['ratings'] = [{'id': t, 'abbr': abbr.get(t), 'name': names.get(t), 'net': round((o[t] - ao) - (dd[t] - ad), 1), 'off': round(o[t] - ao, 1),
                       'def': round(-(dd[t] - ad), 1), 'epaOff': round(eo[t] - aeo, 3), 'epaDef': round(-(ed[t] - aed), 3),
                       'pace': round(po[t] + pdd.get(t, 0) - ap, 1)} for t in ranked[:25]]
    bowls = gs[~gs['done'] & (gs['post'] == 1)]
    if len(bowls):
        out['players'], out['played'] = bowl_players(season, gs, now)
        # Neutral-field margins between the best teams still playing, for the playoff bracket.
        last = [t for t in ranked[:40] if t in set(bowls['homeId']) | set(bowls['awayId'])]; er = elo_now['ratings']
        pairs = [{'id': f'{a}|{h}', 'post': 1, 'n_h': played.get(h, 0), 'n_a': played.get(a, 0), 'elo': (er[h] - er[a]) / elo.ELO['perPoint'],
                  **model.features(R, h, a, 0)} for i, a in enumerate(last) for h in last[i + 1:]]
        out['pairs'] = {}
        if pairs:
            d = pd.DataFrame(pairs); d['margin'] = design(d, STATE['margin_features']) @ np.array(STATE['bm'])
            out['pairs'] = {r['id']: round(float(r['margin']), 1) for _, r in d.iterrows()}
    else: out['regular'] = True
    json.dump(out, open(os.path.join(COLLEGE, 'fbs-v2.json'), 'w'))
    print(f"FBS v2: season {season}, {len(out['games'])} forecasts, plays through {out['through']}")
    return out


if __name__ == '__main__':
    main()
