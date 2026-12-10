import os
# Attach ESPN closing lines to Torvik games: learn a team-name map from date + final score matches, then join.
import json, collections, datetime as dt
D = os.environ.get('CBB_DATA', '.cache/cbb-research/')
F = json.load(open(D + 'features.json'))
SB = json.load(open(D + 'espn/scoreboards.json'))
O = json.load(open(D + 'espn/odds.json'))
ev = [e for day in SB.values() for e in day if e['status'] == 'STATUS_FINAL']

def near(day):
    d0 = dt.date.fromisoformat(day)
    return [(d0 + dt.timedelta(k)).isoformat() for k in (0, -1, 1)]

by_key = collections.defaultdict(list)
for f in F:
    if f['done'] and f.get('p1') is not None:
        by_key[(f['date'], int(f['p1']), int(f['p2']))].append(f)
votes = collections.defaultdict(collections.Counter)
for e in ev:
    for day in near(e['date']):
        for f in by_key.get((day, e['a']['s'], e['h']['s']), []) + by_key.get((day, e['h']['s'], e['a']['s']), []):
            if (f['p1'], f['p2']) == (e['a']['s'], e['h']['s']):
                votes[e['a']['id']][f['t1']] += 1; votes[e['h']['id']][f['t2']] += 1
            else:
                votes[e['a']['id']][f['t2']] += 1; votes[e['h']['id']][f['t1']] += 1
name = {}
for k, c in votes.items():
    (top, n), = c.most_common(1)
    if n >= 3:
        name[k] = top
json.dump(name, open(D + 'espn_names.json', 'w'))
idx = {(f['date'], f['t1'], f['t2']): f for f in F}
hit = 0; lines = 0
def american(x):
    try:
        return float(str(x).replace('+', ''))
    except Exception:
        return None
for e in ev:
    a, h = name.get(e['a']['id']), name.get(e['h']['id'])
    if not a or not h:
        continue
    f = None
    for day in near(e['date']):
        f = idx.get((day, a, h)) or idx.get((day, h, a))
        if f:
            break
    if not f:
        continue
    hit += 1
    f['espn'] = e['id']; f['start'] = e['start']
    flip = f['t2'] != h  # torvik team2 should be ESPN home; on neutral sites may differ
    L = [o for o in O.get(e['id'], []) if o.get('spread') is not None or o.get('total') is not None]
    if not L:
        continue
    o = L[0]
    c = o.get('close') or {}
    sp = american(c.get('spread')) if c.get('spread') is not None else o.get('spread')
    tot = american(c.get('total')) if c.get('total') is not None else o.get('total')
    hml = american(c.get('hml')) if c.get('hml') is not None else o.get('hml')
    aml = american(c.get('aml')) if c.get('aml') is not None else o.get('aml')
    op = o.get('open') or {}
    m = dict(prov=o['p'], spread_home=sp, total=tot, hml=hml, aml=aml, open_spread=american(op.get('spread')), open_total=american(op.get('total')),
             hso=american(c.get('hso')) or o.get('hso'), aso=american(c.get('aso')) or o.get('aso'), oo=american(c.get('oo')) or o.get('oo'), uo=american(c.get('uo')) or o.get('uo'))
    # express in torvik orientation: line for team2 (negative = team2 favored), ml for team1/team2
    if flip:
        m['spread2'] = -sp if sp is not None else None; m['ml1'], m['ml2'] = hml, aml; m['so1'], m['so2'] = m['hso'], m['aso']
    else:
        m['spread2'] = sp; m['ml1'], m['ml2'] = aml, hml; m['so1'], m['so2'] = m['aso'], m['hso']
    f['mkt'] = m; lines += 1
json.dump(F, open(D + 'features.json', 'w'))
print('espn final', len(ev), 'teams mapped', len(name), 'joined', hit, 'with lines', lines)
print(collections.Counter(f['season'] for f in F if f.get('mkt')))
print(collections.Counter(f['mkt']['prov'] for f in F if f.get('mkt')).most_common(5))
