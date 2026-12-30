// Pick tracker: capture every pick the site shows before games start, then grade it against final results.
// Runs after scripts/live.mjs in the hourly workflow. Reads site/data, writes site/data/tracker/.
//
// Prop picks are collected by rendering each tool with the dashboard's own code and reading the plays it
// offers (the same objects My Plays saves), so a tool is tracked exactly as it appears on the site.
// Model picks come from the published ensemble feeds. Grading reuses each sport's result function.
import {gradeLeg,lateVoid} from '../site/nfl-parlay-tracking.mjs';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { current as S } from '../site/ui.mjs';
import { routes, viewSetup } from '../site/config.mjs';
import { nflPage, nflResult } from '../site/nfl.mjs';
import { captureKey } from '../site/pick-core.mjs';
import { nbaCaptures, nbaResult } from '../site/nba-picks.mjs';
import { captureSummary, feedGaps, judgeCaptures, priceLost, runCapture, unchecked, withdrawn } from './pick-capture.mjs';
import { nhlPage, nhlResult, nhlPromoSnapshot, nhlEnsembleRows } from '../site/nhl.mjs';
import { outcome, leanOf, impliedProb, mlbStat } from '../site/track-core.mjs';
import { collegeSports, isCollege, collegePicks, collegeCaptureKey, collegeScheduleChange, collegeSettlement, isRetiredCollegePick } from '../site/college-core.mjs';
import { collegeResultRow, fetchCollegeResults } from './college-feeds.mjs';
import { boutScratched, fightPick, fightSettlement } from '../site/fights-core.mjs';
import { kickoff } from '../site/nfl-availability.mjs';
import { loadNflFinals,nflBoxGrade } from './nfl-finals.mjs';
import { loadNbaFinals } from './nba-finals.mjs';
import { loadNhlFinals,nhlFinalGrade } from './nhl-finals.mjs';
import { confirmedBacklog } from './health.mjs';
import { gradeLeg as nbaGrade } from '../site/nba-parlay-tracking.mjs';
import { loadTdContracts,neededTdContracts,tdGrade } from './nfl-td-settlement.mjs';
import {nhlTag,seasonFor} from '../site/season.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
// GOING_DATA points a run at another data folder; for testing only.
const data=process.env.GOING_DATA||join(root,'site','data'), out=join(data,'tracker');
// TRACK_NOW (ISO time) replays a capture as of that moment; for testing only.
const now=Date.parse(process.env.TRACK_NOW||'')||Date.now(), nowIso=new Date(now).toISOString();
const dayKey=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const today=dayKey(new Date(now));
const add=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(error=>{
  if(error.code!=='ENOENT')console.warn(`::warning::Pick tracker could not read ${name}: ${error.message}`);
  return null;
});

/* ---------- archives ---------- */
const archives={};
function archive(s,y){
  const k=s+y;
  if(!archives[k])archives[k]=(async()=>{
    if(s==='nfl'){const [x,schedule]=await Promise.all([read(`nfl-${y}.json`),read('nfl-schedule.json')]);return x&&{...x,schedule:schedule||[]};}
    if(s==='nba'){const [x,shots]=await Promise.all([read(`nba-${y}.json`),read(`nba-shots-${y}.json`)]);return x&&{...x,shots:shots||{}};}
    const t=nhlTag(y);const [x,shots,model]=await Promise.all([read(`nhl-${t}.json`),read(`nhl-shots-${t}.json`),read('nhl-model.json')]);return x&&{...x,shots:shots||{},model};
  })();
  return archives[k];
}

/* ---------- existing record ---------- */
const store=new Map();
await mkdir(out,{recursive:true});
for(const f of await readdir(out).catch(()=>[]))if(/^picks-\d{4}-\d\d\.json$/.test(f))
  for(const p of JSON.parse(await readFile(join(out,f),'utf8')))store.set(p.k,p);
const before=store.size;

