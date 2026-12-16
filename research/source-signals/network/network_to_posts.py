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
new = 0
for r in json.load(open(compiled)) if os.path.exists(compiled) else []:
    key = json.dumps({k: r.get(k) for k in ('source_domain', 'player', 'team', 'market', 'side', 'line', 'event', 'start_time', 'posted_at')}, sort_keys=True, default=str)
    pid = 'net-' + hashlib.sha256(key.encode()).hexdigest()[:20]
    path = os.path.join(raw, pid + '.json')
    if os.path.exists(path): continue
    seen = ts(r.get('captured_at')); posted = ts(r.get('posted_at'))
    t0 = posted if posted and seen and posted <= seen else seen
    typed = {'source': r['source_domain'], 'sport': r.get('sport'), 'market': r.get('market'), 'player': r.get('player'),
             'side': side(r.get('side')) or ('Over' if r.get('record_type') == 'probability' else None),
             'line': None if r.get('line') is None else str(r['line']), 'price': None if r.get('price') is None else str(r['price']),
             'probability': None if r.get('probability') is None else str(r['probability']),
             'projection': None if r.get('projection') is None else str(r['projection'])}
    typed = {k: v for k, v in typed.items() if v not in (None, '')}
    body = json.dumps(r, sort_keys=True, default=str)
    rec = {'id': pid, 'url': r.get('request_url'), 'handle': r['source_domain'], 'published_ts': t0,
           'published_at': datetime.fromtimestamp(t0, timezone.utc).isoformat(timespec='seconds'), 'time_basis': 'site posted time' if t0 == posted else 'first capture',
           'captured_at': r.get('captured_at'), 'via': 'network', 'sha256': hashlib.sha256(body.encode()).hexdigest(),
           'payload': r, 'text': '', 'typed': typed, 'checks': []}
    json.dump(rec, open(path, 'w'))
    with open(ledger, 'a') as f: f.write(json.dumps({k: rec[k] for k in ('id', 'handle', 'published_at', 'captured_at', 'via', 'sha256')}) + '\n')
    new += 1
print('network records turned into posts:', new)
