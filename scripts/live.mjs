// Snapshot of everything the old local server fetched on demand: slates, injuries, public prices,
// NHL projected lineups and line-matchup stats. Writes site/data/live/*.json for the static site.
import { mkdir, readFile, writeFile, rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { ESPN,sportPath,scoreboard,nhlSlate,compactInjuries } from '../site/feeds.mjs';
import { lineupUrl,lineupsPosted,parseLineups } from './lineups.mjs';
import { nbaRosters } from './nba-rosters.mjs';
import { publicQuotes } from './market-data.mjs';
import { readDraftKingsLines } from './nba-book-lines.mjs';
import { recentLines } from './lines-data.mjs';
import { pruneShiftCache,shiftReader } from './nhl-shifts.mjs';
import { kickoffHour,nflWeather } from './weather.mjs';
import { priceStatus } from './freshness-policy.mjs';
import { kickoff,refreshNflAvailability,upcomingNflGames } from '../site/nfl-availability.mjs';
import { syncKickoffs,syncLines } from './nfl-kickoffs.mjs';
import { fetchSleeperNfl,mergeSleeperNfl } from '../site/nfl-workload.mjs';
import {nhlTag,seasonFor} from '../site/season.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const data=join(root,'site','data'), out=join(data,'live'), tmp=out+'.next';
const NHL='https://api-web.nhle.com/v1';
const dayKey=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const today=dayKey(new Date());
const add=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+n*86400000).toISOString().slice(0,10);
const days=[-2,-1,0,1,2,3].map(n=>add(today,n));

async function json(url,ms=12000){
  for(let i=0;i<3;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(r.ok)return r.json();if(r.status===404)return null;}catch{}
    await new Promise(r=>setTimeout(r,800*(i+1)));
  }
  return null;
}
const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(()=>null);
// Per-feed retrieval times for the manifest. A feed whose source failed keeps its previous file AND its previous
// retrieval time, so the public manifest never presents old data as new (scripts/freshness-policy.mjs reads this).
const previousFeeds=(await read('live/manifest.json'))?.feeds||{};
const feeds={};
const save=(name,value,status='fresh')=>{
  feeds[name]=status==='kept'?{retrievedAt:previousFeeds[name]?.retrievedAt??null,status}:{retrievedAt:new Date().toISOString(),status};
  return writeFile(join(tmp,name),JSON.stringify(value));
};
const note=[];
async function backup(file,label){
  note.push(label);
  const old=await read('live/'+file);
  if(old!=null)await save(file,old,'kept');
  else feeds[file]={retrievedAt:null,status:'missing'};
  return old;
}
const gameKey=g=>[g.date,g.a,g.h].join('|');
async function writeOdds(name,rows,failed,games,byLine=false){
  const active=new Set(games.map(gameKey)), now=Date.now();
  if(failed.length){
    const key=q=>[gameKey(q),q.player,q.market,byLine?q.line:''].join('|');
    const current=new Set(rows.map(key)), old=await read('live/'+name);
    for(const q of Array.isArray(old)?old:[]){
      const stamp=Date.parse(q.capturedAt);
      const affected=failed.some(x=>x.market===q.market&&(!x.game||gameKey(x.game)===gameKey(q)));
      if(affected&&active.has(gameKey(q))&&!current.has(key(q))&&stamp<=now&&now-stamp<=120*60000)rows.push(q);
    }
  }
  await save(name,rows,priceStatus(rows,failed,now));
}
// Read each sport's listings once, then file them. A listing covers every open game, so one read per day doubled the
// requests and used up Kalshi's budget.
async function readOdds(s,games){
  let failed=[], alternate=[];
  const quotes=await publicQuotes(s,games,{onFailure:markets=>{failed=markets;},onAlternates:rows=>{alternate=rows;}});
  if(failed.length)note.push('prices '+s+' ('+[...new Set(failed.map(x=>x.market))].sort().join(', ')+')');
  return {quotes,alternate,failed};
}
async function fileOdds({quotes,alternate,failed},games,file,alternateFile,day){
  const on=rows=>day?rows.filter(q=>q.date===day):rows;
  await writeOdds(file,on(quotes),failed,games);
  if(alternateFile)await writeOdds(alternateFile,on(alternate),failed,games,true);
}