/* ---------- capture ---------- */
// seen: records found by this run. scope: 'sport|game' where the feed is complete, so a line that is gone was withdrawn.
// unsure: 'sport|game|tool' where the tool did not work this run (scripts/pick-capture.mjs says when).
const seen=new Set(), scope=new Set(), unsure=new Map(), problems=[], toolLog={};
const manifest=await read('live/manifest.json');
const problem=(key,text)=>{problems.push({key,text});console.warn('::warning::Pick capture: '+text);};
function upsert(rec){
  const old=store.get(rec.k);
  if(old&&(old.result||Date.parse(old.start)<=now))return;
  if(seen.has(rec.k)){const cur=store.get(rec.k);Object.assign(cur.tools,rec.tools);return;}
  seen.add(rec.k);
  // Keep the first price and chance seen, so closing-line value can be measured against the last pregame capture.
  const first=old?.first??(old?{odds:old.odds??null,prob:Object.values(old.tools||{})[0]?.prob??null,at:old.at}:
    {odds:rec.odds??null,line:rec.line??null,prob:Object.values(rec.tools||{})[0]?.prob??null,at:nowIso});
  store.set(rec.k,{...rec,at:nowIso,first});
}
const kept=new Set();   // records left as they were, because an incomplete feed had no price for them
function record(sport,tool,play,games,check){
  const g=games.get(String(play.game));
  if(!g||play.line==null||play.id==null||Date.parse(g.start)<=now)return;
  const k=captureKey({...play,sport});
  if(kept.has(k))return;
  const meta={prob:play.prob??null,edge:play.edge??null,rating:play.rating&&play.rating!=='—'?play.rating:null};
  meta.lean=tool.endsWith('-best')?true:leanOf({...meta,odds:play.odds,proj:play.projection,avg:play.average,line:+play.line,side:play.side});
  const rec={k,sport,kind:'prop',date:play.date,game:String(play.game),a:g.a,h:g.h,start:g.start,id:String(play.id),player:String(play.title||'').split(' · ')[0],
    team:play.team,market:play.market,side:play.side||'Over',line:+play.line,odds:play.odds??null,provider:play.provider??null,
    proj:play.projection??null,avg:play.average??null,tools:{[tool]:meta}};
  const old=store.get(k);
  if(!seen.has(k)&&old&&!old.result){
    if(priceLost(old,rec,check.trusted)){seen.add(k);kept.add(k);return;}
    rec.tools={...rec.tools,...unchecked({...old,tools:Object.fromEntries(Object.entries(old.tools||{}).filter(([t])=>t!==tool))},check)};
  }
  upsert(rec);
}
// Run a slate's tools, then record what they found. Every tool runs before anything is recorded, so one that fails is known.
function capture(sport,label,{games,quotes,gaps},jobs){
  if(!games.size)return;
  const captures=jobs.map(runCapture), pending=[...store.values()].filter(p=>p.sport===sport&&p.kind==='prop'&&!p.result&&games.has(p.game));
  const judged=judgeCaptures(captures,{games,quotes,pending}), trusted=!gaps.length&&quotes.length>0;
  for(const x of judged.problems)problem(sport+' '+x.tool,label+': '+x.text);
  unsure.set(sport,new Set([...unsure.get(sport)||[],...judged.unsure]));
  if(trusted)for(const id of games.keys())scope.add(sport+'|'+id);
  if(gaps.length)console.warn(`Pick capture ${label}: incomplete, so no line counts as withdrawn (${gaps.join('; ')}).`);
  for(const c of captures)for(const play of c.picks)record(sport,c.tool,play,games,{trusted,unsure:judged.unsure});
  for(const x of captureSummary(captures,pending)){
    toolLog[label+' '+x.tool]={status:x.status,picks:x.picks};
    console.log(`Pick capture ${label} ${x.tool}: ${x.status}, ${x.picks} picks offered, ${x.before} recorded before.`);
  }
}
// One day of one sport: its slate for the pick tools, the games still to start, and what is missing from its feed.
async function openDay(s,d){
  const year=seasonFor(s,d),[arch,slate,odds,injuries,lineups]=await Promise.all([archive(s,year),read(`live/slate-${s}-${d}.json`),read(`live/odds-${s}-${d}.json`),
    read(`live/injuries-${s}.json`),s==='nhl'?read(`live/nhl-lineups-${d}.json`):null]);
  const needed={'the slate':slate,'the price file':odds,'the injury report':injuries,...(s==='nhl'?{'the GOING GOAL model file':arch?.model}:{})};
  const gaps=feedGaps(s,{manifest,needed,now});
  if(!slate){if(manifest)console.warn(`Pick capture ${s} ${d}: nothing captured (${gaps.join('; ')}).`);return null;}
  if(!slate.length)return null;
  if(!arch){if(odds?.length)problem(s+' archive',`${s} ${d}: the season archive is missing or unreadable, so no props were captured`);return null;}
  const games=new Map(slate.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now).map(g=>[String(g.id),{...g,start:g.iso}]));
  return {slate:{day:d,today,now,ice:year,data:arch,odds:odds||[],injuries:injuries||{},lineups:lineups||{},games:slate},games,quotes:odds||[],gaps};
}
// NFL and NHL still read their pages here; each moves to its own picks file next.
const unescape=s=>s.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const pages={nfl:nflPage,nhl:nhlPage};
function render(sport,id,title,f={},hash=''){
  const r=routes.find(x=>x.sport===sport&&x.id===id&&(!title||x.title===title));
  S.route=r;S.f={...viewSetup(r,hash),...f};S.sort=null;
  return [...pages[sport]().matchAll(/data-play="([^"]*)"/g)].map(m=>JSON.parse(unescape(m[1])));
}
const promos=await read('tracker/goal-promos.json')||{days:{}};let promosChanged=false;
const ensemble=await read('tracker/nhl-ensemble.json')||{games:{}};let ensembleChanged=false;
for(const d of [today,add(today,1)]){
  const nba=await openDay('nba',d);
  if(nba)capture('nba','nba '+d,nba,nbaCaptures(nba.slate));
  const nhl=await openDay('nhl',d), games=nhl?.games;
  if(nhl){
    Object.assign(S,nhl.slate,{game:nhl.slate.games[0]});
    capture('nhl','nhl '+d,nhl,[['Best Plays','nhl-best'],['Shots','nhl-shots'],['Goals','nhl-goals'],['Points','nhl-points'],['Saves','nhl-saves']]
      .map(([title,tool])=>({tool,markets:[title],run:()=>render('nhl','nhl-props',title)})));
  }
  // GOING GOAL promos: the day's Icebreaker, Hat Trick and Crease numbers, kept from the last run before the
  // first puck drop of the day, for the promo forward tests.
  // NHL Ensemble Forecasts: every pregame game, keeping the first and the latest pregame moneyline and chances.
  if(games?.size&&S.data?.model){
    try{
      for(const r of nhlEnsembleRows()){
        const g=r.g,id=String(g.id);if(!games.has(id))continue;
        const now_={at:nowIso,market:r.market,am:g.odds?.am??null,hm:g.odds?.hm??null,ensemble:+r.ensemble.toFixed(4),elo:+r.elo.toFixed(4),goal:+r.goal.toFixed(4)};
        const old=ensemble.games[id];
        ensemble.games[id]={date:d,a:g.a,h:g.h,start:g.iso,...now_,first:old?.first??now_};ensembleChanged=true;
      }
    }catch(e){console.warn('Could not log NHL ensemble: '+e.message);}
  }
  if(d===today&&games?.size&&S.data?.model&&S.games.every(g=>Date.parse(g.iso)>now)){
    try{promos.days[d]={at:nowIso,...nhlPromoSnapshot()};promosChanged=true;}catch(e){console.warn('Could not log NHL promos: '+e.message);}
  }
}
if(promosChanged)await writeFile(join(out,'goal-promos.json'),JSON.stringify(promos));
if(ensembleChanged)await writeFile(join(out,'nhl-ensemble.json'),JSON.stringify(ensemble));
{ // NFL: the week of the next unplayed game.
  const schedule=await read('nfl-schedule.json')||[];
  const next=schedule.filter(g=>g.sa==null&&g.date>=today).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))[0];
  const year=next?+next.id.slice(0,4):null, arch=year&&await archive('nfl',year);
  if(arch){
    const week=schedule.filter(g=>+g.id.slice(0,4)===year&&g.week===next.week).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
    const [odds,report,injuries,projections]=await Promise.all(['live/odds-nfl.json','live/nfl-availability.json',
      'live/injuries-nfl.json','live/nfl-projections.json'].map(read));
    Object.assign(S,{year,week:next.week,day:today,today,data:arch,odds:odds||[],injuries:report?.teams||injuries||{},games:week,
      nflAvailability:report,nflProjections:projections});
    const games=new Map(week.map(g=>[String(g.id),{...g,start:kickoff(g.date,g.time)}]).filter(([,g])=>Date.parse(g.start)>now));
    const gaps=feedGaps('nfl',{manifest,needed:{'the price file':odds,'the injury report':report?.teams||injuries},now});
    S.game=week[0];
    capture('nfl','nfl week '+next.week,{games,quotes:odds||[],gaps},[
      ...['Receiving','Rushing','Passing','Anytime TD','First TD'].map(view=>({tool:'nfl-best',view,markets:[view],run:()=>render('nfl','nfl-best',null,{view})})),
      ...week.filter(g=>games.has(String(g.id))).flatMap(g=>[
        ...[['Receiving','#receiving'],['Rushing','#rushing'],['Passing','#passing']].map(([view,hash])=>({tool:'nfl-props',view,games:[g.id],markets:[view],
          run:()=>{S.game=g;return render('nfl','nfl-props',view,{away:g.a,home:g.h},hash);}})),
        {tool:'nfl-td',games:[g.id],markets:['Anytime TD'],run:()=>{S.game=g;return render('nfl','td',null,{away:g.a,home:g.h});}}])]);
  }
}

