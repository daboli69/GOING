"""FBS v2 raw layer 1: every play since 2014 (public espn_cfb_pbp release files) aggregated to
  data/team_games.csv   one row per game and offense: plays, EPA, success, explosive, havoc allowed, turnovers,
                        drives, special teams EPA, each with and without garbage time
  data/game_meta.csv    one row per game: teams, final scores, week, season type, kickoff, ESPN's game-page line
  data/player_yards.csv one row per season, team and player: passing, rushing and receiving yards (returning production)
Files are downloaded one season at a time and deleted after aggregation.
  python3 research/fbs-v2/pbp.py [first_year last_year]
"""
import sys, os, urllib.request
import pandas as pd, pyarrow.parquet as pq

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, 'data'); os.makedirs(DATA, exist_ok=True)
CACHE = os.path.join(HERE, '..', '..', '.cache', 'cfb-pbp'); os.makedirs(CACHE, exist_ok=True)
URL = 'https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_cfb_pbp/play_by_play_{}.parquet'
COLS = ['season', 'game_id', 'week', 'season_type', 'wallclock', 'pos_team_id', 'def_pos_team_id', 'homeTeamId', 'awayTeamId',
        'homeTeamAbbrev', 'awayTeamAbbrev', 'homeTeamName', 'awayTeamName', 'homeFinalScore', 'awayFinalScore',
        'gameSpread', 'homeFavorite', 'overUnder', 'status_type_completed', 'rush', 'pass', 'kneel_down', 'qb_spike', 'scrimmage_play',
        'EPA', 'EPA_success', 'EPA_explosive', 'havoc', 'garbage_time', 'turnover_vec', 'EPA_sp', 'sp', 'drive.id',
        'passer_player_id', 'rusher_player_id', 'receiver_player_id', 'yds_rushed', 'yds_receiving', 'penalty_no_play',
        'start.yardsToEndzone', 'secs_since_prev_snap']


def b(s):
    return s.fillna(False).astype(str).str.lower().isin(['true', '1', '1.0'])


def season(year, players=False):
    """players=True adds a fourth table: one row per player, game and kind (passer, rusher, receiver)."""
    path = os.path.join(CACHE, f'pbp_{year}.parquet')
    if not os.path.exists(path):
        urllib.request.urlretrieve(URL.format(year), path)
    have = set(pq.ParquetFile(path).schema.names)
    names = [k + '_player_name' for k in ('passer', 'rusher', 'receiver')] if players else []
    t = pq.read_table(path, columns=[c for c in COLS + names if c in have]).to_pandas()
    for c in COLS:
        if c not in t: t[c] = None
    t['scrim'] = (b(t['rush']) | b(t['pass'])) & ~b(t['kneel_down']) & ~(t['qb_spike'].fillna(0).astype(float) > 0)
    t['succ'] = b(t['EPA_success']).astype(float)
    t['expl'] = b(t['EPA_explosive']).astype(float)
    t['hav'] = b(t['havoc']).astype(float)
    t['tov'] = b(t['turnover_vec']).astype(float)
    t['garb'] = t['garbage_time'].fillna(0).astype(float) > 0
    t['is_pass'] = b(t['pass']).astype(float)
    t['epa'] = pd.to_numeric(t['EPA'], errors='coerce')
    t['rz'] = (pd.to_numeric(t['start.yardsToEndzone'], errors='coerce') <= 20).astype(float)
    s = t[t['scrim'] & t['epa'].notna()].copy()
    keys = ['game_id', 'pos_team_id', 'def_pos_team_id']
    agg = lambda d, p: d.groupby(keys).agg(**{p + 'plays': ('epa', 'size'), p + 'epa': ('epa', 'sum'), p + 'succ': ('succ', 'sum'),
                                             p + 'expl': ('expl', 'sum'), p + 'hav': ('hav', 'sum'), p + 'tov': ('tov', 'sum'),
                                             p + 'pass': ('is_pass', 'sum'), p + 'rz': ('rz', 'sum')})
    a = agg(s, 'all_').join(agg(s[~s['garb']], 'ng_'), how='left')
    drives = t[t['scrim']].groupby(keys)['drive.id'].nunique().rename('drives')
    st = t[b(t['sp'])].copy(); st['ste'] = pd.to_numeric(st['EPA'], errors='coerce')
    a = a.join(drives).reset_index()
    stx = st.groupby(['game_id', 'pos_team_id'])['ste'].sum().rename('st_epa').reset_index()
    a = a.merge(stx, on=['game_id', 'pos_team_id'], how='left')
    a['season'] = year
    meta = t.sort_values('wallclock').groupby('game_id').agg(
        season=('season', 'first'), week=('week', 'first'), season_type=('season_type', 'first'), start=('wallclock', 'first'),
        home_id=('homeTeamId', 'first'), away_id=('awayTeamId', 'first'), home=('homeTeamAbbrev', 'first'), away=('awayTeamAbbrev', 'first'),
        home_name=('homeTeamName', 'first'), away_name=('awayTeamName', 'first'), hs=('homeFinalScore', 'first'), as_=('awayFinalScore', 'first'),
        page_spread=('gameSpread', 'first'), home_fav=('homeFavorite', 'first'), page_total=('overUnder', 'first'),
        completed=('status_type_completed', 'first')).reset_index()
    meta['season'] = year
    py = []
    for col, ycol, kind in [('passer_player_id', 'yds_receiving', 'pass'), ('rusher_player_id', 'yds_rushed', 'rush'), ('receiver_player_id', 'yds_receiving', 'rec')]:
        d = t[t[col].notna()][['pos_team_id', col, ycol]].copy()
        d[ycol] = pd.to_numeric(d[ycol], errors='coerce').fillna(0)
        g = d.groupby(['pos_team_id', col])[ycol].sum().reset_index().rename(columns={col: 'player_id', ycol: 'yards'})
        g['kind'] = kind; g['season'] = year; py.append(g)
    os.remove(path)
    if not players: return a, meta, pd.concat(py)
    use = []
    for kind in ('passer', 'rusher', 'receiver'):
        i, n = kind + '_player_id', kind + '_player_name'
        g = t[t[i].notna()].assign(n=t[n] if n in t else None).groupby(['game_id', 'pos_team_id', i]).agg(plays=('epa', 'size'), epa=('epa', 'sum'), name=('n', 'first')).reset_index()
        use.append(g.rename(columns={i: 'player_id'}).assign(kind=kind))
    return a, meta, pd.concat(py), pd.concat(use)


def main():
    lo, hi = (int(sys.argv[1]), int(sys.argv[2])) if len(sys.argv) > 2 else (2014, 2026)
    out = {k: [] for k in ('team_games', 'game_meta', 'player_yards')}
    for y in range(lo, hi + 1):
        a, m, p = season(y)
        out['team_games'].append(a); out['game_meta'].append(m); out['player_yards'].append(p)
        print(y, len(m), 'games', len(a), 'team-games', flush=True)
    for k, v in out.items():
        pd.concat(v).to_csv(os.path.join(DATA, k + '.csv'), index=False)


if __name__ == '__main__':
    main()
