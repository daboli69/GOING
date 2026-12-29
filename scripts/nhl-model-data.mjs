// GOING GOAL v2 state: replays NHL daily player reports (skater summary, skater time on ice, goalie summary)
// from the seed (built from the same reports with the same code) through yesterday, and writes site/data/nhl-model.json.
// Days more than two days old are cached in .cache/nhl-model, so a normal run fetches only the last few days.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {nhlModelVersion,updateState} from '../site/nhl-model.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.cache','nhl-model'),out=join(root,'site','data','nhl-model.json');
const stats='https://api.nhle.com/stats/rest/en/';
const etDate=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);
const addDays=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
export const seasonOf=d=>{const y=+d.slice(0,4);return +d.slice(5,7)>=7?y*10000+y+1:(y-1)*10000+y;};
const wait=ms=>new Promise(r=>setTimeout(r,ms));

let next=0;
async function json(url){
  for(let i=0;i<6;i++){
    const slot=Math.max(Date.now(),next);next=slot+150;await wait(slot-Date.now());
    try{
      const r=await fetch(url,{signal:AbortSignal.timeout(30000)});
      if(r.ok)return await r.json();
      await wait(r.status===429?10000*(i+1):2000*(i+1));
    }catch{await wait(3000*(i+1));}
  }
  throw Error('NHL stats request failed: '+url.split('?')[0]);
}
async function report(kind,date){
  const rows=[];
  for(let start=0;;start+=100){
    const q=new URLSearchParams({isAggregate:'false',isGame:'true',start,limit:100,
      sort:JSON.stringify([{property:'playerId',direction:'ASC'},{property:'gameId',direction:'ASC'}]),cayenneExp:`gameDate="${date}" and gameTypeId=2`});
    const j=await json(`${stats}${kind}?${q}`);
    rows.push(...(j.data||[]));
    if(!j.data?.length||rows.length>=j.total)return rows;
  }
}
// One day's rows from the NHL web API box scores, in the shape of the stats API reports. Box scores carry total time on ice but
// not its even-strength and power-play split, so each skater's total is split by his own power-play share from the seed
// state (10% when he has none yet). Wins and overtime losses come from the score and the game's last period type.
const secs=s=>{const [m,x]=String(s||'0:00').split(':').map(Number);return (m||0)*60+(x||0);};
let seedShare={};
export const setShares=state=>{seedShare={};for(const [id,p] of Object.entries(state?.players||{})){const t=(p.ewEv||0)+(p.ewPp||0);if(t>0)seedShare[id]=p.ewPp/t;}};
export async function dayFromBoxscores(date,fetchJson=json){
  const sched=await fetchJson(`https://api-web.nhle.com/v1/score/${date}`);
  const games=(sched.games||[]).filter(g=>g.gameType===2&&['OFF','FINAL'].includes(g.gameState));
  const sum=[],toi=[],goal=[];
  for(const g of games){
    const box=await fetchJson(`https://api-web.nhle.com/v1/gamecenter/${g.id}/boxscore`);
    const a=box.awayTeam,h=box.homeTeam,otLoss=box.gameOutcome?.lastPeriodType&&box.gameOutcome.lastPeriodType!=='REG';
    const homeWon=h.score>a.score;
    for(const [side,me,opp,hr] of [['awayTeam',a,h,'R'],['homeTeam',h,a,'H']]){
      const team=box.playerByGameStats?.[side]||{};
      for(const x of [...(team.forwards||[]),...(team.defense||[])]){
        const sec=secs(x.toi);if(!sec)continue;
        const share=seedShare[x.playerId]??.1,pp=sec*share;
        sum.push({playerId:x.playerId,gameId:g.id,positionCode:x.position,teamAbbrev:me.abbrev,opponentTeamAbbrev:opp.abbrev,skaterFullName:x.name?.default,
          goals:x.goals||0,assists:x.assists||0,ppGoals:x.powerPlayGoals||0,ppPoints:x.powerPlayGoals||0,shots:x.sog||0,timeOnIcePerGame:sec});
        toi.push({playerId:x.playerId,gameId:g.id,evTimeOnIce:sec-pp,ppTimeOnIce:pp});
      }
      const goalies=(team.goalies||[]).filter(x=>secs(x.toi)>0).sort((x,y)=>secs(y.toi)-secs(x.toi));
      const won=(side==='homeTeam')===homeWon;
      goalies.forEach((x,i)=>goal.push({playerId:x.playerId,gameId:g.id,teamAbbrev:me.abbrev,goalieFullName:x.name?.default,homeRoad:hr,
        shotsAgainst:x.shotsAgainst||0,saves:x.saves||0,gamesStarted:x.starter?1:0,wins:won&&i===0?1:0,otLosses:!won&&otLoss&&i===0?1:0}));
    }
  }
  return {date,sum,toi,goal,source:'boxscore'};
}

