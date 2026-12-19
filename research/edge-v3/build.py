"""Build the raw tables for the edge v3 study (PREREG.md) from the tracker branch.
Usage: python3 -I build.py REPO OUT_DIR   (run `git fetch origin tracker` in REPO first)
Writes legs.pkl (every tracked NBA leg with its price history) and fanatics.pkl (Fanatics board histories)."""
import sys, json, subprocess, datetime, ast
import pandas as pd
repo, out = sys.argv[1:3]
git = lambda *a: subprocess.check_output(['git', '-C', repo, *a])
names = git('ls-tree', '--name-only', 'origin/tracker').decode().split()

def parse(v):
    if v is None or isinstance(v, (list, dict)): return v
    try: return json.loads(v)
    except Exception:
        try: return ast.literal_eval(v)
        except Exception: return None

def minute(iso):
    if not iso: return None
    return datetime.datetime.fromisoformat(str(iso).replace('Z', '+00:00')).timestamp() / 60

rows = []
for f in [n for n in names if n.startswith('parlay-legs-2026')]:
    for x in json.loads(git('show', 'origin/tracker:' + f)):
        if x.get('result') not in ('won', 'lost', 'push'): continue
        path = parse(x.get('path'))
        rows.append(dict(date=x['date'], game=str(x['game']), tip=minute(x.get('tip')), player=str(x['player']), name=x.get('name'),
                         stat=x['stat'], side=x['side'], line=float(x['line']), provider=x['provider'],
                         alternate=str(x.get('alternate')) == 'True', milestone=x.get('milestone'),
                         price=x.get('price'), captured=minute(x.get('capturedAt')), first=x.get('firstOdds'), first_at=minute(x.get('firstSeen')),
                         last=x.get('odds'), last_at=minute(x.get('observedAt')), path=[[int(a), b] for a, b in path] if path else None,
                         decision=x.get('decision'), selected=str(x.get('everSelected')) == 'True' or x.get('decision') == 'Selected',
                         result=x['result']))
legs = pd.DataFrame(rows)
legs.to_pickle(out + '/legs.pkl')
print(len(legs), 'graded legs;', legs.path.notna().sum(), 'with price history;', legs.selected.sum(), 'selected')

fan = []
for f in [n for n in names if n.startswith('fanatics-nba-props-')]:
    for x in json.loads(git('show', 'origin/tracker:' + f)):
        fan.append(dict(date=f[19:29], game=str(x['game']), tip=minute(x.get('iso')), name=x['player'], team=x.get('team'), market=x['market'],
                        line=float(x['line']), kind=x['kind'], path=x.get('path') or []))
pd.DataFrame(fan).to_pickle(out + '/fanatics.pkl')
print(len(fan), 'Fanatics offers')
