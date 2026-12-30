// Checks how fresh every published feed is after a refresh run. The refresh steps keep deploying the last good data when a
// source fails, so without this a dead feed could go unnoticed for days. Writes site/data/health.json, prints a summary,
// and exits 0 either way; the workflow turns problems into a GitHub issue (and closes it once everything is fresh again).
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { nbaGaps, nflGaps } from '../site/forecast-gaps.mjs';
import { dayOf as dateKey } from '../site/pick-core.mjs';
import { teamKey } from '../site/bet-links.mjs';
import { kickoff } from '../site/nfl-availability.mjs';
import { activeStates, lineupLead } from './freshness-policy.mjs';

const data=fileURLToPath(new URL('../site/data/',import.meta.url));
const read=p=>readFile(join(data,p),'utf8').then(JSON.parse).catch(()=>null);
const hours=iso=>iso?(Date.now()-Date.parse(iso))/3600000:Infinity;
const age=h=>!Number.isFinite(h)?'never':h<2?Math.round(h*60)+' min':h<48?Math.round(h)+' h':Math.round(h/24)+' days';

// Count only unresolved records from confirmed finals. Give each source time to publish stats.
// `after`: hours before an unresolved record counts. NBA legs on players who sat out are voided a day after the game.
export function confirmedBacklog(rows,confirmed,now=Date.now(),after=8){
  const old=rows.filter(row=>{
    const age=now-Date.parse(row.start||row.tip);
    return confirmed(row)&&age>=after*3600000&&age<7*86400000;
  });
  // Older than a week, the hourly retry has given up on them: 1,430 NBA legs sat unresolved this way until December 28.
  const stuck=rows.filter(row=>now-Date.parse(row.start||row.tip)>=7*86400000);
  return {count:old.length,games:new Set(old.map(row=>row.game)).size,stuck:stuck.length,...(after===8?{}:{after})};
}

// Games close to starting that still have no forecast. The NBA lab publishes most days after its 13:07 UTC run, so an NBA
// game counts only from 14:00 UTC on its Eastern day. The key names the day or week, so each new gap sends one alert.
export function forecastProblems({nba,nfl,nbaSlates={},nflSchedule}={},now=Date.now()){
  const near=g=>!g.started&&Date.parse(g.iso)>now&&Date.parse(g.iso)-now<=12*3600000, out=[];
  const add=(key,name,games)=>{if(games.length)out.push({key,text:`${name}: no forecast for ${games.length} game${games.length===1?'':'s'} starting within 12 h (${games.map(g=>g.a+' @ '+g.h).join(', ')})`});};
  for(const [day,slate] of Object.entries(nbaSlates))if(now>=Date.parse(day+'T14:00:00Z'))
    add('forecast:nba '+day,'NBA forecasts '+day,(nbaGaps(nba||{days:{}},slate,day,now)?.missing||[]).filter(near));
  out.push(...nflScheduleProblem(nflSchedule,now));
  const week=nflGaps(nfl||{games:[]},nflSchedule,now);
  add('forecast:nfl week '+week?.week,'NFL forecasts Week '+week?.week,(week?.missing||[]).filter(near));
  return out;
}

// The NFL plays every week from September to the conference championships, then has two weeks before the Super Bowl. A schedule
// with nothing ahead means the feed stopped (or left out the playoffs), and every NFL page would look finished.
export function nflScheduleProblem(schedule,now=Date.now()){
  const day=dateKey(new Date(now)).slice(5);
  if(!Array.isArray(schedule)||!(day>='09-01'||day<='02-15'))return [];
  const starts=schedule.map(g=>Date.parse(kickoff(g.date,g.time))), last=Math.max(...starts.filter(t=>t<=now));
  return starts.some(t=>t>now&&t-now<=15*86400000)||now-last<36*3600000?[]:
    [{key:'nfl:schedule',text:'NFL schedule: no game is listed in the next 15 days'}];
}

// The Discord alerts run in a loop from 9 AM ET until an hour before the last NBA start. Nothing else would notice if it stopped or
// if Discord refused its messages (that run is marked failed).
export function alertLoopProblems(runs,slate,now=Date.now()){
  if(!Array.isArray(runs)||!Array.isArray(slate))return [];
  const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(now));
  if(hour<10||!slate.some(g=>Date.parse(g.iso)-now>90*60000))return [];
  const last=runs.find(r=>r.status==='completed'&&['success','failure','timed_out'].includes(r.conclusion)), out=[];
  if(!runs.some(r=>activeStates.has(r.status)))out.push({key:'alerts:loop',text:'Discord Book Lag alerts are not running, and games are still ahead today'});
  if(last&&last.conclusion!=='success'&&now-Date.parse(last.updated_at)<12*3600000)out.push({key:'alerts:failed',text:'The last finished Discord alert run failed'});
  return out;
}

