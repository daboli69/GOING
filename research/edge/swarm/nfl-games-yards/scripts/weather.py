import json,subprocess,re,time,sys
S='/tmp/claude-0/s/827694363349/scratchpad/swarm/nfl-games-yards/'
# coordinates and roofs copied from scripts/weather.mjs
C={'ARI':(33.5276,-112.2626,'ret'),'ATL':(33.7554,-84.4008,'ret'),'BAL':(39.278,-76.6227,''),'BUF':(42.7738,-78.787,''),
'CAR':(35.2258,-80.8528,''),'CHI':(41.8623,-87.6167,''),'CIN':(39.0955,-84.5161,''),'CLE':(41.5061,-81.6995,''),'DAL':(32.7473,-97.0945,'ret'),
'DEN':(39.7439,-105.0201,''),'DET':(42.34,-83.0456,'dome'),'GB':(44.5013,-88.0622,''),'HOU':(29.6847,-95.4107,'ret'),'IND':(39.7601,-86.1639,'ret'),'JAX':(30.3239,-81.6373,''),
'KC':(39.0489,-94.4839,''),'LV':(36.0909,-115.1833,'dome'),'LAC':(33.9535,-118.3392,'dome'),'LAR':(33.9535,-118.3392,'dome'),'MIA':(25.958,-80.2389,''),
'MIN':(44.9737,-93.2575,'dome'),'NE':(42.0909,-71.2643,''),'NO':(29.9511,-90.0812,'dome'),'NYG':(40.8135,-74.0745,''),'NYJ':(40.8135,-74.0745,''),
'PHI':(39.9008,-75.1675,''),'PIT':(40.4468,-80.0158,''),'SF':(37.403,-121.97,''),'SEA':(47.5952,-122.3316,''),'TB':(27.9759,-82.5033,''),
'TEN':(36.1665,-86.7713,''),'WSH':(38.9077,-76.8645,'')}
V=[(r'allianz|bayern',(48.2188,11.6247,'')),(r'tottenham',(51.6043,-0.0664,'')),(r'wembley',(51.556,-0.2796,'')),(r'azteca|banorte',(19.3029,-99.1505,'')),
(r'bernab',(40.4531,-3.6883,'ret')),(r'stade de france',(48.9245,2.3601,''))]
ev=json.load(open(S+'events.json'));games={}
for e in ev.values(): games[e['game']]=e
out={}
for gid,e in games.items():
    if e['kick']>'2026-12-11T00:00':continue
    lat=lon=None;roof=''
    for re_,(la,lo,rf) in V:
        if re.search(re_,e['venue'],re.I): lat,lon,roof=la,lo,rf
    if lat is None: lat,lon,roof=C[e['h']]
    out[gid]=dict(lat=lat,lon=lon,roof=roof,kick=e['kick'],h=e['h'],a=e['a'])
res={}
for gid,g in out.items():
    if g['roof']=='dome': res[gid]=dict(g,wind=None);continue
    d=g['kick'][:10]
    url=f"https://previous-runs-api.open-meteo.com/v1/forecast?latitude={g['lat']}&longitude={g['lon']}&start_date={d}&end_date={d}&hourly=wind_speed_10m_previous_day1,wind_gusts_10m_previous_day1,precipitation_previous_day1,temperature_2m_previous_day1,wind_speed_10m&wind_speed_unit=mph&temperature_unit=fahrenheit&timezone=GMT"
    for t in range(4):
        r=subprocess.run(['curl','-s','-m','30',url],capture_output=True,text=True).stdout
        try: j=json.loads(r);break
        except: time.sleep(2*(t+1))
    h=j['hourly'];i=h['time'].index(g['kick'][:13]+':00')
    res[gid]=dict(g,wind=h['wind_speed_10m_previous_day1'][i],gust=h['wind_gusts_10m_previous_day1'][i],rain=h['precipitation_previous_day1'][i],temp=h['temperature_2m_previous_day1'][i],wind_actual_model=h['wind_speed_10m'][i])
    time.sleep(0.3)
json.dump(res,open(S+'weather.json','w'))
import collections
w=[v['wind'] for v in res.values() if v.get('wind') is not None]
print(len(res),len(w),sum(x>=15 for x in w),sum(x<8 for x in w),sorted(w)[-10:])
