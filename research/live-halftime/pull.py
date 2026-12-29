import subprocess,json,sys,os,re,time
from concurrent.futures import ThreadPoolExecutor
S=os.environ['RAW_ROOT'];H=os.environ['KEY_HEADER_FILE'];B='https://api.prop-line.com/v1/sports/basketball_nba/'  # H: a file holding the X-API-Key header, kept outside the repository
RES=int(os.environ.get('RES','1000'));stop=[False]
def get(path,out):
  r=subprocess.run(['curl','-s','--compressed','-m','90','-D',out+'.h','-H','@'+H,B+path,'-o',out],capture_output=True)
  h=open(out+'.h').read().lower();os.remove(out+'.h');m=re.findall(r'x-daily-remaining: (\d+)',h);rem=int(m[-1]) if m else None
  if rem is not None and rem<=RES:stop[0]=True
  return re.findall(r'http/[\d.]+ (\d+)',h)[-1:]==['200'],rem
def one(i):
  p,o=f'{S}/g/{i}.plays.json',f'{S}/g/{i}.odds.json'
  if os.path.exists(o+'.gz') or stop[0]:return
  a=get(f'events/{i}/plays',p)
  b=get(f'events/{i}/odds/history?markets=player_points,player_rebounds,player_assists,player_threes,spreads,totals,h2h&bookmakers=fanatics,draftkings,kalshi&relative_from=-2m&relative_to=%2B165m&interval=1m',o)
  if a[0] and b[0]: subprocess.run(['gzip','-f',p,o])
  else: print('fail',i,a,b,open(o).read()[:200] if os.path.exists(o) else '')
  return b[1]
if __name__=='__main__':
  ids=sys.argv[1:];t=time.time()
  with ThreadPoolExecutor(3) as ex: r=list(ex.map(one,ids))
  print('done',len(ids),'sec',round(time.time()-t),'left',min([x for x in r if x] or [0]),'stopped',stop[0])
