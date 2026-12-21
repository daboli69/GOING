# Flatten the tracked NBA legs (tracker/parlay-legs-*.json, downloaded with scripts/fetch-nba-legs.mjs) into rows.pkl for the other scripts.
#   python3 dump_legs.py DIR   ->  /tmp/rows.pkl   (the analysis scripts read /tmp/bl/rows.pkl; adjust the paths at the top of each)
import json,glob,pickle,sys
rows=[]
for f in sorted(glob.glob(sys.argv[1]+'/parlay-legs-*.json')):
    try:d=json.load(open(f))
    except Exception:continue
    for l in d:rows.append({k:l.get(k) for k in('date','game','name','stat','side','line','price','pairedPrice','provider','result','form','avg','recentAvg','alternate','tip','capturedAt','observedAt','context')})
pickle.dump(rows,open('/tmp/bl/rows.pkl','wb'));print(len(rows),'legs')