// Feeds nothing else watches. [file, field holding its time, name, limit in hours, extra test]
const inSeason=(from,to)=>now=>{const m=dateKey(new Date(now)).slice(5);return from<=to?m>=from&&m<=to:m>=from||m<=to;};
export const watched=[
  ['best-bets.json','updated','Best Bets',3],['nfl-prop-pattern.json','updated','NFL Prop Pattern',3,inSeason('09-05','02-15')],
  ['nfl-teasers.json','updated','Teaser Finder',3,inSeason('09-05','02-15')],['quote-book.json','updated','Parlay price book',3],
  ['book-lag.json','updated','Book Lag',3],['book-lag-more.json','updated','Book Lag, added bets',4],['price-finder.json','updated','Price Finder',4],['best-estimate.json','updated','Best estimate',3],
  // Each sport has its own time: when the odds provider's daily requests run low, one can stop while the file still looks new.
  ['price-finder.json',x=>x?.nba?.updated,'Price Finder NBA prices',6,inSeason('10-22','06-20')],['price-finder.json',x=>x?.nfl?.updated,'Price Finder NFL prices',6,inSeason('09-05','02-15')],
  ['best-estimate.json',x=>x?.read?.nba??x?.updated,'Best estimate NBA prices',6,inSeason('10-22','06-20')],['best-estimate.json',x=>x?.read?.nfl??x?.updated,'Best estimate NFL prices',6,inSeason('09-05','02-15')],
 
  ['nfl-book-lag.json','updated','NFL Book Lag',3,inSeason('09-05','02-15')],['evidence.json','updated','Evidence levels',3],
  ['nfl-milestones.json','updated','NFL milestones',6,inSeason('09-15','01-10')],['nfl-trends.json','updated','NFL trends',6,inSeason('09-05','02-15')],['nba-trends.json','updated','NBA trends',6,inSeason('10-20','06-20')],
  ['college/fbs-ensemble.json','updated','FBS forecasts',6,inSeason('08-28','01-20')],
  ['cbb-model.json',x=>x?.torvik?.fetched,'CBB ratings source',36,inSeason('11-06','04-06')],
  ['nhl-model.json',x=>x?.state?.through&&x.state.through+'T12:00:00Z','NHL model state',120,inSeason('10-12','06-10')],
  ['yard/summary.json','generated_at','GOING YARD board',30,inSeason('03-28','10-25')],
  ['alert-checks.json','updated','Alert season data',4],['alert-record.json','updated','Alert record',4],['ev-record.json','updated','Strong +EV record',4],
  ['auto-tickets.json','updated','Auto tickets',36,inSeason('10-22','04-12')],['tracker/jackpot-record.json','updated','Jackpot and Research Log records',4],
  ['tracker/nba-closing-lines.json','updated','NBA closing lines',30,inSeason('10-22','06-20')],['tracker/nba-game-markets.json','updated','NBA game market record',30,inSeason('10-22','06-20')],
  ['tracker/nba-winners.json','updated','NBA winner forecast',6,inSeason('10-28','04-12')],
  ['tracker/nba-totals.json','updated','NBA over/under leans',6,inSeason('10-28','04-12')],
  ['tracker/nba-stat-leans.json','updated','Prop leans',6,inSeason('10-28','04-12')],
  ['tracker/nba-leans.json','updated','King of the Court leans',6,inSeason('10-28','04-12')],
  ['tracker/nba-king-calls.json','updated','King of the Court calls',6,inSeason('10-28','04-12')],
  ['tracker/nba-night-review.json','updated','King of the Court night review',6,inSeason('10-28','04-12')],
  ['models/nba.json','generated_at','NBA model feed',36,inSeason('10-22','06-20')],['models/nfl.json','generated_at','NFL model feed',36,inSeason('09-05','02-15')]];