/* ---------- model picks ---------- */
function modelPick(sport,tool,key,{game,date,a,h,start,pHome,odds}){
  if(pHome==null||Date.parse(start)<=now)return;
  const side=pHome>=.5?h:a,prob=pHome>=.5?pHome:1-pHome;
  upsert({k:['model',sport,game,key].join('|'),sport,kind:'model',date,game:String(game),a,h,start,id:key,player:null,team:side,
    market:'Winner',side,line:null,odds:odds?.[side]??null,provider:odds?.[side]!=null?'Market at forecast':null,proj:null,avg:null,tools:{[tool]:{prob,edge:null,rating:null,lean:true}}});
}
const nflFeed=await read('models/nfl.json');
for(const g of nflFeed?.games||[]){
  const fc=g.forecast;if(!fc?.champion)continue;
  const m=g.market?.at_forecast,odds=m?{[g.home_team]:m.home_moneyline,[g.away_team]:m.away_moneyline}:null;
  const base={game:g.game_id,date:dayKey(new Date(g.kickoff_utc)),a:g.away_team,h:g.home_team,start:g.kickoff_utc,odds};
  modelPick('nfl','nfl-model','champion',{...base,pHome:fc.champion.p_home});
  for(const x of fc.models||[])modelPick('nfl','nfl-model:'+x.label,x.key,{...base,pHome:x.p_home});
}
const nbaFeed=await read('models/nba.json');
// NBA model picks carry DraftKings' moneylines from the live slate (away 'am', home 'hm'), so they can be judged against the price.
// Only today and the next few days have a slate file; a pick keeps the first price it was seen with.
const nbaMoney=new Map();
for(const g of (await read('market-watch/nba.json'))?.games||[]){
  const b=g.books?.find(b=>/draft\s*kings/i.test(b.name)&&b.away&&b.home)??g.books?.find(b=>b.away&&b.home);
  if(b)nbaMoney.set(String(g.id),{away:b.away,home:b.home});
}
for(const d of Object.keys(nbaFeed?.days||{})){
  for(const g of await read('live/slate-nba-'+d+'.json')||[]){
    const am=Number(g.odds?.am),hm=Number(g.odds?.hm);
    if(Number.isFinite(am)&&Number.isFinite(hm)&&am&&hm)nbaMoney.set(String(g.id),{away:am,home:hm});
  }
}
for(const [d,rows] of Object.entries(nbaFeed?.days||{}))for(const r of rows){
  const m=nbaMoney.get(String(r.gid)),odds=m?{[r.away]:m.away,[r.home]:m.home}:null;
  const det=nbaFeed.games?.[r.gid],base={game:r.gid,date:d,a:r.away,h:r.home,start:r.tipoff_utc,odds};
  modelPick('nba','nba-model','combined',{...base,pHome:r.p_home});
  for(const x of det?.models||[])modelPick('nba','nba-model:'+x.name,x.name,{...base,pHome:x.p_home});
  // Two challengers registered December 22, 2026 (docs/handoff/PROGRESS.md): logged and graded, never shown as the forecast.
  const six=(det?.models||[]).map(x=>x.p_home).filter(Number.isFinite);
  if(six.length===6)modelPick('nba','nba-model:Average of six (challenger)','challenger-average',{...base,pHome:six.reduce((a,b)=>a+b,0)/6});
  const injury=(det?.sources||[]).find(x=>/injury report/i.test(x.name));
  if(injury)modelPick('nba','nba-model:Injury report (challenger)','challenger-injury',{...base,pHome:injury.p_home});
}

