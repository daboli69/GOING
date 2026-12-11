import json,sys,time,urllib.request
R=sys.argv[1]; sch=json.load(open(R+'schedule.json')); out={}
import datetime
now=datetime.datetime.now(datetime.timezone.utc)
for g in sch:
    if datetime.datetime.fromisoformat(g['start'].replace('Z','+00:00'))>now-datetime.timedelta(hours=5): continue
    r=urllib.request.Request(f"https://api-web.nhle.com/v1/gamecenter/{g['id']}/boxscore",headers={"User-Agent":"Mozilla/5.0 (compatible; sports-research-script)"})
    try: j=json.load(urllib.request.urlopen(r,timeout=30))
    except Exception as e: print(g['id'],e); continue
    st=j.get('playerByGameStats',{}); rec={}
    for side in ('awayTeam','homeTeam'):
        gl=st.get(side,{}).get('goalies',[])
        rec[side]=[{'id':x['playerId'],'name':x['name']['default'],'starter':x.get('starter'),'toi':x.get('toi')} for x in gl]
    rec['state']=j.get('gameState')
    out[g['id']]=rec; time.sleep(0.25)
json.dump(out,open(R+'box.json','w')); print(len(out))