await rm(tmp,{recursive:true,force:true});await mkdir(tmp,{recursive:true});

// Slates
const slates={nba:{},nhl:{}};
await Promise.all(days.map(async d=>{
  const espnDay=s=>json(`${ESPN}/${sportPath[s]}/scoreboard?dates=${d.replaceAll('-','')}`);
  const [nba,nhlScore,nhlEspn]=await Promise.all([espnDay('nba'),json(`${NHL}/score/${d}`),espnDay('nhl')]);
  const nbaFile='slate-nba-'+d+'.json', nhlFile='slate-nhl-'+d+'.json';
  if(Array.isArray(nba?.events)){slates.nba[d]=scoreboard(nba,'nba');await save(nbaFile,slates.nba[d]);}
  else slates.nba[d]=await backup(nbaFile,'slate nba '+d);
  if(Array.isArray(nhlScore?.games)||Array.isArray(nhlEspn?.events)){
    slates.nhl[d]=nhlSlate(Array.isArray(nhlScore?.games)?nhlScore:null,nhlEspn,d);
    await save(nhlFile,slates.nhl[d]);
  }else slates.nhl[d]=await backup(nhlFile,'slate nhl '+d);
}));

// Current NBA rosters, re-read every three hours and written into the season archive, so every page and tracker that reads the
// archive puts a traded player on his new team before his first game there.
{
  const file='nba-rosters.json', year=seasonFor('nba',today), archive=await read(`nba-${year}.json`), old=await read('live/'+file);
  let rosters=old;
  if(archive?.teams&&!(Date.now()-Date.parse(old?.checked)<3*3600000)){
    const players=await nbaRosters(json,new Set(Object.keys(archive.teams)));
    if(players)rosters={checked:new Date().toISOString(),day:today,players};
    else note.push('NBA rosters');
  }
  // Rosters more than two days old are dropped: box scores are the better guide by then.
  if(rosters?.players&&Date.now()-Date.parse(rosters.checked)<2*86400000){
    await save(file,rosters,rosters===old?'kept':'fresh');
    if(archive)await writeFile(join(data,`nba-${year}.json`),JSON.stringify({...archive,roster:{day:rosters.day,players:rosters.players}}));
  }
}

// Capture the paired prices the standard NFL and MLB schedule feeds omit.
// A league whose request fails keeps its last copy, with that copy's own time.
const previousLadderLines=await read('live/ladder-game-lines.json'), ladderGameLines={};
let nflBoards=[];
await Promise.all(Object.entries({nfl:sportPath.nfl,mlb:'baseball/mlb'}).map(async ([sport,path])=>{
  // One request per day: ESPN answers 400 to a date range.
  const days=await Promise.all(Array.from({length:sport==='nfl'?8:3},(_,i)=>
    json(`${ESPN}/${path}/scoreboard?dates=${add(today,i).replaceAll('-','')}&limit=100`,5000)));
  if(days.every(board=>Array.isArray(board?.events))){
    const events=[...new Map(days.flatMap(board=>board.events).map(e=>[e.id,e])).values()];
    if(sport==='nfl')nflBoards=events;
    ladderGameLines[sport]={checked:new Date().toISOString(),games:scoreboard({events},sport)};
  }
  else{note.push('game lines '+sport);if(previousLadderLines?.[sport])ladderGameLines[sport]=previousLadderLines[sport];}
}));
await save('ladder-game-lines.json',ladderGameLines);

// Injuries
let nflInjuryPayload=null;
await Promise.all(Object.keys(sportPath).map(async s=>{
  const j=await json(`${ESPN}/${sportPath[s]}/injuries`);
  if(s==='nfl')nflInjuryPayload=j;
  const file='injuries-'+s+'.json';
  if(Array.isArray(j?.injuries))await save(file,compactInjuries(j));
  else await backup(file,'injuries '+s);
}));