/* ---------- GOING YARD (hr-board) ---------- */
// Recorded picks: Heat 70+ and Top Plays to homer, high-confidence hits and H+R+RBI, and strikeout overs on the engine's line.
// Hits, H+R+RBI and strikeouts are also recorded whenever hr-board captured a price for them.
const yard=await read('yard/board.json'), yardOdds=await read('yard/odds.json')||{};
const yName=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function yardPick(tool,x,{market,line,prob=null,odds=null,proj=null,team,id,name,lean}){
  const g=(yard.games||[]).find(g=>g.game_pk===x.game_pk),start=g?.time||x.time;
  if(!start||Date.parse(start)<=now)return;
  const k=['mlb',yard.slate_date,x.game_pk,id,market,'Over'].join('|');
  const meta={prob,edge:prob!=null&&impliedProb(odds)!=null?prob-impliedProb(odds):null,rating:null,lean};
  upsert({k,sport:'mlb',kind:'prop',date:yard.slate_date,game:String(x.game_pk),a:g?.away,h:g?.home,start,id:String(id),player:name,team,market,side:'Over',line,
    odds,provider:odds!=null?'hr-board odds':null,proj,avg:null,tools:{[tool]:meta}});
  scope.add('mlb|'+x.game_pk);
}
if(yard?.players?.length&&!yard.fallback){
  const price=(bucket,name)=>yardOdds.props?.[bucket]?.[yName(name)];
  const hrPrice=name=>yardOdds.prices?.[yName(name)]?.best??null;
  for(const p of yard.players){
    const base={team:p.team,id:p.id,name:p.name};
    if((p.heat??0)>=70)yardPick('yard-heat70',p,{...base,market:'Home Run',line:.5,odds:hrPrice(p.name),lean:true});
    const ph=p.hit_gated?.p_hit,hp=price('hits',p.name);
    if(ph!=null&&(ph>=.65||hp?.line===.5))yardPick('yard-hits',p,{...base,market:'Hits',line:.5,prob:ph,odds:hp?.line===.5?hp.over_american??null:null,proj:p.hit_gated.xpa,lean:ph>=.65||leanOf({prob:ph,odds:hp?.over_american})});
    const pr=p.hrr_proj?.p_over15,rp=price('hrr',p.name);
    if(pr!=null&&(pr>=.5||rp?.line===1.5))yardPick('yard-hrr',p,{...base,market:'H+R+RBI',line:1.5,prob:pr,odds:rp?.line===1.5?rp.over_american??null:null,proj:p.hrr_proj.hrr,lean:pr>=.5||leanOf({prob:pr,odds:rp?.over_american})});
  }
  const byId=new Map(yard.players.map(p=>[p.id,p]));
  for(const t of yard.top_plays||[]){const p=byId.get(t.id);if(p)yardPick('yard-top',p,{team:p.team,id:p.id,name:p.name,market:'Home Run',line:.5,odds:hrPrice(p.name),lean:true});}
  for(const a of yard.pitcher_props||[]){
    const q=price('pk',a.name),line=q?.line??a.est_line_over;if(line==null)continue;
    const dist=a.kengine?.dist,prob=dist?Object.entries(dist).reduce((s,[k,v])=>s+(+k>line?v:0),0):null;
    yardPick('yard-ks',a,{team:a.team,id:a.id,name:a.name,market:'Strikeouts',line,prob,odds:q?.over_american??null,proj:a.kengine?.exp_k??a.est_ks,lean:leanOf({prob,odds:q?.over_american,proj:a.kengine?.exp_k,line,side:'Over'})});
  }
}