// The live Worker: the NBA Live file during games, and the bet links at any time a game is ahead or on.
export function liveWorkerProblems({nbaLive,links},slate,now=Date.now()){
  const out=[], games=Array.isArray(slate)?slate:[], on=games.filter(g=>['LIVE','CRIT'].includes(g.status)||g.status==='FUT'&&now-Date.parse(g.iso)>10*60000&&now-Date.parse(g.iso)<3*3600000);
  const minutes=iso=>(now-Date.parse(iso))/60000;
  if(on.length&&!(minutes(nbaLive?.updated)<=5))out.push({key:'nba-live',text:'NBA Live: '+(nbaLive?.updated?'last updated '+Math.round(minutes(nbaLive.updated))+' min ago':'no update found')+' with games on (limit 5 min)'});
  const old=(links||[]).filter(x=>x&&!(minutes(x.at)<=60));
  if(old.length)out.push({key:'bet-links',text:`Bet links: the prices for ${old.map(x=>x.game).join(', ')} were last checked over 60 min ago`});
  return out;
}

// An advancing tracker timestamp does not prove that finished games are being graded.
export function healthProblems({live,archive,college,ufc,tracker,parlays,nflParlays,firstBasket,tdBoard,forecasts,feeds,saved,capture,alertRuns,nbaToday,worker},now=Date.now()){
  const h=iso=>{
    const elapsed=now-Date.parse(iso);
    return Number.isFinite(elapsed)&&elapsed>=-120000?Math.max(0,elapsed)/3600000:Infinity;
  }, problems=[];
  const stale=(name,iso,limit)=>{const x=h(iso);if(!(x<=limit))problems.push({key:name,text:`${name}: ${Number.isFinite(x)?'last updated '+age(x)+' ago':'no update found'} (limit ${limit} h)`});};
  stale('Live slates, injuries and prices',live?.updated,3);
  // Projected NHL lineups go up on game day, so none before three hours to the first puck drop is normal.
  const early=Date.parse(live?.nhl?.firstStart)-now>lineupLead;
  for(const m of (live?.missing||[]).filter(m=>!(early&&m.startsWith('nhl lineups'))))problems.push({key:'live:'+m.replace(/ \(.*$/,'').replace(/ \d{4}-\d\d-\d\d$/,''),text:`Live snapshot is missing ${m}`});
  stale('Season archives (NFL, NBA, NHL)',archive?.updated,30);
  for(const s of ['cbb','cwb','fbs'])stale(`College ${s.toUpperCase()} feed`,college?.[s]?.available===false?null:college?.[s]?.updated,3);
  if(ufc!==undefined)stale('UFC card feed',ufc?.updated,3);
  stale('Pick tracker',tracker?.updated,3);
  stale('NBA parlay leg tracker',parlays?.updated,3);
  if(nflParlays!==undefined)stale('NFL parlay leg tracker',nflParlays?.updated,3);
  if(firstBasket!==undefined)stale('First basket log',firstBasket?.updated,3);
  if(tdBoard!==undefined)stale('TD Board log',tdBoard?.updated,3);
  for(const [label,index,minimum] of [['Pick tracker',tracker,5],['NBA parlay leg tracker',parlays,5],['NFL parlay leg tracker',nflParlays,5],['TD Board log',tdBoard,1]]){
    const backlog=index?.gradingBacklog;
    if(backlog?.count>=minimum)problems.push({key:'grading:'+label,
      text:label+': '+backlog.count+' unresolved records across '+backlog.games+' confirmed final games started at least '+(backlog.after??8)+' hours ago'});
  }
  for(const [label,index] of [['Pick tracker',tracker],['NBA parlay leg tracker',parlays],['NFL parlay leg tracker',nflParlays]])
    if(index?.gradingBacklog?.stuck>=50)problems.push({key:'stuck:'+label,text:label+': '+index.gradingBacklog.stuck+' records from more than a week ago never got a result'});
  if(forecasts)problems.push(...forecastProblems(forecasts,now));
  for(const [file,field,name,limit,applies] of feeds?watched:[])if(!applies||applies(now))stale(name,typeof field==='function'?field(feeds[file]):feeds[file]?.[field],limit);
  // The lab server's prop capture reports to the prop-archive branch every 30 minutes. No report yet means it is not installed.
  if(capture){
    stale('Lab server prop capture',capture.written,1.5);
    for(const text of capture.problems||[])problems.push({key:'capture:'+text.replace(/[\d.]+/g,'#'),text:'Lab server prop capture: '+text});
  }
  // A pick tool that failed in the last run (scripts/pick-capture.mjs). Its recorded picks were kept, but no new ones were added.
  for(const p of tracker?.capture?.problems||[])problems.push({key:'picks:'+p.key,text:'Pick tracker: '+p.text});
  problems.push(...alertLoopProblems(alertRuns,nbaToday,now));
  if(worker)problems.push(...liveWorkerProblems(worker,nbaToday,now));
  if(saved&&saved!=='success')problems.push({key:'tracker:save',text:'The pick record was not saved this run. The site still shows it, but the next run starts from the last saved copy'});
  return problems;
}

// When each problem started, carried over from the last published report.
export function withStart(problems,previous,now=Date.now()){
  const before=new Map((previous?.items||[]).map(p=>[p.key,p.since])), seen=new Set();
  return problems.filter(p=>!seen.has(p.key)&&seen.add(p.key)).map(p=>({...p,since:before.get(p.key)||new Date(now).toISOString()}));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [live,archive,college,ufc,tracker,parlays,nflParlays,firstBasket,tdBoard]=await Promise.all(['live/manifest.json','archive.json','college/summary.json','fights/summary.json',
    'tracker/index.json','tracker/parlay-legs-index.json','tracker/nfl-parlay-legs-index.json','tracker/first-basket-index.json','tracker/td-board-index.json'].map(read));
  const days=[0,1].map(n=>dateKey(new Date(Date.now()+n*86400000)));
  const [nba,nfl,nflSchedule,...slates]=await Promise.all(['models/nba.json','models/nfl.json','nfl-schedule.json',...days.map(d=>'live/slate-nba-'+d+'.json')].map(read));
  const forecasts={nba,nfl,nflSchedule,nbaSlates:Object.fromEntries(days.map((d,i)=>[d,slates[i]]))};
  const feeds=Object.fromEntries(await Promise.all(watched.map(async ([file])=>[file,await read(file)])));
  const capture=await fetch('https://raw.githubusercontent.com/daboli69/GOING/prop-archive/health.json',{signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
  const alertRuns=await fetch('https://api.github.com/repos/daboli69/going/actions/workflows/book-lag-alerts.yml/runs?per_page=10',{signal:AbortSignal.timeout(8000),
    headers:{accept:'application/vnd.github+json','user-agent':'going-health',...(process.env.GH_TOKEN?{authorization:'Bearer '+process.env.GH_TOKEN}:{})}}).then(r=>r.ok?r.json():null).then(x=>x?.workflow_runs).catch(()=>null);
  // The next NBA game that has not started stands for the bet links.
  const next=(slates[0]||[]).filter(g=>g.status==='FUT'&&Date.parse(g.iso)-Date.now()<6*3600000&&Date.parse(g.iso)>Date.now()).slice(0,1);
  const ask=(path,init)=>fetch('https://live.goingplaybook.com'+path,{signal:AbortSignal.timeout(8000),...init}).then(r=>r.ok?r.json():null).catch(()=>null);
  const [nbaLive,found]=await Promise.all([ask('/nba'),next.length?ask('/bets',{method:'POST',body:JSON.stringify(next.map(g=>({s:'nba',main:true,d:null,g:teamKey('nba',g.a)+'@'+teamKey('nba',g.h)})))}):null]);
  const worker={nbaLive,links:next.map((g,i)=>({game:g.a+' @ '+g.h,at:found?.[i]?.at}))};
  const problems=healthProblems({worker,alertRuns,nbaToday:slates[0],live,archive,college,ufc,tracker,parlays,nflParlays,firstBasket,tdBoard,forecasts,feeds,capture,saved:process.env.TRACKER_SAVE});
  const previous=await fetch('https://goingplaybook.com/data/health.json?t='+Date.now(),{signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
  await writeFile(join(data,'health.json'),JSON.stringify({checked:new Date().toISOString(),problems:problems.map(p=>p.text),keys:problems.map(p=>p.key),items:withStart(problems,previous)}));
  console.log(problems.length?'Feed problems:\n- '+problems.map(p=>p.text).join('\n- '):'All feeds are fresh.');
  for(const [name,iso] of [['live',live?.updated],['archives',archive?.updated],['college',college?.cbb?.updated],['tracker',tracker?.updated]])
    console.log(`  ${name}: ${age(hours(iso))} old`);
}
