"""S2 availability (PREREG.md): official injury report changes to Out or Doubtful for key players, and how teammates'
Kalshi prices move around the report's publication time. Usage: python3 -I s2_availability.py STORE TIPS.json PG.pkl OUT.json [--counts-only]"""
import sys, os, json, glob, re, unicodedata
from datetime import datetime
import numpy as np, pandas as pd
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'nba-opportunity'))
from store import load_event, taker_fee
from model import prep, priors, project
STORE, TIPS, PG, OUT = sys.argv[1:5]; COUNTS = '--counts-only' in sys.argv
NBA_TO_KALSHI = {'GS': 'GSW', 'NY': 'NYK', 'SA': 'SAS', 'NO': 'NOP', 'UTAH': 'UTA', 'WSH': 'WAS', 'PHO': 'PHX'}
BAD, OK = {'Out', 'Doubtful'}, {'Questionable', 'Probable', 'Available'}
SERIES = {'KXNBAPTS': 'Points', 'KXNBAREB': 'Rebounds', 'KXNBAAST': 'Assists'}

def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    s = re.sub(r'[^a-z ]', ' ', s); w = [x for x in s.split() if x not in ('jr', 'sr', 'ii', 'iii', 'iv', 'v')]
    return ' '.join(w)
def report_name(raw):   # "Murphy III, Trey" -> "trey murphy"
    last, _, first = (raw or '').partition(','); return norm(first + ' ' + last)

# reports in publication order
reports = []
for f in glob.glob(os.path.join(STORE, 'injury', 'meta', '*', '*.json')):
    m = json.load(open(f))
    if m.get('rows') is None or not m.get('last_modified'): continue
    reports.append((datetime.fromisoformat(m['last_modified']).timestamp(), m['rows']))
reports.sort(key=lambda x: x[0])
events, prev = [], {}            # prev: (game_date, matchup, team) -> {player: status}
for t0, rows in reports:
    cur = {}
    for r in rows:
        if r.get('not_yet_submitted') or not r.get('matchup'): continue
        cur.setdefault((r['game_date'], r['matchup'], r['team']), {})[report_name(r['player_name_raw'])] = r['status']
    for key, players in cur.items():
        if key not in prev: continue                       # the team's first submitted report for this game sets the baseline
        for p, st in players.items():
            before = prev[key].get(p)
            if st in BAD and (before is None or before in OK):
                events.append({'t0': t0, 'game_date': key[0], 'matchup': key[1], 'team_name': key[2], 'player': p,
                               'status': st, 'before': before or 'not listed', 'others_out': [q for q, s in players.items() if s in BAD and q != p]})
    prev.update(cur)
tips = json.load(open(TIPS))
def tip_of(e):
    a, h = (NBA_TO_KALSHI.get(x, x) for x in e['matchup'].split('@'))
    d = datetime.strptime(e['game_date'], '%m/%d/%Y').date().isoformat()
    t = tips.get(f'{d}|{a}|{h}')
    return (datetime.fromisoformat(t).timestamp(), d, a, h) if t else None

# C1-D projected minutes, point in time (projections use only earlier games)
d = prep(pd.read_pickle(PG)).reset_index(drop=True)
h = json.load(open(os.path.join(HERE, '..', 'nba-opportunity', 'frozen.json')))
P = project(d, priors(d[d.season <= 2024]), h)
d['m_proj'] = P['m_proj'].values; d['key'] = d.name.map(norm); d['day'] = pd.to_datetime(d.date).dt.date.astype(str)
d['teamk'] = d.team.map(lambda x: NBA_TO_KALSHI.get(x, x))
box = {k: g for k, g in d[d.season == 2027].groupby(['day', 'teamk'])}
hist = {k: g.sort_values('day') for k, g in d[d.season == 2027].groupby('key')}

def kalshi_files(day, a, h):
    return {s: p for s in SERIES for p in glob.glob(os.path.join(STORE, 'kalshi', day, f'{s}-*{a}{h}.json.gz'))}