// A line that disappeared before its game started was not available to bet; drop it. That takes a complete feed and a working
// run of every tool that recorded it: a pick that was only missed stays.
let dropped=0, held=0;
for(const [k,p] of store)if(!p.result&&Date.parse(p.start)>now&&scope.has(p.sport+'|'+p.game)&&!seen.has(k)&&p.kind==='prop'){
  if(withdrawn(p,unsure.get(p.sport)||new Set())){store.delete(k);dropped++;}else held++;
}

/* ---------- college capture and grading ---------- */
const collegeResults=new Map(),collegeScope=new Set();
for(const sport of Object.keys(collegeSports)){
  const snapshot=await read('college/'+sport+'.json');
  if(!snapshot)continue;
  for(const result of snapshot.results)collegeResults.set(sport+'|'+result.id,result);
  for(const game of snapshot.games){
    const key=sport+'|'+game.id, result=collegeResultRow(game);
    if(!collegeResults.has(key))collegeResults.set(key,result);
    const checked=Date.parse(game.marketAt),start=Date.parse(game.start);
    // A stale or historical feed can still supply results, but cannot replace a pregame capture.
    if(game.status!=='scheduled'||!Number.isFinite(start)||start<=now||!Number.isFinite(checked)||checked>now||now-checked>90*60_000)continue;
    collegeScope.add(key);
    for(const pick of collegePicks(sport,game).filter(p=>!isRetiredCollegePick(p))){
      const capture=collegeCaptureKey(pick,store.get(pick.k),{...result,marketAt:game.marketAt});
      if(capture)upsert({...pick,k:capture});
    }
  }
}
for(const [k,p] of store){
  const key=p.sport+'|'+p.game;
  if(!p.result&&p.kind==='game'&&Date.parse(p.start)>now&&collegeScope.has(key)&&!seen.has(k)&&
    !collegeScheduleChange(p,collegeResults.get(key))){
    store.delete(k);dropped++;
  }
}
// Older unresolved games are retried once an hour, a different batch each time, so a stuck game cannot use up every lookup.
const oldCollege=new Date(now).getUTCMinutes()<15;
const missingCollege=[...store.values()].filter(p=>{
  const age=now-Date.parse(p.start);
  return !p.result&&isCollege(p.sport)&&age>=2*3600_000&&(age<7*86400_000||oldCollege)&&
    !collegeSettlement(p,collegeResults.get(p.sport+'|'+p.game));
});
const recentCollege=missingCollege.filter(p=>now-Date.parse(p.start)<7*86400_000),staleCollege=missingCollege.filter(p=>now-Date.parse(p.start)>=7*86400_000);
const turn=staleCollege.length?Math.floor(now/3600_000)*16%staleCollege.length:0;
const officialCollege=fetchCollegeResults([...recentCollege,...staleCollege.slice(turn),...staleCollege.slice(0,turn)]);

