"""Prop leans for tonight: which players should land above or below their projection, stat by stat (research/stat-leans).
python3 -I tonight.py DATA RAW   as scripts/nba-totals/tonight.py. Writes DATA/tracker/nba-stat-leans.json: tonight's players, last week's strong leans and the running record.
Nothing here is fitted: every weight and cutoff was set on 2018-19 to 2023-24."""
import sys,os,json,importlib.util
from datetime import datetime,timezone,timedelta
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
import numpy as np,pandas as pd
import core,nb,who_feats
def _load(name,*path):
    s=importlib.util.spec_from_file_location(name,os.path.join(HERE,'..',*path));m=importlib.util.module_from_spec(s);s.loader.exec_module(m);return m
king=_load('king_tonight','king-leans','tonight.py');read=king.avail.read;stamp=king.stamp
START='2026-12-29'
# Reasons in plain words: (when it lifts him, when it holds him down). None is not worth saying.
WHY={'regulars out tonight':'Regulars Out','little extra room: regulars available':'Full Squad','regulars back after missing time':'Regulars Back','just back from own absence or new team':'Just Back or New Team',
 'opponent gives up a lot of this':'Soft Matchup','opponent gives up little of this':'Tough Matchup','opponent regulars out':'Opponent Shorthanded','spread and total favor it':'Spread and Total Help','spread and total hurt it':'Spread and Total Hurt',
 'rest or schedule helps':'Rest Helps','tired legs or altitude':'Tired Legs or Altitude','beating own projection lately':'Running Above Projection','below own projection lately':'Running Below Projection',
 'minutes likely above projection':'Minutes Due to Rise','minutes likely below projection':'Minutes Due to Drop',
 'how many regulars play beside him':('Few Regulars Beside Him','Full Squad'),'regulars coming back':(None,'Regulars Back'),'regulars out':('Regulars Out',None),'opponent regulars out':('Opponent Shorthanded',None),
 'opponent allows more or less':('Soft Matchup','Tough Matchup'),'spread':('Spread and Total Help','Spread and Total Hurt'),'game total':('Spread and Total Help','Spread and Total Hurt'),'starting role changed':('Bigger Role Lately','Smaller Role Lately'),
 'minutes pattern':('Minutes Due to Rise','Minutes Due to Drop'),'last season rate':('Better Last Season','Worse Last Season'),'own season and recent form':('Running Above Projection','Running Below Projection')}
def reasons(parts,boost):
    """Up to three labels that point the same way as the lean, biggest first."""
    size={}
    for label,v in parts:
        w=WHY.get(str(label));w=w[0 if v>0 else 1] if isinstance(w,tuple) else w
        if w and v*boost>0:size[w]=size.get(w,0)+abs(v)
    return [w for w,v in sorted(size.items(),key=lambda x:-x[1])[:3] if v>=.02]
def lean(s,boost,base):
    if s not in core.CUTS:return 0
    a,b,least=core.CUTS[s];n=0 if base<least or abs(boost)<a else 2 if b and abs(boost)>=b else 1;return n if boost>0 else -n
def players(r,why,date,games):
    out=[]
    for i,p in zip(r.index,r.to_dict('records')):
        if p['date']!=date or str(p['game_id']) not in games:continue
        s={k:[round(p['base_'+k],2),round(p['x_'+k],3),lean(k,p['x_'+k],p['base_'+k]),p['line_'+k],reasons(why[k][i],p['x_'+k])]for k in core.STATS if k!='sb'}
        out.append(dict(id=str(p['athlete_id']),name=p['athlete_display_name'],team=p['team'],opp=p['opp'],game=str(p['game_id']),pos=p['g'],min=round(p['proj_min'],1),s=s))
    return out
RUNG=dict(pts=range(5,45,5),reb=range(4,17,2),ast=range(2,15,2),tpm=range(1,8),pra=range(10,65,5))
def safest(r,date,games,n=10):
    """The night's likeliest Overs among players leaning up, each at the highest ordinary rung (10+, 15+ ...) with a 75% chance, one a player: [id, stat, line, chance, game].
    On 367 later nights they were said to hit 90.3% and hit 90.3% (research/stat-leans/ladder_legs.py)."""
    x=r[(r.date==date)&r.game_id.astype(str).isin(games)];L=[]
    for k,rungs in RUNG.items():
        a,_,least=core.CUTS[k]
        for i,g,b,e in zip(x.athlete_id,x.game_id,x['base_'+k],x['x_'+k]):
            if e<a or b<least:continue
            m=np.array([b*np.exp(e)]);c=[float(nb.sf(np.array([l-.5]),m,core.bar.size(k,m))[0]) for l in rungs];ok=[j for j,v in enumerate(c) if v>=.75]
            if ok:L.append([str(i),k,rungs[ok[-1]]-.5,round(c[ok[-1]],4),str(g)])
    out={}
    for l in sorted(L,key=lambda l:-l[3]):out.setdefault(l[0],l)
    return list(out.values())[:n]
def tickets_order(legs,n=10):
    return sorted(legs,key=lambda l:-l[3])[:n]
def tickets(legs,sizes=(3,5)):
    """The likeliest legs from different games."""
    apart=list({l[4]:l for l in reversed(legs)}.values())[::-1];apart.sort(key=lambda l:-l[3]);return {str(k):apart[:k] for k in sizes if len(apart)>=k}
