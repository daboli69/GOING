# player_box_YYYY.csv (saved as DATA/raw/box-YYYY.csv) -> DATA/box.json. python3 -I box.py DATA
import csv,json,sys
B=sys.argv[1]+'/';out={'g':{},'p':{}}
i=lambda x:int(float(x)) if x not in('',None,'NA') else 0
for y in range(2019,2028):
    for r in csv.DictReader(open(f'{B}raw/box-{y}.csv')):
        d=r['game_date']
        if r['season_type']!='2' or not r['team_abbreviation'] or '2020-03-12'<=d<='2020-10-31': continue
        a,b=r['team_abbreviation'],r['opponent_team_abbreviation'];h=(a,b) if r['home_away']=='home' else (b,a)
        out['g'].setdefault(r['game_id'],[y,d,*h])
        out['p'].setdefault(r['athlete_id'],[r['athlete_display_name'],r['athlete_position_abbreviation'],[]])[2].append([r['game_id'],a,i(r['minutes']),i(r['points']),i(r['rebounds']),i(r['assists']),i(r['field_goals_attempted'])])
json.dump(out,open(B+'box.json','w'))
