"""Grade outside sources as market signals (PREREG.md). Usage: python3 s4_sources.py STORE OUT_DIR
Reads captured posts (capture_posts.py), parses picks, resolves each to its Kalshi strike, fetches minute candles
(cached in STORE/posts/candles), measures the event study around the post, then classifies each source."""
import sys, os, json, gzip, glob, re, math, csv, io, unicodedata, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); MF = os.path.join(HERE, '..', 'market-first')
sys.path[:0] = [HERE, MF]
from parse_post import parse
from stats import clv_cs, anytime_p, bh, eb_shrink, posts_needed
from store import Market, taker_fee
from capture_kalshi import get, tips_from_reports, MONTHS
ET = ZoneInfo('America/New_York')
SERIES = {('NBA', 'Points'): 'KXNBAPTS', ('NBA', 'Rebounds'): 'KXNBAREB', ('NBA', 'Assists'): 'KXNBAAST', ('NBA', 'Threes'): 'KXNBA3PT',
          ('NFL', 'Receptions'): 'KXNFLREC', ('NFL', 'Receiving yards'): 'KXNFLRECYDS', ('NFL', 'Rushing yards'): 'KXNFLRSHYDS',
          ('NFL', 'Passing yards'): 'KXNFLPASSYDS', ('NFL', 'Touchdowns'): 'KXNFLTD', ('MLB', 'Home runs'): 'KXMLBHR', ('MLB', 'Hits'): 'KXMLBHIT',
          ('MLB', 'Total bases'): 'KXMLBTB', ('MLB', 'Strikeouts'): 'KXMLBKS', ('MLB', 'RBIs'): 'KXMLBRBI',
          ('NHL', 'Points'): 'KXNHLPTS', ('NHL', 'Goals'): 'KXNHLGOAL', ('NHL', 'Assists'): 'KXNHLAST'}
GAMES = {'NBA': ('KXNBAGAME', 'KXNBASPREAD'), 'NHL': ('KXNHLGAME', 'KXNHLSPREAD'), 'NFL': ('KXNFLGAME', 'KXNFLSPREAD'),
         'CBB': ('KXNCAAMBGAME', 'KXNCAAMBSPREAD')}
def same_team(a, b):
    a, b = norm(a), norm(b)
    return bool(a and b) and (a == b or a.startswith(b + ' ') or b.startswith(a + ' '))
DELAYS = (1, 5, 15)
def norm(s):
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    return ' '.join(w for w in re.sub(r'[^a-z ]', ' ', s).split() if w not in ('jr', 'sr', 'ii', 'iii', 'iv', 'v'))