async function day(date,today){
  const file=join(cache,`day-${date}.json`);
  const cached=await readFile(file,'utf8').then(JSON.parse).catch(()=>null);
  if(cached)return cached;
  let row;
  try{
    const [sum,toi,goal]=await Promise.all([report('skater/summary',date),report('skater/timeonice',date),report('goalie/summary',date)]);
    row={date,sum,toi,goal};
  }catch{
    // The stats API (api.nhle.com) now rejects its season and date filters: build the same rows from box scores.
    row=await dayFromBoxscores(date);
  }
  if(date<addDays(today,-2))await writeFile(file,JSON.stringify(row));
  return row;
}

export async function buildNhlModel({now=Date.now(),concurrency=4}={}){
  await mkdir(cache,{recursive:true});
  const state=JSON.parse(await readFile(new URL('./data/nhl-model-seed.json',import.meta.url),'utf8'));
  setShares(state);
  const today=etDate(new Date(now)),dates=[];
  for(let d=addDays(state.through,1);d<today;d=addDays(d,1)){const m=+d.slice(5,7);if(m<7||m>=9)dates.push(d);}
  const rows=new Array(dates.length);let i=0;
  // A day that cannot be fetched stops the replay there: the state is published through the last day before it,
  // so a gap never enters the state, and the next run picks up from the cache.
  await Promise.all(Array.from({length:concurrency},async()=>{while(i<dates.length){const k=i++;rows[k]=await day(dates[k],today).catch(e=>({failed:e.message}));}}));
  let games=0,through=addDays(today,-1),failed=null;
  for(const [k,row] of rows.entries()){
    if(row.failed){failed=row.failed;through=addDays(dates[k],-1);break;}
    if(row.sum.length){updateState(state,row,seasonOf(row.date));games+=new Set(row.sum.map(r=>r.gameId)).size;}
  }
  state.through=through;state.season=seasonOf(today);
  await mkdir(join(root,'site','data'),{recursive:true});
  await writeFile(out,JSON.stringify({version:nhlModelVersion,updated:new Date(now).toISOString(),state}));
  return {days:dates.length,games,players:Object.keys(state.players).length,through,failed};
}

// A replay reads the last two days from the NHL again (about 45 seconds), so a deploy uses the last state when it is under an hour old and already
// includes yesterday.
export const stateIsFresh=(saved,now=Date.now())=>saved?.version===nhlModelVersion&&now-Date.parse(saved.updated)<36e5&&saved.state?.through===addDays(etDate(new Date(now)),-1);
if(import.meta.url===`file://${process.argv[1]}`){
  if(stateIsFresh(await readFile(out,'utf8').then(JSON.parse).catch(()=>null))){console.log('GOING GOAL model state is under an hour old.');process.exit(0);}
  const r=await buildNhlModel();
  console.log(`GOING GOAL model state: ${r.games} games replayed over ${r.days} days since the seed; ${r.players} skaters; through ${r.through}.`);
  if(r.failed){console.log(`::warning::GOING GOAL model state stops at ${r.through}: ${r.failed}`);}
}