/* ---------- UFC capture and grading ---------- */
const fightBoard=await read('fights/board.json');
const fightResults=new Map((await read('fights/results.json')||[]).map(b=>[b.id,b]));
for(const card of fightBoard?.cards||[]){
  const checked=Date.parse(card.checked),start=Date.parse(card.start);
  // Freeze the entire card at its start because the feed gives segment times, not individual start times.
  if(card.status!=='scheduled'||!(start>now)||!(checked<=now&&now-checked<=90*60_000))continue;
  for(const bout of card.bouts){
    if(bout.status!=='scheduled')continue;
    const oddsTime=Date.parse(bout.market?.checked);
    const priced=oddsTime<=now&&now-oddsTime<=90*60_000;
    const source=priced?bout:{...bout,market:null};
    const forecasts=[bout.forecast,bout.baseline].filter((f,i,list)=>f&&list.findIndex(x=>x?.version===f.version)===i);
    for(const forecast of forecasts){
      const pick=fightPick(card,source,forecast);
      if(pick)upsert(pick);
    }
  }
}

/* ---------- grading ---------- */
const finals=new Map();
const fin=(s,id,a,h)=>{if(a!=null&&h!=null)finals.set(s+'|'+id,{a:+a,h:+h});};
for(const g of nflFeed?.games||[])if(g.final_score)fin('nfl',g.game_id,g.final_score.away,g.final_score.home);
const nflSchedule=await read('nfl-schedule.json')||[];
for(const g of nflSchedule)fin('nfl',g.id,g.sa,g.sh);
const needed=new Set([...store.values()].filter(p=>p.sport==='nfl'&&!p.result&&
  now-Date.parse(p.start)>=2.5*3600_000&&now-Date.parse(p.start)<=6*86400_000).map(p=>p.game));
