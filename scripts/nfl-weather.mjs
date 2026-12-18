// GOING LONG Weather: this week's kickoff forecasts, the tested weather effects for each game, and the forward test of
// the rain-forecast Under (research/nfl-weather/PREREG.md). Runs each deploy after the pick record is restored.
//   node scripts/nfl-weather.mjs [--csv path/to/games.csv] [--now ISO]
// Each outdoor game keeps two forecast snapshots: the last one taken at least 6 hours before kickoff (the one the rule is
// graded on, as in the study) and the last one before kickoff. Snapshots freeze at kickoff; final scores grade the Under
// at the total and price saved with the 6-hour snapshot.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {nflWeather} from './weather.mjs';
import {kickoff} from '../site/nfl-availability.mjs';
import {parseCsv} from '../site/nfl-trends-core.mjs';
import {weatherConditions,rainUnder,teamTotalShift,totalPlay} from '../site/nfl-weather.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=join(root,'site','data'), tracker=join(data,'tracker');
const SOURCE='https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
const FIRST='2026_15';
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(path,value){await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);}
const num=x=>x===''||x==null?null:+x;

async function csv(){
  if(arg('--csv'))return readFile(arg('--csv'),'utf8');
  const cached=join(root,'.cache','nfl-trends-games.csv');
  const local=await readFile(cached,'utf8').catch(()=>null);
  if(local?.startsWith('game_id,'))return local;
  const r=await fetch(SOURCE,{signal:AbortSignal.timeout(45000)});
  if(!r.ok)throw new Error('games.csv HTTP '+r.status);
  return r.text();
}

// Grades the rain-forecast Under (the tested rule) or, with play, the snapshot's total play on its side.
export function gradeUnder(entry,game,play=false){
  const side=play?entry?.early?.play?.side:entry?.early?.rule?'Under':null;
  if(!side||game.hs==null||game.as==null||entry.early.total==null)return null;
  const diff=game.hs+game.as-entry.early.total, odds=(side==='Under'?entry.early.under:entry.early.over)??-110;
  const result=(side==='Under'?diff<0:diff>0)?'win':diff===0?'push':'loss';
  return {result,diff,units:result==='win'?(odds<0?100/-odds:odds/100):result==='loss'?-1:0};
}

export function record(entries){
  const graded=entries.filter(e=>e.graded);
  const w=graded.filter(e=>e.graded.result==='win').length, l=graded.filter(e=>e.graded.result==='loss').length;
  const units=graded.reduce((a,e)=>a+e.graded.units,0);
  return {graded:graded.length,wins:w,losses:l,pushes:graded.length-w-l,units:+units.toFixed(2),
    roi:graded.length?+(units/graded.length).toFixed(3):null,pending:entries.filter(e=>e.early?.rule&&!e.graded).length};
}

// The nflverse weather bucket (outdoor games since 2015) matching this forecast: 15+ mph wind, 10-14 mph, or freezing.
export function fieldBucket(field,w){
  if(!field||!w||w.roof==='dome'||w.roof==='retractable')return null;
  const wind=w.windAvg??w.wind, temp=w.low??w.temp;
  const key=wind>=15?'wind15':wind>=10?'wind10':temp!=null&&temp<=32?'freezing':null;
  const b=key&&field[key];
  return b?{key,label:b.label,n:b.n,overs:b.ou[0],unders:b.ou[1],pts:b.pts}:null;
}

export function snapshot(w,g,now){
  const conds=weatherConditions(w);
  const play=totalPlay(w);
  return {checked:new Date(now).toISOString(),weather:w,conditions:conds,rule:rainUnder(w),total:g.total,under:g.under,over:g.over,
    spread:g.spread,shift:teamTotalShift(w),play:play?{side:play.side,cond:play.cond,strength:play.strength,points:play.points}:null};
}