class Resolver:
    """Pick -> (ticker, series, start time, market dict). Caches event lists and markets per run."""
    def __init__(self, store):
        self.store, self.events, self.markets, self.nfl, self.nhl, self.cbb = store, {}, {}, None, {}, None
    def _events(self, series, oldest):
        if series not in self.events:
            out, cursor = [], None
            while True:
                d = get('/events', series_ticker=series, limit=200, cursor=cursor); evs = d.get('events', [])
                out += [e['event_ticker'] for e in evs]; cursor = d.get('cursor')
                days = [self.day(e['event_ticker']) for e in evs]
                if not cursor or not evs or min(x for x in days if x) < oldest: break
            self.events[series] = out
        return self.events[series]
    @staticmethod
    def day(ev):
        m = re.match(r'[A-Z0-9]+-(\d{2})([A-Z]{3})(\d{2})', ev)
        return datetime(2000 + int(m[1]), list(MONTHS).index(m[2]) + 1, int(m[3])).date() if m else None
    def _markets(self, ev):
        if ev not in self.markets: self.markets[ev] = get('/markets', event_ticker=ev, limit=200).get('markets', [])
        return self.markets[ev]
    def start(self, sport, ev, day):
        code = ev.split('-', 1)[1][7:]
        if sport == 'MLB':
            m = re.match(r'(\d{4})', code)
            if m: return datetime(day.year, day.month, day.day, int(m[1][:2]), int(m[1][2:]), tzinfo=ET).timestamp()
        if sport == 'NBA':
            for k, v in tips_from_reports(self.store, {day.isoformat()}).items():
                d, a, h = k.split('|')
                if a + h == code: return datetime.fromisoformat(v).timestamp()
        def pairs(a, h):
            va = {a, a[:2]} if len(a) == 3 else {a}; vh = {h, h[:2]} if len(h) == 3 else {h}
            return any(x + y == code for x in va for y in vh)
        if sport == 'NHL':
            k = day.isoformat()
            if k not in self.nhl:
                try: self.nhl[k] = json.load(urllib.request.urlopen(urllib.request.Request(f'https://api-web.nhle.com/v1/schedule/{k}', headers={'User-Agent': 'Mozilla/5.0 (GOING research)'}), timeout=30))
                except Exception: self.nhl[k] = {}
            for wk in self.nhl[k].get('gameWeek', []):
                if wk.get('date') != k: continue
                for g in wk.get('games', []):
                    if pairs(g['awayTeam']['abbrev'], g['homeTeam']['abbrev']):
                        return datetime.fromisoformat(g['startTimeUTC'].replace('Z', '+00:00')).timestamp()
        if sport == 'CBB':
            if self.cbb is None:
                url = 'https://github.com/sportsdataverse/sportsdataverse-data/releases/download/espn_mens_college_basketball_schedules/mbb_schedule_2027.csv'
                self.cbb = list(csv.DictReader(io.StringIO(urllib.request.urlopen(url, timeout=120).read().decode())))
            for g in self.cbb:
                st = g.get('start_date') or ''
                if not st: continue
                t = datetime.fromisoformat(st.replace('Z', '+00:00'))
                if t.astimezone(ET).date() == day and pairs(g['away_abbreviation'], g['home_abbreviation']): return t.timestamp()
        if sport == 'NFL':
            if self.nfl is None:
                txt = urllib.request.urlopen('https://github.com/nflverse/nfldata/raw/master/data/games.csv', timeout=60).read().decode()
                self.nfl = list(csv.DictReader(io.StringIO(txt)))
            alias = {'JAC': 'JAX', 'WSH': 'WAS', 'LAR': 'LA'}
            for i in (2, 3):
                a, h = alias.get(code[:i], code[:i]), alias.get(code[i:], code[i:])
                for g in self.nfl:
                    if g['gameday'] == day.isoformat() and g['away_team'] == a and g['home_team'] == h and g.get('gametime'):
                        hh, mm = g['gametime'].split(':')
                        return datetime(day.year, day.month, day.day, int(hh), int(mm), tzinfo=ET).timestamp()
        return None
    def resolve(self, pick, t0):
        if pick['stat'] in ('ml', 'spread', 'regulation_ml'): return self.resolve_game(pick, t0)
        if pick['sport'] == 'NBA' and pick['stat'] in ('Points', 'Assists'):      # the same words are NHL stats
            r, why = self._resolve_prop(pick, t0)
            return (r, why) if r else self._resolve_prop({**pick, 'sport': 'NHL'}, t0)
        return self._resolve_prop(pick, t0)
    def resolve_game(self, pick, t0):
        if pick['stat'] == 'regulation_ml': return None, 'no exact Kalshi market (regulation-only moneyline)'
        if pick['stat'] == 'spread' and (pick.get('line') is None or abs(pick['line']) % 1 != .5): return None, 'no exact Kalshi market'
        d0 = datetime.fromtimestamp(t0, ET).date(); days = {d0, d0 + timedelta(1)}
        sports = [pick['sport']] if pick.get('sport') in GAMES else list(GAMES)
        code = pick['team'] if re.fullmatch(r'[A-Z]{2,4}', pick['team']) else None
        for sport in sports:
            series = GAMES[sport][0 if pick['stat'] == 'ml' else 1]
            for ev in self._events(series, d0 - timedelta(1)):
                day = self.day(ev)
                if day not in days: continue
                ms = self._markets(ev)
                team_of = lambda m: m['title'].split(' wins')[0]
                mine = lambda m: (code and m['ticker'].rsplit('-', 1)[1].rstrip('0123456789') == code) or (not code and same_team(team_of(m), pick['team']))
                if pick['stat'] == 'ml':
                    hit = [m for m in ms if mine(m)]; side = 'Over'
                else:
                    L = abs(pick['line'])
                    if pick['line'] < 0: hit = [m for m in ms if mine(m) and m.get('floor_strike') == L]; side = 'Over'
                    else:
                        if not any(mine(m) for m in ms): continue
                        hit = [m for m in ms if not mine(m) and m.get('floor_strike') == L]; side = 'Under'
                if not hit: continue
                st = self.start(sport, ev, day)
                if not st: return None, 'no start time'
                if st <= t0: continue
                return {'ticker': hit[0]['ticker'], 'series': series, 'start': st, 'market': hit[0], 'sport': sport, 'side': side}, None
        return None, 'no matching Kalshi market'
    def _resolve_prop(self, pick, t0):
        series = SERIES.get((pick['sport'], pick['stat']))
        if not series or pick.get('line') is None or float(pick['line']) % 1 != .5: return None, 'no exact Kalshi market'
        # the player's first game on or after the post's day: NFL picks come days ahead (weekly slate), others a day ahead.
        # A pick whose first matching game had already started is excluded, never moved to a later game.
        d0 = datetime.fromtimestamp(t0, ET).date(); days = {d0 + timedelta(i) for i in range(8 if pick['sport'] == 'NFL' else 2)}
        for ev in sorted(self._events(series, d0 - timedelta(1)), key=lambda e: self.day(e) or d0):
            day = self.day(ev)
            if day not in days: continue
            for m in self._markets(ev):
                if norm(m['title'].split(':')[0]) == norm(pick['player']) and m.get('floor_strike') == float(pick['line']):
                    st = self.start(pick['sport'], ev, day)
                    if not st: return None, 'no start time'
                    if st <= t0: return None, 'captured after the start'
                    return {'ticker': m['ticker'], 'series': series, 'start': st, 'market': m, 'sport': pick['sport'], 'side': pick['side']}, None
        return None, 'no matching Kalshi strike'

