"""Public source scorecards for GOING's Source Tracker page: summary statistics only, sources named "Source A", "Source B"...
(anon.py). Never includes a pick: no player, team, line, side or price, only counts and averages by market.
Usage: python3 scorecards.py STORE S4_JSON OUT_JSON"""
import sys, os, json, glob
from datetime import datetime, timezone
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'market-first')]
from parse_post import parse
from anon import alias, load
from s4_sources import SERIES, GAMES, DELAYS

NAMES = {'Touchdowns': 'anytime TD', 'Goals': 'goals (anytime)', 'Home runs': 'home runs', 'Receiving yards': 'receiving yards',
         'Rushing yards': 'rushing yards', 'Passing yards': 'passing yards', 'Total bases': 'total bases', 'RBIs': 'RBIs'}

def market(sport, stat):
    """('NFL', 'Touchdowns') -> ('NFL anytime TD', True): display name and whether a Kalshi market exists to grade it."""
    sport = {'TENNIS_WTA': 'WTA tennis', 'TENNIS_ATP': 'ATP tennis'}.get((sport or '').upper(), (sport or '').upper() or 'Other')
    if stat in ('ml', 'moneyline'): return f'{sport} moneyline', sport in GAMES
    if stat == 'regulation_ml': return f'{sport} regulation moneyline', False
    if stat == 'spread': return f'{sport} spread', sport in GAMES
    s = str(stat or 'other')
    nice = NAMES.get(s) or s.removeprefix('player_').removeprefix('batter_').removeprefix('pitcher_').replace('_', ' ').lower()
    if sport == 'CFB' and 'anytime td' in s.lower(): nice = 'anytime TD'
    return f'{sport} {nice}', (sport, s) in SERIES

def captured_picks(store):
    """Every parsed pick in the store, by source and market (graded or not)."""
    out = []
    for f in sorted(glob.glob(os.path.join(store, 'posts', 'raw', '*.json'))):
        post = json.load(open(f)); typed = post.get('typed') or {}
        src = typed.get('source') or post['handle']
        ps, _ = parse(post.get('text', ''), typed)
        if not ps: out.append((src, post['id'], 'Unreadable post', False)); continue
        for p in ps:
            name, kalshi = market(p.get('sport') or typed.get('sport'), p.get('stat'))
            out.append((src, post['id'], name, kalshi))
    return out

def cell(graded, captured, kalshi):
    st = [g for g in graded if g.get('settled') is not None]
    f5 = [g['follow_5'] for g in graded if 'follow_5' in g]
    mids = [g['mid_at_post'] for g in st if g.get('mid_at_post') is not None]
    r = lambda x, d=4: None if x is None else round(float(x), d)
    return {'captured': captured, 'on_kalshi': kalshi, 'graded': len(graded), 'settled': len(st), 'hits': sum(g['settled'] for g in st),
            'hit_rate': r(np.mean([g['settled'] for g in st])) if st else None,
            'market_chance': r(np.mean(mids)) if mids else None,
            'follow_5': r(np.mean(f5)) if f5 else None, 'follow_5_n': len(f5)}

def build(store, s4):
    S4 = json.load(open(s4)) if s4 and os.path.exists(s4) else {'report': {'sources': {}, 'skipped': {}, 'graded_picks': 0}, 'picks': []}
    rep, picks = S4['report'], S4['picks']
    _, A = load(store)
    cap = captured_picks(store)
    for p in picks: p['_market'] = market(p['sport'], p['stat'])[0]
    def by_market(src=None):
        rows = {}
        for s, _, name, kalshi in cap:
            if src is None or s == src: rows.setdefault(name, {'captured': 0, 'kalshi': kalshi})['captured'] += 1
        for p in picks:
            if src is None or p['source'] == src: rows.setdefault(p['_market'], {'captured': 0, 'kalshi': True})
        out = [{'market': name, **cell([p for p in picks if p['_market'] == name and (src is None or p['source'] == src)], v['captured'], v['kalshi'])}
               for name, v in rows.items()]
        return sorted(out, key=lambda r: (-r['captured'], r['market']))
    sources = []
    for src in sorted({c[0] for c in cap} | {p['source'] for p in picks}, key=lambda s: alias(store, s, A)[0]):
        name, kind = alias(store, src, A); R = rep['sources'].get(src, {})
        mine = [p for p in picks if p['source'] == src]
        keep = {k: R.get(k) for k in [f'follow_{d}' for d in DELAYS] + [f'fade_{d}' for d in DELAYS] + ['placebo_follow_5', 'move_close', 'calibration', 'posts_needed', 'informed', 'influential']}
        sources.append({'name': name, 'kind': kind, 'label': R.get('label') or 'not decidable yet (no graded posts)',
                        'posts': len({c[1] for c in cap if c[0] == src}), 'graded_posts': R.get('posts', 0),
                        'filters': len(R.get('candidate_filters') or []), **cell(mine, sum(c[0] == src for c in cap), True), **keep,
                        'markets': by_market(src)})
    return {'generated': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'graded_through': rep.get('generated'),
            'method': 'https://github.com/daboli69/GOING/blob/main/research/source-signals/PREREG.md',
            'totals': {'sources': len(sources), 'posts': len({c[1] for c in cap}), 'picks': len(cap), 'on_kalshi': sum(c[3] for c in cap),
                       **{k: v for k, v in cell(picks, len(cap), True).items() if k not in ('captured', 'on_kalshi')}},
            'not_graded': rep.get('skipped', {}), 'stacking': rep.get('stacking') if isinstance(rep.get('stacking'), str) else 'run',
            'markets': by_market(), 'sources': sources}

if __name__ == '__main__':
    out = build(sys.argv[1], sys.argv[2])
    json.dump(out, open(sys.argv[3], 'w'), indent=1, default=float)
    print(json.dumps(out['totals']), [(s['name'], s['label']) for s in out['sources']])