// Public player prices (read-only exchange quotes) for today and tomorrow, and the NFL week ahead.
const upcoming=g=>['FUT','PRE'].includes(g.status);
const priceDays=[today,add(today,1)];
const pricedGames=(s,d)=>(slates[s][d]||[]).filter(g=>upcoming(g)&&Date.parse(g.iso)>Date.now()).map(g=>({...g,date:d}));
const nbaGames=priceDays.flatMap(d=>pricedGames('nba',d));
const draftKings=readDraftKingsLines(nbaGames);
for(const s of ['nba','nhl']){
 const board=await readOdds(s,priceDays.flatMap(d=>pricedGames(s,d)));
 for(const d of priceDays){
  const file='odds-'+s+'-'+d+'.json', alternate=s==='nba'?'nba-alternate-lines-'+d+'.json':null;
  if(!slates[s][d]){
    await backup(file,'prices '+s+' '+d);
    if(alternate)await backup(alternate,'alt prices '+s+' '+d);
    continue;
  }
  await fileOdds(board,pricedGames(s,d),file,alternate,d);
 }
}
const {main,milestones}=await draftKings;
for(const [board,prefix,label] of [[main,'nba-main-lines-','main lines'],[milestones,'nba-dk-alternate-lines-','alternate milestones']]){
  const labelText='DraftKings NBA '+label;
  if(board.failed.length)note.push(labelText+' ('+board.failed.map(x=>x.market).join(', ')+')');
  for(const d of priceDays){
    const file=prefix+d+'.json';
    if(!slates.nba[d])await backup(file,labelText+' '+d);
    else await writeOdds(file,board.quotes.filter(q=>q.date===d),board.failed,pricedGames('nba',d),board===milestones);
  }
}
const schedule=await read('nfl-schedule.json')||[];
// The schedule file refreshes once a day. ESPN has a moved or newly set kickoff first (Week 18, playoffs), and the current lines.
if(syncKickoffs(schedule,nflBoards)+syncLines(schedule,ladderGameLines.nfl?.games)){
  await writeFile(join(data,'nfl-schedule.json.tmp'),JSON.stringify(schedule));await rename(join(data,'nfl-schedule.json.tmp'),join(data,'nfl-schedule.json'));
}
const nflUpcoming=upcomingNflGames(schedule,Date.now()).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
const nextWeek=nflUpcoming[0];
const previousAvailability=await read('live/nfl-availability.json');
const [availability,projections]=await Promise.all([
  refreshNflAvailability(schedule,previousAvailability,{read:async url=>url.endsWith('/injuries')?nflInjuryPayload:json(url,6500)}),
  nextWeek?fetchSleeperNfl(Number(nextWeek.id.slice(0,4)),nextWeek.week):null
]);
if(availability)await save('nfl-availability.json',availability);
const previousProjections=await read('live/nfl-projections.json');
const latestProjections=mergeSleeperNfl(previousProjections,projections);
if(latestProjections)await save('nfl-projections.json',latestProjections);
const nflGames=nextWeek?nflUpcoming.filter(g=>g.week===nextWeek.week&&g.id.slice(0,4)===nextWeek.id.slice(0,4))
  .map(g=>({...g,iso:kickoff(g.date,g.time)})):[];
const previousWeather=await read('live/weather-nfl.json');
const weatherJob=nflWeather(nflGames,{previous:previousWeather}).catch(e=>{console.warn(e.message);return {};});
await fileOdds(await readOdds('nfl',nflGames),nflGames,'odds-nfl.json','nfl-alternate-lines.json');