def settle(day,box):
    """Every lean of a finished night against the middle line of his projection. A player who did not play does not count."""
    n=box.drop_duplicates('athlete_id').set_index('athlete_id');n=n[pd.to_numeric(n.minutes,errors='coerce').fillna(0)>0];got={k:pd.to_numeric(n[core.bar.BOX[k]],errors='coerce').fillna(0) for k in core.bar.SIX}
    for c,v in core.bar.COMBO.items():got[c]=sum(got[k] for k in v)
    tally={};strong=[]
    for p in day['players']:
        if p['id'] not in n.index:continue
        for k,(base,boost,ln,line,*_) in p['s'].items():
            x=float(got[k][p['id']]);over=x>line;c=tally.setdefault(k,{}).setdefault(str(ln),[0,0]);c[0]+=1;c[1]+=int(over if ln>=0 else not over)
            if abs(ln)==2:strong.append([p['name'],p['team'],k,ln,line,int(x),round(abs(boost),3)])
    hit=lambda l:int(l[0] in n.index and float(got[l[1]][l[0]])>l[2]);safe=[l for l in day.get('safe',[]) if l[0] in n.index]
    day['legs']=dict(five=[len(safe[:5]),sum(map(hit,safe[:5])),round(sum(l[3] for l in safe[:5]),3)],ten=[len(safe),sum(map(hit,safe)),round(sum(l[3] for l in safe),3)],tickets={k:int(all(map(hit,t))) for k,t in tickets(day.get('safe',[])).items() if all(l[0] in n.index for l in t)})
    strong.sort(key=lambda x:-x[6]);day['tally']=tally;day['strong']=[x[:6] for x in strong[:40]];day.pop('safe',None);del day['players']
def record(days):
    r={}
    for d in days:
        for s,t in d['tally'].items():
            for k,(n,h) in t.items():c=r.setdefault(s,{}).setdefault(k,[0,0]);c[0]+=n;c[1]+=h
    return r
def legs(days):
    r=dict(five=[0,0,0.],ten=[0,0,0.],tickets={})
    for d in days:
        for k in('five','ten'):r[k]=[round(a+b,3) for a,b in zip(r[k],d['legs'][k])]
        for k,h in d['legs']['tickets'].items():c=r['tickets'].setdefault(k,[0,0]);c[0]+=1;c[1]+=h
    return r
def main(data,raw,now=None):
    now=now or datetime.now(timezone.utc);store=data+'/tracker/nba-stat-leans.json';file=read(store,{'days':{}})
    hist=[r for r in read(data+'/nba-trends-games.json') if r[5] is not None and r[8] is not None and r[7] is not None]
    tip=lambda g:datetime.fromisoformat(g['tip'].replace('Z','+00:00'));night=(read(data+'/nba-trends.json').get('tonight') or {}).get('games',[]);todays=[g for g in night if g.get('tot') and g.get('sp') is not None and tip(g)>now]
    et=now-timedelta(hours=5);season=max([g['season'] for g in night],default=et.year+(et.month>=9))
    B=pd.concat([pd.read_csv(f'{raw}/box-{y}.csv',dtype=str,usecols=king.avail.KEEP+['season_type']) for y in(season-1,season)]);B=B[(B.season_type=='2')&B.athlete_id.notna()].drop(columns='season_type')
    for d,x in file['days'].items():
        n=B[B.game_date==d]
        if 'players' in x and len(n) and (set(x['games'])<=set(n.game_id) or d<(et-timedelta(days=3)).strftime('%Y-%m-%d')):settle(x,n)
    if todays:
        ids={str(g['id']) for g in todays};cols='game_id season date home away home_score away_score home_spread_close total_close'.split()
        G=pd.DataFrame([r[:9] for r in hist if r[0] not in ids and r[1]>=season-1]+[[str(g['id']),g['season'],g['date'],g['h'],g['a'],None,None,g['sp'],g['tot']] for g in todays],columns=cols)
        for c in cols[5:]:G[c]=pd.to_numeric(G[c])
        on=king.tonights(B,season,todays,read(data+'/live/injuries-nba.json',{})).drop(columns=['tonight','game_date_time'])
        for c in core.bar.BOX.values():on[c]='0'
        names=B.drop_duplicates('athlete_id',keep='last').set_index('athlete_id').athlete_display_name;r,why=core.judge(pd.concat([B[~B.game_id.isin(ids)],on],ignore_index=True),G)
        for d in sorted({g['date'] for g in todays}):
            day=file['days'].setdefault(d,{'games':[],'players':[]})
            if 'players' not in day:continue
            live={str(g['id']) for g in todays if g['date']==d};day['players']=sorted([p for p in day['players'] if p['game'] not in live]+players(r,why,d,live),key=lambda p:-p['s']['pra'][0]*2.718281828**p['s']['pra'][1])
            old=[l for l in day.get('safe',[]) if l[4] not in live];day['safe']=tickets_order(old+safest(r,d,live))
            day['games']=sorted(set(day['games'])|{str(g['id']) for g in night if g['date']==d});day['at']=stamp(now);news=day.setdefault('news',{})
            for (g,t),(out,back) in who_feats.TEAMS.items():
                if str(g) in live:news[t]=dict(out=[names.get(str(a),'') for a,m,_ in sorted(out,key=lambda x:-x[1])],back=[names.get(str(a),'') for a,m in sorted(back,key=lambda x:-x[1])])
    done={d:x for d,x in file['days'].items() if d>=START and 'tally' in x}
    for d in sorted(done)[:-7]:done[d].pop('strong',None)
    file.update(updated=stamp(now),since=START,cuts={k:list(v) for k,v in core.CUTS.items()},curve={k:[v['c0'],v['c1']] for k,v in core.bar.PAR.items()},nights=len(done),record=record(done.values()),legs=legs(done.values()))
    json.dump(file,open(store+'.tmp','w'),separators=(',',':'),default=float);os.replace(store+'.tmp',store)
    print(f"Prop leans: {len(todays)} games ahead, {len(done)} nights settled.")
if __name__=='__main__':main(sys.argv[1],sys.argv[2])
