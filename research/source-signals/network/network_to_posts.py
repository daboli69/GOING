"""Turn captured network records (compiled_records.json) into posts the grader reads (STORE/posts/raw), each with
typed pick fields. Time: the site's own posting time when it gives one (and it is not after the capture), else the
first capture time, which is when GOING could first act. Idempotent: a record is converted once.
Usage: python3 network_to_posts.py COMPILED.json STORE"""
import sys, os, json, hashlib
from datetime import datetime, timezone
compiled, store = sys.argv[1], sys.argv[2]
raw = os.path.join(store, 'posts', 'raw'); os.makedirs(raw, exist_ok=True)
ledger = os.path.join(store, 'posts', 'ledger.jsonl')
def ts(v):
    if v in (None, ''): return None
    try:
        if isinstance(v, (int, float)): return v / 1000 if v > 1e12 else float(v)
        return datetime.fromisoformat(str(v).replace('Z', '+00:00')).timestamp()
    except Exception: return None
side = lambda v: None if v is None else 'Over' if str(v).strip().lower() in ('over', 'o', 'yes', 'y', 'more', 'higher') else \
                 'Under' if str(v).strip().lower() in ('under', 'u', 'no', 'n', 'less', 'lower') else str(v)
SPORT = {'icehockey_nhl': 'NHL', 'basketball_nba': 'NBA', 'americanfootball_nfl': 'NFL', 'baseball_mlb': 'MLB',
         'basketball_ncaab': 'CBB', 'americanfootball_ncaaf': 'CFB', 'nhl': 'NHL', 'nba': 'NBA', 'nfl': 'NFL', 'mlb': 'MLB', 'cbb': 'CBB'}
MARKET = {'player_points': 'Points', 'player_rebounds': 'Rebounds', 'player_assists': 'Assists', 'player_threes': 'Threes',
          'player_receptions': 'Receptions', 'player_reception_yds': 'Receiving yards', 'player_rush_yds': 'Rushing yards',
          'player_pass_yds': 'Passing yards', 'player_anytime_td': 'Touchdowns', 'player_goal_scorer_anytime': 'Goals',
          'player_goals': 'Goals', 'batter_home_runs': 'Home runs', 'batter_hits': 'Hits', 'batter_total_bases': 'Total bases',
          'pitcher_strikeouts': 'Strikeouts', 'batter_rbis': 'RBIs'}
def price_str(v):
    try: n = float(v)
    except (TypeError, ValueError): return None if v in (None, '') else str(v)
    return None if abs(n) < 100 else ('+' if n > 0 else '') + str(int(round(n)))
new = 0
for r in json.load(open(compiled)) if os.path.exists(compiled) else []:
    key = json.dumps({k: r.get(k) for k in ('source_domain', 'player', 'team', 'market', 'side', 'line', 'event', 'start_time', 'posted_at')}, sort_keys=True, default=str)
    pid = 'net-' + hashlib.sha256(key.encode()).hexdigest()[:20]
    path = os.path.join(raw, pid + '.json')
    if os.path.exists(path): continue
    seen = ts(r.get('captured_at')); posted = ts(r.get('posted_at'))
    t0 = posted if posted and seen and posted <= seen else seen
    sport = SPORT.get(str(r.get('sport') or '').lower(), r.get('sport'))
    if sport == 'NHL' and r.get('market') == 'player_assists': market = 'Assists'
    else: market = MARKET.get(str(r.get('market') or ''), r.get('market'))
    typed = {'source': r['source_domain'], 'sport': sport, 'market': market, 'player': r.get('player'),
             'side': side(r.get('side')) or ('Over' if r.get('record_type') == 'probability' else None),
             'line': None if r.get('line') is None else str(r['line']), 'price': price_str(r.get('price')),
             'probability': None if r.get('probability') is None else str(r['probability']),
             'projection': None if r.get('projection') is None else str(r['projection'])}
    typed = {k: v for k, v in typed.items() if v not in (None, '')}
    if r.get('pick_text'):          # page-read plays: the parser reads the pick text (moneylines, spreads, props)
        typed = {k: v for k, v in typed.items() if k in ('source', 'sport')}
    body = json.dumps(r, sort_keys=True, default=str)
    rec = {'id': pid, 'url': r.get('request_url'), 'handle': r['source_domain'], 'published_ts': t0,
           'published_at': datetime.fromtimestamp(t0, timezone.utc).isoformat(timespec='seconds'), 'time_basis': 'site posted time' if t0 == posted else 'first capture',
           'captured_at': r.get('captured_at'), 'via': 'network', 'sha256': hashlib.sha256(body.encode()).hexdigest(),
           'payload': r, 'text': r.get('pick_text') or '', 'typed': typed, 'checks': []}
    json.dump(rec, open(path, 'w'))
    with open(ledger, 'a') as f: f.write(json.dumps({k: rec[k] for k in ('id', 'handle', 'published_at', 'captured_at', 'via', 'sha256')}) + '\n')
    new += 1
print('network records turned into posts:', new)
