import json,subprocess,sys
files=[f for f in subprocess.check_output(['git','-C','/home/user/GOING','ls-tree','--name-only','origin/tracker']).decode().split() if f.startswith('parlay-legs-2026')]
out=open('legs.jsonl','w'); n=0
for f in files:
    rows=json.loads(subprocess.check_output(['git','-C','/home/user/GOING','show','origin/tracker:'+f]))
    for r in rows:
        if r.get('result') not in ('won','lost'): continue
        out.write(json.dumps({k:r.get(k) for k in ('date','game','tip','player','name','team','opp','stat','side','line','price','pairedPrice','provider','alternate','milestone','firstOdds','path','value','result','decision','everSelected')})+'\n'); n+=1
print(len(files),'files',n,'graded legs')
