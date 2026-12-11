# Schedule only (id, start, teams). Scores are NOT stored (pre-registration rule).
import json,sys,time,urllib.request,datetime
out=sys.argv[1]; d=datetime.date(2026,10,1); end=datetime.date(2026,12,13); games={}
while d<=end:
    r=urllib.request.Request(f"https://api-web.nhle.com/v1/schedule/{d}",headers={"User-Agent":"Mozilla/5.0 (compatible; sports-research-script)"})
    j=json.load(urllib.request.urlopen(r,timeout=30))
    for day in j['gameWeek']:
        for g in day['games']:
            if g['gameType']==2:
                games[g['id']]={'id':g['id'],'start':g['startTimeUTC'],'a':g['awayTeam']['abbrev'],'h':g['homeTeam']['abbrev'],'tz':g['venueUTCOffset']}
    d+=datetime.timedelta(days=7); time.sleep(0.4)
json.dump(sorted(games.values(),key=lambda g:g['start']),open(out,'w'))
print(len(games))