def candles(store, r, t0):
    path = os.path.join(store, 'posts', 'candles', r['ticker'] + '.json.gz')
    if os.path.exists(path): return json.load(gzip.open(path))
    a = int(min(t0 - 600, r['start'] - 6 * 3600)); b = int(r['start'])
    a = max(a, b - 9900 * 60)
    c = get('/markets/candlesticks', market_tickers=r['ticker'], start_ts=a, end_ts=b, period_interval=1).get('markets', [])
    data = c[0].get('candlesticks', []) if c else []
    if b < datetime.now(timezone.utc).timestamp() - 300:                  # cache only complete pregame histories
        os.makedirs(os.path.dirname(path), exist_ok=True); json.dump(data, gzip.open(path, 'wt'))
    return data

def implied_prob(pick, params):
    """Projection -> P(side) via the stat's fitted dispersion (PREREG.md)."""
    L, line = pick.get('projection'), pick.get('line')
    if L is None or line is None: return None
    from scipy.stats import nbinom, norm as N
    if pick['stat'] == 'Home runs': p = 1 - math.exp(-L)
    else:
        key = {'Points': 'pts', 'Rebounds': 'reb', 'Assists': 'ast', 'Threes': 'tpm'}.get(pick['stat'])
        nfl = {'Receptions': 'rec', 'Receiving yards': 'recyd', 'Rushing yards': 'rushyd', 'Passing yards': 'passyd'}.get(pick['stat'])
        if key and params.get('nba'):
            c = params['nba']['nbSizeByMean'][key]; size = math.exp(c['c0'] + c['c1'] * math.log(max(L, .05)))
            p = float(nbinom.sf(math.floor(line), size, size / (size + L)))
        elif nfl and params.get('nfl'):
            d = params['nfl']['dispersion'][nfl]; scale = math.exp(d['c0'] + d['c1'] * math.log(max(L, .05)))
            p = float(nbinom.sf(math.floor(line), scale, scale / (scale + L))) if d['family'] == 'nb' else float(1 - N.cdf(math.floor(line) + .5, L, scale))
        else: return None
    return p if pick['side'] == 'Over' else 1 - p