out_rows, skipped, changes = [], {}, {}
def skip(why): skipped[why] = skipped.get(why, 0) + 1
for e in events:
    tp = tip_of(e)
    if not tp: skip('no tip'); continue
    tip, day, a, hm = tp
    if tip - e['t0'] < 20 * 60: skip('within 20 minutes of tip'); continue
    # team code: the side whose box rows contain the player
    # The ruled-out player: his row in this game if ESPN listed him, else his most recent earlier game (ESPN's box
    # scores omit players who did not dress). Team and projected minutes come from that row (amendment 2).
    side, me = None, None
    for code in (a, hm):
        g = box.get((day, code))
        if g is not None and (g.key == e['player']).any(): side, me = code, g[g.key == e['player']].iloc[0]
    if side is None:
        prior = hist.get(e['player'])
        prior = prior[prior.day < day] if prior is not None else None
        if prior is None or not len(prior): skip('player has no earlier game'); continue
        me = prior.iloc[-1]
        if me.teamk not in (a, hm): skip('player last played for another team'); continue
        side = me.teamk
    g = box.get((day, side))
    if g is None: skip('no box score for the game'); continue
    changes.setdefault((day, side), []).append(e['t0'])
    if not (me.m_proj >= 20): skip('projected minutes under 20'); continue
    mates = g[(g.key != e['player']) & (g.m_proj >= 15) & (~g.key.isin(e['others_out']))]
    files = kalshi_files(day, a, hm)
    if not files: skip('no Kalshi ladders'); continue
    ev_id = f"{day}|{side}|{e['player']}|{int(e['t0'])}"
    for series, path in files.items():
        E = load_event(path)
        for _, mate in mates.iterrows():
            ms = [m for m in E['markets'] if norm(m.player) == mate.key]
            q = [(abs((b + x) / 2 - .5), m) for m in ms for b, x in [m.usable(e['t0'] - 60) or (None, None)] if b is not None and .25 <= (b + x) / 2 <= .75]
            if not q: continue
            m = min(q, key=lambda z: z[0])[1]
            mid = lambda t: (lambda qq: None if qq is None else (qq[0] + qq[1]) / 2)(m.quote(t))
            base = mid(e['t0'] - 300); close = mid(tip - 120); entry = m.quote(e['t0'] + 120)
            if None in (base, close) or entry is None: continue
            moves = {f'+{k}': (None if mid(e['t0'] + 60 * k) is None else mid(e['t0'] + 60 * k) - base) for k in (0, 2, 5, 15, 30)}
            ask = entry[1]
            out_rows.append({'event': ev_id, 'date': day, 'player_out': e['player'], 'status': e['status'], 'before': e['before'],
                             'teammate': mate.key, 'stat': SERIES[series], 'strike': m.strike, 'base': base, 'close': close,
                             'moves': moves, 'final_move': close - base, 'ask_t2': ask, 'clv': close - ask - taker_fee(ask),
                             'minutes_before_tip': round((tip - e['t0']) / 60, 1)})
res = {'reports': len(reports), 'status_changes': len(events), 'skipped': skipped,
       'events_with_contracts': len({r['event'] for r in out_rows}), 'contracts': len(out_rows)}
if COUNTS:
    print(json.dumps(res)); sys.exit(0)
# event-level aggregation: mean over an event's contracts, events are the bootstrap unit
ev = pd.DataFrame(out_rows); E2 = ev.groupby('event').agg(clv=('clv', 'mean'), final=('final_move', 'mean'), date=('date', 'first'))
m0 = ev.assign(m2=[r['+2'] for r in ev.moves]).groupby('event').m2.mean()
E2['moved_by_t2'] = m0
rng = np.random.default_rng(20261215)
bs = [E2.clv.values[rng.integers(0, len(E2), len(E2))].mean() for _ in range(2000)]
share = (E2.moved_by_t2 / E2.final)[E2.final.abs() >= .01]
res.update({'events': len(E2), 'mean_clv': round(float(E2.clv.mean()), 4), 'clv_interval': [round(float(x), 4) for x in np.percentile(bs, [2.5, 97.5])],
            'mean_final_move': round(float(E2.final.mean()), 4), 'median_share_moved_by_t2': round(float(share.median()), 3) if len(share) else None,
            'by_stat': {s: {'contracts': int(len(g)), 'mean_clv': round(float(g.clv.mean()), 4), 'mean_final_move': round(float(g.final_move.mean()), 4)} for s, g in ev.groupby('stat')}})
# placebo: the same contracts at random pregame times with no report change for the team in the prior 60 minutes
pl = []
contracts = ev[['date', 'event', 'stat', 'teammate', 'strike']].values.tolist()
cache = {}
for _ in range(200):
    vals = []
    for date_, event_, stat_, mate_, strike_ in contracts:
        day, side, player, t0 = event_.split('|'); key = (date_, stat_, mate_, strike_)
        if key not in cache:
            cache[key] = None
            for s, name in SERIES.items():
                if name != stat_: continue
                for p in glob.glob(os.path.join(STORE, 'kalshi', date_, f'{s}-*.json.gz')):
                    E = load_event(p)
                    for mk in E['markets']:
                        if norm(mk.player) == mate_ and mk.strike == strike_: cache[key] = (mk, E['tip'])
        if not cache[key]: continue
        mk, tip = cache[key]
        for _try in range(20):          # no report change for this team in the prior 60 minutes
            t = rng.uniform(tip - 6 * 3600, tip - 20 * 60)
            if not any(0 <= t - c <= 3600 for c in changes.get((day, side), [])): break
        else: continue
        q, c = mk.quote(t + 120), mk.quote(tip - 120)
        if q is None or c is None: continue
        vals.append((c[0] + c[1]) / 2 - q[1] - taker_fee(q[1]))
    if vals: pl.append(np.mean(vals))
res['placebo_95th'] = round(float(np.percentile(pl, 95)), 4) if pl else None
res['pass'] = bool(res['events'] >= 30 and res['clv_interval'][0] > 0 and pl and res['mean_clv'] > res['placebo_95th'])
json.dump({'summary': res, 'rows': out_rows}, open(OUT, 'w'), default=str)
print(json.dumps(res, indent=1))