const nflBoxes=await loadNflFinals(nflSchedule,needed);
for(const [id,box] of nflBoxes)fin('nfl',id,box.a,box.h);
for(const rows of Object.values(nbaFeed?.days||{}))for(const r of rows)if(r.completed)fin('nba',r.gid,r.away_score,r.home_score);
for(const f of await readdir(join(data,'live')).catch(()=>[])){
  const m=f.match(/^slate-(nba|nhl)-/);if(!m)continue;
  for(const g of await read('live/'+f)||[])if(['FINAL','OFF'].includes(g.status))fin(m[1],g.id,g.sa,g.sh);
}
const pendingNba=[...store.values()].filter(p=>p.sport==='nba'&&p.kind==='prop'&&!p.result&&
  finals.has('nba|'+p.game)&&now-Date.parse(p.start)<=7*86400_000);
const pendingNhl=[...store.values()].filter(p=>p.sport==='nhl'&&p.kind==='prop'&&!p.result&&
  finals.has('nhl|'+p.game)&&now-Date.parse(p.start)<=7*86400_000);
const [nbaBoxes,nhlBoxes,tdDone,collegeFallback]=await Promise.all([loadNbaFinals(new Set(pendingNba.map(p=>p.game))),
  loadNhlFinals(new Set(pendingNhl.map(p=>p.game))),loadTdContracts(nflSchedule,neededTdContracts(store.values(),now)),officialCollege]);
for(const [key,result] of collegeFallback)collegeResults.set(key,result);
const onPage=(arch,sport,result,p)=>{S.data=arch;S.route={sport};return result(p);};
const results={nfl:(arch,p)=>onPage(arch,'nfl',nflResult,p),nba:nbaResult,nhl:(arch,p)=>onPage(arch,'nhl',nhlResult,p)};
// MLB results come straight from the official box score.
const boxes=new Map();
function boxscore(pk){
  if(!boxes.has(pk))boxes.set(pk,fetch(`https://statsapi.mlb.com/api/v1/game/${pk}/boxscore`,{signal:AbortSignal.timeout(20000)}).then(r=>r.ok?r.json():null).catch(()=>null));
  return boxes.get(pk);
}
// An NFL player with no targets, carries or throws is missing from the play-by-play. The snap counts say whether he played
// (his line then settles at zero) or sat out (void).
const nflExtras=new Map();
for(const year of new Set([...store.values()].filter(p=>p.sport==='nfl'&&p.kind==='prop').map(p=>seasonFor('nfl',p.date))))
  nflExtras.set(year,await read(`nfl-extra-${year}.json`));
