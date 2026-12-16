import json,subprocess
files=[f for f in subprocess.check_output(['git','-C','/home/user/GOING','ls-tree','--name-only','origin/tracker']).decode().split() if f.startswith('parlay-legs-2026')]
out=open('legs-ctx.jsonl','w'); n=0
for f in files:
    for r in json.loads(subprocess.check_output(['git','-C','/home/user/GOING','show','origin/tracker:'+f])):
        if r.get('result') not in ('won','lost') or r.get('side')!='Over' or r.get('provider')!='Kalshi': continue
        c=r.get('context') or {}; fm=r.get('form') or {}
        out.write(json.dumps({'date':r['date'],'game':r['game'],'player':r['player'],'team':r['team'],'stat':r['stat'],'line':r['line'],'price':r['price'],
          'won':r['result']=='won','avg':r.get('avg'),'recentAvg':r.get('recentAvg'),'season':(fm.get('season') or {}).get('rate'),'l10':(fm.get('last10') or {}).get('rate'),
          'venue':(fm.get('venue') or {}).get('rate'),'spread':c.get('spread'),'total':c.get('total'),'pace':c.get('pace'),'posRank':(c.get('posRank') or {}).get('rank'),
          'posTotal':(c.get('posRank') or {}).get('total'),'typeRank':c.get('typeRank'),'typeEdge':c.get('typeEdge'),'readsFor':c.get('readsFor'),'readsAgainst':c.get('readsAgainst'),
          'absences':len(c.get('absences') or []),'roleMinutes':c.get('roleMinutes'),'roleAttempts':c.get('roleAttempts'),'decision':r.get('decision'),'cut':r.get('cut'),
          'reasons':r.get('reasons')})+'\n'); n+=1
print(n,'graded Kalshi Overs with context')