def measure(m, pick, t0, start):
    yes = pick['side'] == 'Over'
    side_mid = lambda t: (lambda q: None if q is None else ((q[0] + q[1]) / 2 if yes else 1 - (q[0] + q[1]) / 2))(m.quote(t))
    q1 = m.usable(t0 - 60)
    if q1 is None: return None, 'no usable quote at the post'
    close, base = side_mid(start - 120), side_mid(t0 - 300)
    if close is None or base is None: return None, 'no price before the post'
    cap = lambda t: min(t, start - 120)
    out = {'base': base, 'close': close, 'mid_at_post': side_mid(t0 - 60),
           'moves': {f'+{h}': side_mid(cap(t0 + 60 * h)) - base for h in (1, 5, 15, 60)}, 'move_close': close - base}
    for d in (0,) + DELAYS:
        q = m.quote(cap(t0 + 60 * d))
        if q is None: continue
        b, a = q; buy = a if yes else 1 - b; fade = (1 - b) if yes else a
        out[f'follow_{d}'] = close - buy - taker_fee(buy); out[f'fade_{d}'] = (1 - close) - fade - taker_fee(fade)
    out['settled'] = None if m.result not in ('yes', 'no') else int((m.result == 'yes') == yes)
    return out, None

def main(store, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    params = {}
    for k, f in (('nba', 'nba-opportunity-params.json'), ('nfl', 'nfl-opportunity-params.json')):
        p = os.path.join(HERE, '..', '..', 'scripts', 'data', f)
        if os.path.exists(p): params[k] = json.load(open(p))
    R = Resolver(store); picks, skipped = [], {}
    for f in sorted(glob.glob(os.path.join(store, 'posts', 'raw', '*.json'))):
        post = json.load(open(f)); t0 = post['published_ts']
        ps, unparsed = parse(post.get('text', ''), post.get('typed'))
        if not ps: skipped['no parsable pick'] = skipped.get('no parsable pick', 0) + 1
        for i, pk in enumerate(ps):
            if not pk.get('sport') and (post.get('typed') or {}).get('sport'): pk = {**pk, 'sport': post['typed']['sport']}
            try: r, why = R.resolve(pk, t0)
            except Exception as e: r, why = None, 'lookup failed'
            if not r: skipped[why] = skipped.get(why, 0) + 1; continue
            if r['start'] > datetime.now(timezone.utc).timestamp() - 300:       # graded once the game has started
                skipped['waiting for the game'] = skipped.get('waiting for the game', 0) + 1; continue
            if r['start'] - t0 < 600: skipped['within 10 minutes of the start'] = skipped.get('within 10 minutes of the start', 0) + 1; continue
            pk = {**pk, 'sport': r['sport'], 'side': r['side'], 'stat': pk['stat'] if pk.get('player') else ('moneyline' if pk['stat'] == 'ml' else 'spread')}
            m = Market(r['market'], candles(store, r, t0)); meas, why = measure(m, pk, t0, r['start'])
            if meas and pk.get('good_to') and re.fullmatch(r'[+-]?\d{3,}', str(pk['good_to'])):
                g = int(str(pk['good_to'])); lim = -g / (-g + 100) if g < 0 else 100 / (g + 100)
                q = m.quote(min(t0 + 300, r['start'] - 120))
                if q: meas['follow_5_within_good_to'] = meas.get('follow_5') if ((q[1] if r['side'] == 'Over' else 1 - q[0]) <= lim + 1e-9) else None
            if not meas: skipped[why] = skipped.get(why, 0) + 1; continue
            picks.append({'source': (post.get('typed') or {}).get('source') or post['handle'], 'post': post['id'], 't0': t0, 'ticker': r['ticker'],
                          'start': r['start'], 'sport': pk['sport'], 'stat': pk['stat'], 'side': pk['side'], 'line': pk.get('line'), 'typed': pk.get('typed'),
                          'team': pk.get('team'), 'player': pk.get('player'),
                          'stated': pk.get('probability'), 'implied': implied_prob(pk, params), 'deleted': bool(post.get('deleted_at')), **meas})
    report = {'generated': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'graded_picks': len(picks), 'skipped': skipped, 'sources': {}}
    # per source
    rng = np.random.default_rng(20261215); tests = []
    by_ticker_posts = {}
    for p in picks: by_ticker_posts.setdefault(p['ticker'], []).append(p['t0'])
    for src in sorted({p['source'] for p in picks}):
        ps = sorted([p for p in picks if p['source'] == src], key=lambda p: p['t0'])
        posts = {}
        for p in ps: posts.setdefault(p['post'], []).append(p)
        post_mean = lambda key, sel=None: [float(np.mean([x[key] for x in v if key in x])) for v in posts.values()
                                          if (sel is None or sel(v)) and any(key in x for x in v)]
        S = {'posts': len(posts), 'picks': len(ps), 'deleted_posts': sum(v[0]['deleted'] for v in posts.values())}
        for d in DELAYS:
            for kind in ('follow', 'fade'):
                xs = post_mean(f'{kind}_{d}')
                S[f'{kind}_{d}'] = {'mean': round(float(np.mean(xs)), 4) if xs else None, 'cs': clv_cs(xs) if len(xs) >= 50 else None, 'n': len(xs)}
        S['pick_clv_at_post'] = round(float(np.mean([p['follow_0'] for p in ps if 'follow_0' in p])), 4) if any('follow_0' in p for p in ps) else None
        for h in ('+1', '+5', '+15', '+60'):
            xs = [float(np.mean([x['moves'][h] for x in v])) for v in posts.values()]
            S[f'move_{h}'] = {'mean': round(float(np.mean(xs)), 4), 'cs': clv_cs(xs) if len(xs) >= 50 else None}
        xs = [float(np.mean([x['move_close'] for x in v])) for v in posts.values()]
        S['move_close'] = {'mean': round(float(np.mean(xs)), 4), 'cs': clv_cs(xs) if len(xs) >= 50 else None}
        # placebo: same contracts at random times away from any captured post on that contract
        pl = []
        cache = {}
        for _ in range(200):
            v = []
            for p in ps:
                key = p['ticker']
                if key not in cache:
                    cache[key] = Market({'ticker': key, 'title': ':', 'floor_strike': p['line']}, candles(store, {'ticker': key, 'start': p['start']}, p['t0']))
                m = cache[key]
                for _try in range(20):
                    t = rng.uniform(p['start'] - 6 * 3600, p['start'] - 1200)
                    if all(abs(t - x) > 3600 for x in by_ticker_posts[key]): break
                else: continue
                fake, _ = measure(m, {'side': p['side']}, t, p['start'])
                if fake and 'follow_5' in fake: v.append(fake['follow_5'])
            if v: pl.append(np.mean(v))
        S['placebo_follow_5'] = {'mean': round(float(np.mean(pl)), 4), 'p95': round(float(np.percentile(pl, 95)), 4)} if pl else None
        # calibration of stated or implied probabilities against the market at the post
        cal = [(p['stated'] if p['stated'] is not None else p['implied'], p['mid_at_post'], p['settled']) for p in ps
               if (p['stated'] is not None or p['implied'] is not None) and p['settled'] is not None and p['mid_at_post'] is not None]
        if cal:
            ll = lambda y, q: -(y * math.log(min(max(q, 1e-4), 1 - 1e-4)) + (1 - y) * math.log(1 - min(max(q, 1e-4), 1 - 1e-4)))
            S['calibration'] = {'n': len(cal), 'source_log_loss': round(float(np.mean([ll(y, q) for q, _, y in cal])), 4),
                                'market_log_loss': round(float(np.mean([ll(y, m) for _, m, y in cal])), 4),
                                'mean_stated': round(float(np.mean([q for q, _, _ in cal])), 4), 'hit_rate': round(float(np.mean([y for _, _, y in cal])), 4)}
        # empirical Bayes by market
        cells = {}
        for p in ps:
            if 'follow_5' in p: cells.setdefault(p['sport'] + ' ' + p['stat'], []).append(p['follow_5'])
        S['by_market_shrunk'] = {k: round(v, 4) for k, v in eb_shrink({k: (float(np.mean(v)), float(np.std(v, ddof=1) / math.sqrt(len(v))) if len(v) > 1 else 0.0, len(v)) for k, v in cells.items()}).items()}
        sd = float(np.std(post_mean('follow_5'))) if len(post_mean('follow_5')) > 2 else None
        S['posts_needed'] = posts_needed(sd) if sd else None
        report['sources'][src] = S
        for kind in ('follow', 'fade'):
            xs = post_mean(f'{kind}_5'); tests.append((src, kind, None, anytime_p(xs) if len(xs) >= 50 else 1.0, float(np.mean(xs)) if xs else 0))
        for split, fn in (('side', lambda p: p['side']), ('market', lambda p: p['sport'] + ' ' + p['stat']),
                          ('price', lambda p: 'under 35%' if p['mid_at_post'] < .35 else 'over 65%' if p['mid_at_post'] > .65 else '35 to 65%')):
            for g in sorted({fn(p) for p in ps}):
                for kind in ('follow', 'fade'):
                    xs = post_mean(f'{kind}_5', lambda v: fn(v[0]) == g)
                    tests.append((src, kind, f'{split}: {g}', anytime_p(xs) if len(xs) >= 50 else 1.0, float(np.mean(xs)) if xs else 0))
    disc = bh([t[3] for t in tests]) if tests else []
    patterns = json.load(open(os.path.join(HERE, '..', 'sources', 'patterns.json'))) if os.path.exists(os.path.join(HERE, '..', 'sources', 'patterns.json')) else []
    for src, S in report['sources'].items():
        mine = [(t, d) for t, d in zip(tests, disc) if t[0] == src]
        follow = any(d and t[1] == 'follow' and t[2] is None and t[4] > 0 for t, d in mine)
        fade = any(d and t[1] == 'fade' and t[2] is None and t[4] > 0 for t, d in mine)
        S['candidate_filters'] = [f'{t[1]} {t[2]}' for t, d in mine if d and t[2] and t[4] > 0]
        cs = lambda k: (S[k]['cs'] if isinstance(S.get(k), dict) else None)
        S['informed'] = bool(cs('move_close') and cs('move_close')[0] > 0 and S['move_close']['mean'] >= .5 * S['move_+15']['mean'])
        S['influential'] = bool(cs('move_+15') and cs('move_+15')[0] > 0 and S['move_close']['mean'] < .5 * S['move_+15']['mean'])
        confirmed = [p for p in patterns if (p.get('source') or '').lower() == src.lower() and p.get('confirmed')]
        if follow:
            ok = [d for d in DELAYS if cs(f'follow_{d}') and cs(f'follow_{d}')[0] > 0]
            S['label'] = f'worth following (edge holds through a {max(ok)}-minute delay)' if ok else 'worth following'
        elif fade: S['label'] = 'worth fading'
        elif confirmed: S['label'] = 'useful only as a filter'
        elif S['posts'] >= 200: S['label'] = 'noise'
        else: S['label'] = f"not decidable yet ({S['posts']} graded posts; about {S['posts_needed'] or 200} needed)"
    # stacking (needs two sources with 100 graded picks)
    big = [s for s, S in report['sources'].items() if S['picks'] >= 100]
    report['stacking'] = 'not run: needs two sources with 100 graded picks each' if len(big) < 2 else stack(picks, big)
    json.dump({'report': report, 'picks': picks}, open(os.path.join(out_dir, 's4.json'), 'w'), default=float)
    open(os.path.join(out_dir, 'REPORT.md'), 'w').write(markdown(report))
    return report

def markdown(rep):
    c = lambda x: '—' if x is None else f'{100 * x:+.2f} c'
    iv = lambda x: '' if not x else f' ({100 * x[0]:+.2f} to {100 * x[1]:+.2f})'
    L = [f"# Outside sources as market signals: report ({rep['generated'][:10]})", '',
         'Method and rules: research/source-signals/PREREG.md on GOING main. CLV is cents per contract at Kalshi, net of the',
         'taker fee, for a follower entering 1, 5 or 15 minutes after the post. Intervals are always-valid 95% confidence',
         'sequences (shown from 50 posts). Labels are set by the pre-registered rules only.', '',
         f"Graded picks: {rep['graded_picks']}. Not graded: " + (', '.join(f'{k} {v}' for k, v in rep['skipped'].items()) or 'none') + '.', '',
         '| Source | Label | Posts | Follow 1 min | Follow 5 min | Follow 15 min | Fade 5 min | Placebo 5 min (95th pct) | Move to close |',
         '|---|---|---|---|---|---|---|---|---|']
    for name, S in rep['sources'].items():
        f = lambda k: c(S[k]['mean']) + iv(S[k]['cs'])
        pl = S.get('placebo_follow_5') or {}
        L.append(f"| {name} | {S['label']} | {S['posts']} | {f('follow_1')} | {f('follow_5')} | {f('follow_15')} | {f('fade_5')} | "
                 f"{c(pl.get('mean'))} ({c(pl.get('p95'))}) | {c(S['move_close']['mean'])}{iv(S['move_close']['cs'])} |")
    L += ['', f"Stacking: {rep['stacking'] if isinstance(rep['stacking'], str) else json.dumps(rep['stacking'])}"]
    for name, S in rep['sources'].items():
        extra = []
        if S.get('calibration'): extra.append(f"stated or implied chances: log loss {S['calibration']['source_log_loss']} vs market {S['calibration']['market_log_loss']} on {S['calibration']['n']} settled picks")
        if S.get('candidate_filters'): extra.append('candidate filters (register in research/sources/patterns.json to test on later posts): ' + '; '.join(S['candidate_filters']))
        if S.get('deleted_posts'): extra.append(f"{S['deleted_posts']} posts later deleted (kept and graded)")
        if extra: L += ['', f'**{name}**: ' + '. '.join(extra) + '.']
    return '\n'.join(L) + '\n'

def stack(picks, sources):
    from sklearn.linear_model import LogisticRegression
    rows = {}
    for p in sorted(picks, key=lambda p: p['t0']):
        if p['source'] not in sources or p['settled'] is None: continue
        r = rows.setdefault(p['ticker'], {'t0': p['t0'], 'mid': p['mid_at_post'] if p['side'] == 'Over' else 1 - p['mid_at_post'],
                                          'y': p['settled'] if p['side'] == 'Over' else 1 - p['settled'], 's': {}, 'p': p})
        r['s'][p['source']] = 1 if p['side'] == 'Over' else -1
    R = sorted(rows.values(), key=lambda r: r['t0']); half = len(R) // 2
    X = lambda rs: np.array([[math.log(max(r['mid'], .01) / max(1 - r['mid'], .01))] + [r['s'].get(s, 0) for s in sources] for r in rs])
    y = lambda rs: np.array([r['y'] for r in rs])
    if half < 50: return 'not run: fewer than 100 settled contracts'
    clf = LogisticRegression(C=1e3).fit(X(R[:half]), y(R[:half])); test = R[half:]
    pr = clf.predict_proba(X(test))[:, 1]; mk = np.clip([r['mid'] for r in test], 1e-3, 1 - 1e-3)
    ll = lambda yy, q: float(np.mean(-(yy * np.log(q) + (1 - yy) * np.log(1 - q))))
    act = [(q - r['mid'], r) for q, r in zip(pr, test) if abs(q - r['mid']) >= .02]
    clv = [(r['p']['follow_5'] if (q > 0) == (r['p']['side'] == 'Over') else r['p']['fade_5']) for q, r in act if 'follow_5' in r['p']]
    return {'train': half, 'test': len(test), 'stack_log_loss': round(ll(y(test), pr), 5), 'market_log_loss': round(ll(y(test), mk), 5),
            'acted': len(clv), 'mean_clv': round(float(np.mean(clv)), 4) if clv else None, 'coef': [round(float(c), 3) for c in clf.coef_[0]]}

if __name__ == '__main__':
    rep = main(sys.argv[1], sys.argv[2]); print(json.dumps({k: v for k, v in rep.items() if k != 'sources'}, indent=1))
    for s, S in rep['sources'].items(): print(s, '->', S['label'])