const nflGameById=new Map(nflSchedule.map(g=>[g.id,g]));
function nflSnapGrade(p,arch){
  const snaps=nflExtras.get(seasonFor('nfl',p.date))?.snaps?.[p.game]?.[p.team];
  const leg=gradeLeg({player:p.id,name:p.player,stat:p.market,line:p.line,side:p.side,tip:p.start},nflGameById.get(p.game),arch?.events?.[p.game],snaps,now);
  return leg.result?{value:leg.value,result:leg.result,resultSource:leg.resultSource}:null;
}
let graded=0, corrected=0;
for(const p of store.values()){
  const late=p.sport==='nfl'&&p.kind==='prop'&&p.result!=='void'&&Date.parse(p.start)<now?lateVoid(p.at,nflGameById.get(p.game)):null;
  if(late){Object.assign(p,late,{graded:nowIso});corrected++;}
}
// Zeros recorded before snap counts were checked: void the ones whose player was not in the game.
for(const p of store.values()){
  if(p.sport!=='nfl'||p.kind!=='prop'||p.value!==0||p.resultSource||!['won','lost'].includes(p.result))continue;
  const again=nflSnapGrade(p,await archive('nfl',seasonFor('nfl',p.date)));
  if(again?.result==='void'){Object.assign(p,again,{graded:nowIso});corrected++;}
}
// The league sometimes corrects a box score the next day. A graded NBA prop follows the season archive once it has the game.
for(const p of store.values()){
  if(p.sport!=='nba'||p.kind!=='prop'||!['won','lost','push'].includes(p.result))continue;
  const arch=await archive('nba',seasonFor('nba',p.date));if(!arch)continue;
  let value=null;try{value=nbaResult(arch,p);}catch{}
  if(value==null||value===+p.value)continue;
  Object.assign(p,{corrections:[...(p.corrections||[]),{from:p.value,result:p.result,at:nowIso}],value,result:outcome(value,p.line,p.side),graded:nowIso});corrected++;
}
for(const p of store.values()){
  const collegeFinal=isCollege(p.sport)?collegeResults.get(p.sport+'|'+p.game):null;
  if(p.result||Date.parse(p.start)>now-(p.sport==='ufc'?0:2*3600_000)&&!collegeScheduleChange(p,collegeFinal))continue;
  let value=null;
  if(p.sport==='ufc'){
    const result=fightSettlement(p,fightResults.get(p.game))??(now-Date.parse(p.start)>24*3600_000&&boutScratched(p,fightResults,store.values())?{result:'void',value:'Bout did not take place'}:null);
    if(result)Object.assign(p,result);
  }else if(isCollege(p.sport)){
    const result=collegeSettlement(p,collegeFinal);
    if(result)Object.assign(p,result);
  }else if(p.kind==='model'){
    const f=finals.get(p.sport+'|'+p.game);
    if(f){value=f.a===f.h?null:(f.h>f.a?p.h:p.a);p.value=value?`${p.a} ${f.a}, ${p.h} ${f.h}`:'Tie';p.result=value==null?'push':value===p.side?'won':'lost';}
  }else if(p.sport==='mlb'){
    if(Date.parse(p.start)>now-6*3600_000)continue;   // let the game finish
    value=mlbStat(await boxscore(p.game),p.id,p.market);
    if(value!=null){p.value=value;p.result=outcome(+value,p.line,p.side);}
  }else{
    const fromBox=p.sport==='nfl'?tdGrade(tdDone,p,now)||nflBoxGrade(nflBoxes.get(p.game),p,now):
      p.sport==='nhl'?nhlFinalGrade(nhlBoxes.get(p.game),p,now):null;
    if(fromBox){Object.assign(p,fromBox);graded++;continue;}
    if(p.sport==='nba'){
      const result=nbaGrade({player:p.id,stat:p.market,line:p.line,side:p.side},nbaBoxes.get(p.game)?.players,now);
      if(result.result){
        Object.assign(p,{value:result.value,result:result.result,graded:result.graded,resultSource:result.resultSource});
        graded++;continue;
      }
      // A complete final box score lists everyone who dressed, so a player missing from it a day later did not play.
      const box=nbaBoxes.get(p.game)?.players;
      if(box?.size>=16&&!box.has(String(p.id))&&Date.parse(p.start)<now-24*3600_000){
        Object.assign(p,{value:null,result:'void',graded:nowIso,resultSource:'Not in the final box score'});graded++;continue;
      }
    }
    const arch=await archive(p.sport,seasonFor(p.sport,p.date));
    if(arch){try{value=results[p.sport](arch,p);}catch{value=null;}}
    if(value!=null){p.value=value;p.result=outcome(+value,p.line,p.side);}
    else if(p.sport==='nfl'){
      const fromSnaps=nflSnapGrade(p,arch);
      if(fromSnaps)Object.assign(p,fromSnaps);
    }
  }
  if(p.result){p.graded=nowIso;graded++;}
  else if(p.sport!=='ufc'&&!isCollege(p.sport)&&Date.parse(p.start)<now-4*86400_000){p.result='void';p.graded=nowIso;}  // no result after four days: did not play or no data
}

/* ---------- write ---------- */
const months={};
for(const p of store.values())(months[p.date.slice(0,7)]??=[]).push(p);
for(const [m,list] of Object.entries(months)){
  list.sort((a,b)=>a.start.localeCompare(b.start)||a.k.localeCompare(b.k));
  await writeFile(join(out,`picks-${m}.json`),JSON.stringify(list));
}
const all=[...store.values()];
await writeFile(join(out,'index.json'),JSON.stringify({updated:nowIso,months:Object.keys(months).sort(),
  picks:all.length,pending:all.filter(p=>!p.result).length,graded:all.filter(p=>p.result&&p.result!=='void').length,
  gradingBacklog:confirmedBacklog(all.filter(p=>!p.result),p=>finals.has(p.sport+'|'+p.game),now),
  capture:{problems,held,tools:toolLog}}));
console.log(`Tracker: ${store.size} picks (${store.size-before>=0?'+':''}${store.size-before}), ${seen.size} captured this run, ${dropped} pulled lines dropped, ${held?held+' kept because a tool failed, ':''}${graded} newly graded, ${corrected} corrected.`);