async function main(){
  const now=arg('--now')?Date.parse(arg('--now')):Date.now();
  const rows=parseCsv(await csv());
  const games=rows.filter(r=>+r.season>=2026).map(r=>({id:r.game_id,season:+r.season,week:+r.week,type:r.game_type,date:r.gameday,
    time:r.gametime,a:r.away_team,h:r.home_team,venue:r.stadium,roof:r.roof,total:num(r.total_line),under:num(r.under_odds),over:num(r.over_odds),
    spread:num(r.spread_line),
    as:num(r.away_score),hs:num(r.home_score)})).map(g=>({...g,iso:kickoff(g.date,g.time)}));
  await mkdir(tracker,{recursive:true});
  const logPath=join(tracker,'nfl-weather-log.json');
  const log=await readJson(logPath)||{version:1,games:{}};
  const upcoming=games.filter(g=>g.iso&&Date.parse(g.iso)>now&&Date.parse(g.iso)-now<8*86400000);
  const previous=Object.fromEntries(Object.entries(log.games).map(([id,e])=>[id,e.last?.weather]).filter(([,w])=>w));
  const forecasts=upcoming.length?await nflWeather(upcoming,{previous,now}).catch(e=>{console.warn('weather: '+e.message);return {};}):{};
  for(const g of upcoming){
    const w=forecasts[g.id];
    if(!w||g.id<FIRST&&!log.games[g.id])continue;
    const e=log.games[g.id]??={id:g.id,week:g.week,type:g.type,a:g.a,h:g.h,kick:g.iso};
    const snap=snapshot(w,g,now);
    e.last=snap;
    if(Date.parse(g.iso)-now>=6*3600000)e.early=snap;
  }
  const byId=new Map(games.map(g=>[g.id,g]));
  for(const e of Object.values(log.games)){
    const g=byId.get(e.id);
    if(g&&!e.graded)e.graded=gradeUnder(e,g);
    if(g&&!e.playGraded)e.playGraded=gradeUnder(e,g,true);
    if(g&&g.hs!=null)e.final={a:g.as,h:g.hs};
  }
  log.updated=new Date(now).toISOString();
  await save(logPath,log);
  const entries=Object.values(log.games);
  const nextWeek=upcoming.length?upcoming.reduce((a,g)=>g.iso<a.iso?g:a):null;
  const week=nextWeek?games.filter(g=>g.season===nextWeek.season&&g.week===nextWeek.week&&g.type===nextWeek.type):[];
  // GOING LONG Trends for these games (scripts/nfl-trends.mjs runs earlier in the deploy) and the weather buckets'
  // over/under records since 2015 (nflverse temperature and wind).
  const trendFeed=await readJson(join(data,'nfl-trends.json'));
  const trendGames=new Map((trendFeed?.slate?.games||[]).map(t=>[t.id,t]));
  // Records from the side being bet: Unders count the unders; a team's spread or moneyline trend counts its wins, and
  // a bet against the trend team counts its losses.
  const sideOf=t=>t.market==='ou'?(t.bet==='Under'?'l':'w'):String(t.bet||'').startsWith(t.team+' ')?'w':'l';
  const oriented=(t,r)=>{const k=sideOf(t);return {won:r[k],lost:r[k==='w'?'l':'w']};};
  const slimTrend=t=>({team:t.team,market:t.market,pick:t.pick,bet:t.bet,text:t.text,...oriented(t,t),
    recent:t.recent?{...oriented(t,t.recent),from:t.recentFrom}:null});
  const field=trendFeed?.field?.weather||null;
  const slate=week.map(g=>{
    const e=log.games[g.id];
    return {id:g.id,a:g.a,h:g.h,date:g.date,time:g.time,kick:g.iso,venue:g.venue,roof:g.roof,total:g.total,spread:g.spread,play:e?.last?.play||null,
      weather:e?.last?.weather||forecasts[g.id]||null,conditions:e?.last?.conditions||[],rule:!!e?.last?.rule,
      ruleAtSix:e?.early?e.early.rule:null,shift:e?.last?.shift||0,final:e?.final||null,graded:e?.graded||null,
      trends:(trendGames.get(g.id)?.trends||[]).map(slimTrend),field:fieldBucket(field,e?.last?.weather||forecasts[g.id])};
  });
  const out={updated:log.updated,week:nextWeek?{season:nextWeek.season,week:nextWeek.week,type:nextWeek.type}:null,slate,
    forward:{since:'Week 15, 2026',...record(entries.filter(e=>e.early?.rule)),
      games:entries.filter(e=>e.early?.rule).sort((a,b)=>b.kick.localeCompare(a.kick)).map(e=>({id:e.id,a:e.a,h:e.h,kick:e.kick,
        week:e.week,total:e.early.total,under:e.early.under,chance:e.early.weather?.maxRainChance??e.early.weather?.rainChance,
        final:e.final||null,graded:e.graded||null}))},
    // Every weather total play (rain Under, wind and cold Unders, snow Over), graded at the 6-hour total.
    plays:Object.fromEntries(['rain','wind20','cold20','snow'].map(c=>{
      const list=entries.filter(e=>e.early?.play?.cond===c);
      return [c,{...record(list.map(e=>({...e,graded:e.playGraded}))),games:list.sort((a,b)=>b.kick.localeCompare(a.kick)).map(e=>({id:e.id,a:e.a,h:e.h,
        week:e.week,side:e.early.play.side,total:e.early.total,final:e.final||null,graded:e.playGraded||null}))}];
    }))};
  await save(join(data,'nfl-weather.json'),out);
  // The study summary the page shows, written by research/nfl-weather/params.py.
  await writeFile(join(data,'nfl-weather-study.json'),await readFile(join(root,'scripts','data','nfl-weather-study.json'),'utf8'));
  console.log(`NFL weather: ${slate.length} games this week, ${slate.filter(g=>g.rule).length} rain-forecast Unders, `+
    `forward ${out.forward.wins}-${out.forward.losses}-${out.forward.pushes}`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
