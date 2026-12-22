import { mkdir, readFile, writeFile, rename, stat } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { spawn } from 'node:child_process';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { lineupUrl,parseLineups } from './lineups.mjs';
import { quarterbackHistory } from '../site/nfl-quarterbacks.mjs';
import { nflTeammateArchive } from './nfl-teammate-archive.mjs';
import { normalizeArchive,oldest } from './archive-plan.mjs';
import {nhlPhotos} from './nhl-photos.mjs';
import {archiveLoss} from './archive-guard.mjs';
import {mergeTraded,specialTeams} from './nhl-archive-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const cache=join(root,'.cache'), out=join(root,'site','data');
const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const year=Number(process.argv.find(x=>/^20\d\d$/.test(x))) || Number(day.slice(0,4))-(day.slice(5,7)<'09');
const hockeyYear=Number(process.argv.find(x=>/^20\d\d$/.test(x))) || Number(day.slice(0,4))-(day.slice(5,7)<'10');
const hoopsYear=Number(process.argv.find(x=>/^20\d\d$/.test(x))) || Number(day.slice(0,4))-(day.slice(5,7)<'10');
const hockey=Number(''+hockeyYear+(hockeyYear+1)), hoops=hoopsYear+1;
await Promise.all([mkdir(cache,{recursive:true}),mkdir(out,{recursive:true})]);
const exists=async p=>!!(await stat(p).catch(()=>null));
const nflBase='https://github.com/nflverse/nflverse-data/releases/download';
const nbaBase='https://github.com/sportsdataverse/sportsdataverse-data/releases/download';
const nhlBase='https://api-web.nhle.com/v1';
const nhlStats='https://api.nhle.com/stats/rest/en';
const espn='https://site.api.espn.com/apis/site/v2/sports';
let nhlNext=0, nhlPause=0;
const checked=async url=>{
  let last;
  const nhl=url.startsWith('https://api-web.nhle.com')||url.startsWith('https://api.nhle.com');
  for(let i=0;i<3;i++){
    try{
      if(nhl){const now=Date.now();const slot=Math.max(now,nhlNext,nhlPause);nhlNext=slot+430;if(slot>now)await new Promise(r=>setTimeout(r,slot-now));}
      const r=await fetch(url,{signal:AbortSignal.timeout(45_000)});if(r.ok)return r;last=new Error(`${r.status}: ${url}`);if(r.status===404)break;
      if(r.status===429&&nhl){nhlPause=Math.max(nhlPause,Date.now()+1000*(Number(r.headers.get('retry-after'))||30));}
    }catch(e){last=e;}
  }
  throw last;
};
const json=async url=>(await checked(url)).json();
async function download(name,url){
  const p=join(cache,name);
  if(process.argv.includes('--cached') && await exists(p))return;
  try{const r=await checked(url);await pipeline(Readable.fromWeb(r.body),createWriteStream(p+'.tmp'));await rename(p+'.tmp',p);}
  catch(e){console.warn(e.message);if(!await exists(p))return false;}
  return true;
}
async function save(name,data){
  const p=join(out,name+'.json');
  await writeFile(p+'.tmp',JSON.stringify(data));
  await rename(p+'.tmp',p);
}
async function pool(list,n,fn){
  let k=0;const results=[];
  await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(k<list.length){const i=k++;try{results[i]=await fn(list[i],i);}catch(e){console.warn(e.message);}}}));
  return results.filter(Boolean);
}
const archives=async()=>{
  const files=[
    ['nfl-schedule.csv','https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv'],
    [`nfl-${year}.csv.gz`,`${nflBase}/pbp/play_by_play_${year}.csv.gz`],
    [`nfl-roster-${year}.csv`,`${nflBase}/rosters/roster_${year}.csv`],
    // GOING LONG Suggested Parlays: snap share, coverage allowed by each defender, rush yards over expected, separation.
    [`nfl-snaps-${year}.csv`,`${nflBase}/snap_counts/snap_counts_${year}.csv`],
    [`nfl-coverage-${year}.csv`,`${nflBase}/pfr_advstats/advstats_week_def_${year}.csv`],
    ['nfl-ngs-rushing.csv.gz',`${nflBase}/nextgen_stats/ngs_rushing.csv.gz`],
    ['nfl-ngs-receiving.csv.gz',`${nflBase}/nextgen_stats/ngs_receiving.csv.gz`],
    [`nba-box-${hoops}.csv`,`${nbaBase}/espn_nba_player_boxscores/player_box_${hoops}.csv`],
    [`nba-team-${hoops}.csv`,`${nbaBase}/espn_nba_team_boxscores/team_box_${hoops}.csv`],
    [`nba-pbp-${hoops}.csv`,`${nbaBase}/espn_nba_pbp/play_by_play_${hoops}.csv`],
    // GOING UP opportunity projections carry 60% of last season's rates forward (scripts/nba-opportunity-state.py).
    [`nba-box-${hoops-1}.csv`,`${nbaBase}/espn_nba_player_boxscores/player_box_${hoops-1}.csv`]
  ];
  const seasons=[year-2,year-1], history='nfl-qb-history-v2-'+(year-1);
  const teammateHistory='nfl-teammate-history-'+(year-1);
  const needsHistory=!await exists(join(out,history+'.json'));
  const needsTeammates=!await exists(join(out,teammateHistory+'.json'));
  const archiveSeasons=needsHistory?seasons:needsTeammates?[year-1]:[];
  for(const season of archiveSeasons)files.push(
    [`nfl-${season}.csv.gz`,`${nflBase}/pbp/play_by_play_${season}.csv.gz`],
    [`nfl-roster-${season}.csv`,`${nflBase}/rosters/roster_${season}.csv`]);
  // GOING LONG opportunity projections (scripts/nfl-opportunity-state.py): weekly stats and snaps for two seasons.
  files.push([`nfl-week-${year-1}.csv`,`${nflBase}/stats_player/stats_player_week_${year-1}.csv`],
    [`nfl-week-${year}.csv`,`${nflBase}/stats_player/stats_player_week_${year}.csv`],['nfl-players.csv',`${nflBase}/players/players.csv`],
    [`nfl-snaps-${year-1}.csv`,`${nflBase}/snap_counts/snap_counts_${year-1}.csv`]);
  await Promise.all([...new Map(files.map(x=>[x[0],x])).values()].map(x=>download(...x)));   // one download per file
  await new Promise((resolve,reject)=>{
    const p=spawn(process.env.PYTHON || 'python',[join(root,'scripts','normalize.py'),year,hoops],{stdio:'inherit',windowsHide:true});
    p.on('error',reject);p.on('exit',code=>code===0?resolve():reject(new Error('Archive normalization failed.')));
  });
  // Optional: a failure leaves the previous projection file in place and is reported, not fatal.
  await new Promise(resolve=>{
    const p=spawn(process.env.PYTHON || 'python',[join(root,'scripts','nfl-opportunity-state.py'),
      join(cache,`nfl-week-${year-1}.csv`),join(cache,`nfl-week-${year}.csv`),join(cache,`nfl-snaps-${year-1}.csv`),join(cache,`nfl-snaps-${year}.csv`),
      join(cache,'nfl-players.csv'),join(out,'models','nfl-opportunity.json')],{stdio:'inherit',windowsHide:true});
    p.on('error',err=>{console.log('::warning::NFL opportunity projections skipped: '+err.message);resolve();});
    p.on('exit',code=>{if(code!==0)console.log('::warning::NFL opportunity projections failed (exit '+code+').');resolve();});
  });
  await new Promise(resolve=>{
    const p=spawn(process.env.PYTHON || 'python',[join(root,'scripts','nba-opportunity-state.py'),
      join(cache,`nba-box-${hoops-1}.csv`),join(cache,`nba-box-${hoops}.csv`),join(out,'models','nba-opportunity.json')],{stdio:'inherit',windowsHide:true});
    p.on('error',err=>{console.log('::warning::NBA opportunity projections skipped: '+err.message);resolve();});
    p.on('exit',code=>{if(code!==0)console.log('::warning::NBA opportunity projections failed (exit '+code+').');resolve();});
  });
  await new Promise(resolve=>{
    const p=spawn(process.env.PYTHON || 'python',[join(root,'scripts','nba-situations.py'),
      join(cache,`nba-box-${hoops-1}.csv`),join(cache,`nba-box-${hoops}.csv`),join(out,'models','nba-situations.json')],{stdio:'inherit',windowsHide:true});
    p.on('error',err=>{console.log('::warning::NBA situations skipped: '+err.message);resolve();});
    p.on('exit',code=>{if(code!==0)console.log('::warning::NBA situations failed (exit '+code+').');resolve();});
  });
  if(needsHistory){
    const inputs=await Promise.all(seasons.map(season=>
      readFile(join(cache,'qb-pbp-'+season+'.json'),'utf8').then(JSON.parse).catch(()=>null)));
    if(inputs.every(Boolean)){
      const schedule=JSON.parse(await readFile(join(cache,'qb-history-schedule.json'),'utf8'));
      const archive={};
      for(const {events,players} of inputs){
        for(const [id,games] of Object.entries(quarterbackHistory(schedule,events,players))){
          (archive[id]??=[]).push(...games);
        }
      }
      if(Object.keys(archive).length)await save(history,archive);
    }
  }
  if(needsTeammates){
    const read=name=>readFile(join(cache,name),'utf8').then(JSON.parse).catch(()=>null);
    const [prior,snaps]=await Promise.all([read('qb-pbp-'+(year-1)+'.json'),read('teammate-snaps-'+(year-1)+'.json')]);
    if(prior&&snaps){
      const schedule=JSON.parse(await readFile(join(out,'nfl-schedule.json'),'utf8'));
      const archive=nflTeammateArchive(schedule,prior.events,prior.players,snaps);
      if(Object.keys(archive).length)await save(teammateHistory,archive);
    }
  }
  console.log('NFL and NBA archives refreshed.');
};
const seasonPath=(part)=>`${nhlStats}/${part}?limit=100&cayenneExp=${encodeURIComponent('seasonId='+hockey+' and gameTypeId=2')}`;
async function pages(part){
  const url=seasonPath(part)+'&sort='+encodeURIComponent(JSON.stringify([{property:'playerId',direction:'ASC'}]));
  const j=await json(url);
  const rest=await pool(Array.from({length:Math.max(0,Math.ceil(j.total/100)-1)},(_,i)=>(i+1)*100),5,async i=>(await json(url+'&start='+i)).data);
  return j.data.concat(...rest);
}
const keyNhl={};
const dur=s=>{const [m,sec]=String(s||'0:00').split(':').map(Number);return m*60+sec;};
function toNhlGame(g,date){
  const map=x=>{
    const t=x.abbrev;const name=[x.placeName?.default,x.commonName?.default].filter(Boolean).join(' ');
    if(name)keyNhl[t]=[name,x.darkLogo||x.logo,x.id];
    return t;
  };
  return {id:String(g.id),date:date||g.gameDate,iso:g.startTimeUTC,a:map(g.awayTeam),h:map(g.homeTeam),sa:g.awayTeam.score,sh:g.homeTeam.score,
    status:g.gameState,venue:g.venue?.default,tv:g.tvBroadcasts?.find(x=>x.countryCode==='US')?.network};
}
// Season totals from the NHL web API (club stats), shaped like the stats API's skater and goalie summaries.
async function clubTotals(teamIds){
  const skaters=[],goalies=[];
  const name=x=>[x.firstName?.default,x.lastName?.default].filter(Boolean).join(' ');
  await pool(teamIds,8,async t=>{
    const j=await json(`${nhlBase}/club-stats/${t}/${hockey}/2`);
    for(const x of j.skaters||[])skaters.push({playerId:x.playerId,skaterFullName:name(x),lastName:x.lastName?.default,positionCode:x.positionCode,teamAbbrevs:t,
      gamesPlayed:x.gamesPlayed,goals:x.goals,assists:x.assists,points:x.points,plusMinus:x.plusMinus,penaltyMinutes:x.penaltyMinutes,ppGoals:x.powerPlayGoals,
      shGoals:x.shorthandedGoals,gameWinningGoals:x.gameWinningGoals,otGoals:x.overtimeGoals,shots:x.shots,shootingPct:x.shootingPctg,
      timeOnIcePerGame:x.avgTimeOnIcePerGame,faceoffWinPct:x.faceoffWinPctg});
    for(const x of j.goalies||[])goalies.push({playerId:x.playerId,goalieFullName:name(x),lastName:x.lastName?.default,teamAbbrevs:t,gamesPlayed:x.gamesPlayed,
      gamesStarted:x.gamesStarted,wins:x.wins,losses:x.losses,otLosses:x.overtimeLosses,goalsAgainstAverage:x.goalsAgainstAverage,savePct:x.savePercentage,
      shotsAgainst:x.shotsAgainst,saves:x.saves,goalsAgainst:x.goalsAgainst,shutouts:x.shutouts,timeOnIce:x.timeOnIce});
  });
  return {skaters,goalies};
}
// One day's player game rows from box scores, shaped like the stats API's per-game rows.
async function boxscoreRows(games,date){
  const rows=[];
  await pool(games,4,async g=>{
    const box=await json(`${nhlBase}/gamecenter/${g.id}/boxscore`);
    for(const [side,t,o,home] of [['awayTeam',g.a,g.h,'R'],['homeTeam',g.h,g.a,'H']]){
      const team=box.playerByGameStats?.[side]||{};
      for(const x of [...(team.forwards||[]),...(team.defense||[])]){
        const sec=dur(x.toi);if(!sec)continue;
        rows.push({playerId:x.playerId,gameId:Number(g.id),gameDate:date,teamAbbrev:t,opponentTeamAbbrev:o,homeRoad:home,skaterFullName:x.name?.default,
          positionCode:x.position,timeOnIcePerGame:sec,timeOnIce:sec,goals:x.goals||0,assists:x.assists||0,shots:x.sog||0,ppGoals:x.powerPlayGoals||0});
      }
      for(const x of team.goalies||[]){
        const sec=dur(x.toi);if(!sec)continue;
        rows.push({playerId:x.playerId,gameId:Number(g.id),gameDate:date,teamAbbrev:t,opponentTeamAbbrev:o,homeRoad:home,goalieFullName:x.name?.default,
          shotsAgainst:x.shotsAgainst||0,saves:x.saves||0,gamesStarted:x.starter?1:0,timeOnIce:sec});
      }
    }
  });
  return rows;
}
async function hockeyArchive(){
  const stand=await json(nhlBase+'/standings/'+day);
  for(const x of stand.standings||[]) keyNhl[x.teamAbbrev.default]=[x.teamName.default,x.teamLogo];
  const teamIds=Object.keys(keyNhl);
  // The NHL stats API (api.nhle.com) now rejects the season and date filters it used to accept, so season totals fall back
  // to the public web API's club stats. The stats API is still tried first in case it recovers.
  let teams,skaters,goalies;
  try{[teams,skaters,goalies]=await Promise.all([json(seasonPath('team/summary')),pages('skater/summary'),pages('goalie/summary')]);}
  catch(e){
    console.warn('NHL stats API unavailable ('+e.message.split(':')[0]+'): using club stats from the web API.');
    ({skaters,goalies}=await clubTotals(teamIds));teams={data:[]};
  }
  const seasonGames=Object.fromEntries((await pool(teamIds,8,async t=>{
    const j=await json(`${nhlBase}/club-schedule-season/${t}/${hockey}`);
    return [t,j.games.filter(g=>g.gameType===2).map(g=>toNhlGame(g))];
  })));
  const unique=[...new Map(Object.values(seasonGames).flat().filter(g=>['FINAL','OFF'].includes(g.status)).map(g=>[g.id,g])).values()].sort((a,b)=>b.date.localeCompare(a.date));
  const logs={}, events={}, opening={}, special={};
  const previous=await readFile(join(out,'nhl-'+hockey+'.json'),'utf8').then(JSON.parse).catch(()=>null);
  const previousShots=await readFile(join(out,'nhl-shots-'+hockey+'.json'),'utf8').then(JSON.parse).catch(()=>({}));
  Object.assign(opening,previous?.opening);Object.assign(special,previous?.special);Object.assign(events,previousShots);
  const dayList=[...new Set(unique.map(g=>g.date))];
  const logDays=await pool(dayList,4,async date=>{
    const p=join(cache,'nhl-logs-'+date+'.json');
    if(await exists(p))return JSON.parse(await readFile(p,'utf8'));
    let all;
    try{
      all=await Promise.all(['skater','goalie'].map(async k=>{
        const url=`${nhlStats}/${k}/summary?limit=100&isGame=true&isAggregate=false&cayenneExp=${encodeURIComponent('gameDate="'+date+'" and gameTypeId=2')}&sort=${encodeURIComponent('[{"property":"gameId","direction":"ASC"},{"property":"playerId","direction":"ASC"}]')}`;
        const j=await json(url);
        const rest=await pool(Array.from({length:Math.max(0,Math.ceil(j.total/100)-1)},(_,i)=>(i+1)*100),3,async i=>(await json(url+'&start='+i)).data);
        return j.data.concat(...rest);
      }));
    }catch{all=[await boxscoreRows(unique.filter(g=>g.date===date),date)];}
    const records=all.flat();
    if(records.length&&date<day)await writeFile(p,JSON.stringify(records));return records;
  });
  for(const x of logDays.flat())(logs[x.playerId]??=[]).push([String(x.gameId),x.gameDate,x.teamAbbrev,x.opponentTeamAbbrev,x.homeRoad==='H'?'home':'away',
    x.timeOnIce||x.timeOnIcePerGame||0,x.goals,x.assists,x.shots||0,x.saves??null,x.shotsAgainst??null,x.gamesStarted||0,0]);
  const teamRows=Object.fromEntries((stand.standings||[]).map(s=>[s.teamAbbrev.default,teams.data.find(x=>x.teamFullName===s.teamName.default)||s]));
  const photos=await nhlPhotos([...skaters,...goalies],previous?.photos,json);
  skaters=mergeTraded(skaters,logs);goalies=mergeTraded(goalies,logs);
  const output=()=>{
    const next={teams:keyNhl,photos,teamRows,skaters,goalies,logs,opening,special,schedule:seasonGames,boxGames:unique.length};
    // After the regular season the standings feed goes empty. Keep the finished season instead of saving nothing over it.
    const loss=archiveLoss({...previous,finals:Array(previous?.boxGames||0)},{...next,finals:unique},{keys:['teams','logs','opening','finals']});
    if(loss)throw new Error('NHL archive not saved: '+loss+'. The previous archive stays published.');
    return save('nhl-'+hockey,next);
  };
  await output();
  const budget=process.argv.includes('--deep')?unique.length:12;
  const warm=(await pool(unique,10,async g=>await exists(join(cache,'nhl-'+g.id+'.json'))?g:null));
  const cold=unique.filter(g=>!warm.some(x=>x.id===g.id)).slice(0,budget);
  const games=await pool([...warm,...cold],4,async g=>{
    const p=join(cache,'nhl-'+g.id+'.json');
    try {if(await exists(p))return JSON.parse(await readFile(p,'utf8'));}catch{}
    const [box,pbp]=await Promise.all([json(`${nhlBase}/gamecenter/${g.id}/boxscore`),json(`${nhlBase}/gamecenter/${g.id}/play-by-play`)]);
    const pg={}; const shots=[]; const goals=[];
    for(const [side,t,o] of [['awayTeam',g.a,g.h],['homeTeam',g.h,g.a]]){
      const team=box.playerByGameStats?.[side]||{};
      for(const x of [...(team.forwards||[]),...(team.defense||[]),...(team.goalies||[])]){
        const gp=dur(x.toi);
        if(!gp)continue;
        pg[x.playerId]=[g.id,g.date,t,o,side==='homeTeam'?'home':'away',gp,x.goals||0,x.assists||0,x.sog||0,x.saves??null,x.shotsAgainst??null,Number(x.starter??0),dur(x.powerPlayToi)];
      }
    }
    for(const p of pbp.plays||[]){
      if(!['goal','shot-on-goal','missed-shot'].includes(p.typeDescKey)||p.periodDescriptor?.periodType==='SO')continue;
      const d=p.details||{};const t=d.eventOwnerTeamId===pbp.awayTeam.id?g.a:g.h;
      const sec=dur(p.timeInPeriod)+1200*(p.periodDescriptor.number-1);
      const isGoal=p.typeDescKey==='goal';
      const id=d.scoringPlayerId||d.shootingPlayerId||null;
      const v=[t,id,sec,d.xCoord??null,d.yCoord??null,isGoal?2:p.typeDescKey==='shot-on-goal'?1:0,d.goalieInNetId??null,d.shotType||''];
      if(isGoal)goals.push(v);
      if(v[3]!=null&&v[4]!=null)shots.push(v);
    }
    const item=[g,pg,shots,goals];await writeFile(p,JSON.stringify(item));return item;
  });
  for(const [g,pg,shots,goals] of games){
    for(const [id,p] of Object.entries(pg)){
      const arr=(logs[id]??=[]);const index=arr.findIndex(x=>x[0]===g.id);
      if(index>=0)arr[index]=p;else arr.push(p);
    }
    events[g.id]=shots;
    opening[g.id]=[g.date,g.a,g.h,goals];
  }
  for(const list of Object.values(logs))list.sort((a,b)=>a[1].localeCompare(b[1]));
  // Power-play goals and chances per game. Finished games never change, so each is read once; the backlog fills in over a few runs.
  await pool(unique.filter(g=>!special[g.id]).slice(0,process.argv.includes('--deep')?unique.length:60),4,async g=>{
    try{const s=specialTeams(await json(`${nhlBase}/gamecenter/${g.id}/right-rail`));if(s)special[g.id]=s;}
    catch(e){console.warn('No special-teams line for NHL game '+g.id+': '+e.message);}
  });
  await Promise.all([output(),save('nhl-shots-'+hockey,events)]);
  console.log(`NHL archive refreshed: ${Object.keys(logs).length} player logs and ${games.length} play-by-play games.`);
}
// Daily slates, injuries, prices and lineups are captured hourly by scripts/live.mjs; this script only rebuilds the season archives.
// Each group keeps its own date, so one failing source no longer makes every deploy rebuild the others
// (scripts/archive-plan.mjs decides what is due).
const only=process.argv.find(a=>a.startsWith('--only='))?.slice(7).split(',').filter(Boolean);
const jobs=Object.entries({main:archives,nhl:hockeyArchive}).filter(([k])=>!only||only.includes(k));
const stamp=normalizeArchive(await readFile(join(out,'archive.json'),'utf8').then(JSON.parse).catch(()=>null));
const tasks=await Promise.allSettled(jobs.map(([,run])=>run()));
tasks.forEach((r,i)=>{
  const at=new Date().toISOString(), group=stamp.groups[jobs[i][0]];
  group.tried=at;
  if(r.status==='fulfilled')group.updated=at;
  else{console.error(r.reason);process.exitCode=1;}
});
await save('archive',{updated:oldest(stamp),groups:stamp.groups});