// NHL projected lineups and how each projected line has done together over the last five games.
const html=await fetch(lineupUrl,{signal:AbortSignal.timeout(15000)}).then(r=>r.ok?r.text():'').catch(()=>'');
let lineups=html?parseLineups(html,today):{};
const lineupFile='nhl-lineups-'+today+'.json';
if(!Object.keys(lineups).length&&(slates.nhl[today]||[]).some(upcoming))lineups=await backup(lineupFile,'nhl lineups '+today)||{};
else await save(lineupFile,lineups);
const lineFile=(d,g)=>'nhl-lines-'+d+'-'+g.a+'-'+g.h+'.json';
for(const date of days.slice(0,2)){
  const files=['nhl-lineups-'+date+'.json',...(slates.nhl[date]||[]).map(g=>lineFile(date,g))];
  for(const file of files){
    const prior=await read('live/'+file);
    if(prior!=null)await save(file,prior,'kept');
  }
}
const season=nhlTag(seasonFor('nhl',today));
const [archive,shots]=await Promise.all([read(`nhl-${season}.json`),read(`nhl-shots-${season}.json`)]);
const lineGames=(slates.nhl[today]||[]).filter(g=>lineups[g.a]||lineups[g.h]);
let shiftsMissing=false;
if(lineGames.length&&archive&&shots){
  await pruneShiftCache(archive.schedule,today);
  const load=await shiftReader(season);
  const previousLineups=await read('live/'+lineupFile);
  let i=0;
  await Promise.all(Array.from({length:Math.min(3,lineGames.length)},async()=>{
    while(i<lineGames.length){
      const g=lineGames[i++], teams=Object.fromEntries([g.a,g.h].filter(t=>lineups[t]).map(t=>[t,lineups[t]]));
      const file=lineFile(today,g), {stats,coverage}=await recentLines(teams,{...archive,date:today},shots,load);
      const previous=await read('live/'+file);
      for(const [t,lineup] of Object.entries(teams)){
        const prior=previous?._coverage?.[t], sample=coverage[t], oldLineup=previousLineups?.[t];
        if(prior?.analyzed>sample.analyzed&&Array.isArray(previous[t])&&
          JSON.stringify(prior.games)===JSON.stringify(sample.games)&&
          JSON.stringify([lineup.forwards,lineup.defense])===JSON.stringify([oldLineup?.forwards,oldLineup?.defense])){
          stats[t]=previous[t];
          coverage[t]=prior;
        }
        if(coverage[t].analyzed<sample.games.length)shiftsMissing=true;
      }
      await save(file,{...stats,_coverage:coverage});
    }
  }));
}
if(shiftsMissing||lineGames.length&&(!archive||!shots))note.push('nhl line matchups '+today);

// Small summary for the landing page.
const nflWeek=nextWeek?schedule.filter(g=>g.week===nextWeek.week&&g.id.slice(0,4)===nextWeek.id.slice(0,4)):[];
const firstDay=s=>[today,add(today,1)].find(d=>slates[s][d]?.length)||today;
const nbaDay=firstDay('nba'),nhlDay=firstDay('nhl');
const archiveStamp=await read('archive.json');
// NFL kickoff weather for this week's games (Open-Meteo, no key): temperature, wind, gusts and rain at the stadium.
const weather=await weatherJob;
const needsWeather=nflGames.filter(g=>!weather[g.id]);
if(needsWeather.length){
  note.push('weather nfl ('+needsWeather.length+' forecasts unavailable)');
  const now=Date.now();
  for(const g of needsWeather){
    const prior=previousWeather?.[g.id], stamp=Date.parse(prior?.checked);
    if(prior?.hour===kickoffHour(g.date,g.time)&&stamp<=now&&now-stamp<=6*3600000)weather[g.id]=prior;
  }
}
await save('weather-nfl.json',weather);
await save('manifest.json',{updated:new Date().toISOString(),archive_updated:archiveStamp?.updated||null,
  nba:{date:nbaDay,games:slates.nba[nbaDay]?.length??null},
  nhl:{date:nhlDay,games:slates.nhl[nhlDay]?.length??null,lineups:nhlDay===today?lineupsPosted(lineups,slates.nhl[today]):null,
    firstStart:(slates.nhl[today]||[]).map(g=>g.iso).filter(Boolean).sort()[0]||null},
  nfl:{week:nextWeek?.week??null,games:nflWeek.length||null,left:nflWeek.filter(g=>g.sa==null).length},missing:note,feeds});

await rm(out,{recursive:true,force:true});await rename(tmp,out);
console.log(`Live snapshot: ${Object.keys(slates.nba).length} NBA days, ${Object.keys(slates.nhl).length} NHL days, ${Object.keys(lineups).length} NHL lineups, ${archive&&shots?lineGames.length:0} line-matchup games.${note.length?' Missing: '+note.join(', '):''}`);
