import {teamCode} from '../site/market-watch-data.mjs';
import {marketName} from './market-data.mjs';

const scheduleUrl='https://cdn.nba.com/static/json/staticData/scheduleLeagueV2_1.json';
const summaryUrl='https://stats.nba.com/stats/boxscoresummaryv3?GameID=';
const nbaHeaders={Referer:'https://www.nba.com/',Origin:'https://www.nba.com',Accept:'application/json'};
const stats=new Set(['Points','Threes','Rebounds','Assists']);
const code=team=>teamCode('nba',team);
const identity=(team,player)=>code(team)+'|'+marketName(player);
const fixture=(tip,a,h)=>Date.parse(tip)+'|'+code(a)+'|'+code(h);
const pending=leg=>!leg.result&&leg.provider==='DraftKings'&&stats.has(leg.stat)&&Number.isFinite(leg.line)&&
  ['Over','Under'].includes(leg.side)&&!!code(leg.team)&&!!marketName(leg.name);

async function json(read,url){
  try{
    const response=await read(url,{signal:AbortSignal.timeout(6500),headers:nbaHeaders});
    return response.ok?await response.json():null;
  }catch{return null;}
}

function checkedNames(summary,game,box){
  const {awayTeam:away,homeTeam:home}=summary||{};
  if(summary?.gameId!==game.gameId||summary.gameStatus!==3||
    fixture(summary.gameTimeUTC,away?.teamTricode,home?.teamTricode)!==fixture(box.tip,box.a,box.h)||
    box.awayScore!==away?.score||box.homeScore!==home?.score)return new Set();
  const matches=new Set();
  for(const team of [away,home]){
    if(!Array.isArray(team.players)||!team.players.length||!Array.isArray(team.inactives))continue;
    const listed=new Set(team.players.map(p=>identity(team.teamTricode,p.name)));
    const counts=new Map();
    for(const player of team.inactives){
      if(!player.firstName||!player.familyName||!Number.isSafeInteger(player.personId)||player.personId<=0)continue;
      const key=identity(team.teamTricode,player.firstName+' '+player.familyName);
      counts.set(key,(counts.get(key)||0)+1);
    }
    for(const [key,count] of counts)if(count===1&&!listed.has(key))matches.add(key);
  }
  return matches;
}

// ESPN's ordinary box may omit scratches entirely. Use the NBA's explicit inactive list on the same verified final.
export async function loadNbaInactives(legs,finals,read=fetch){
  const games=new Map();
  for(const leg of legs){
    if(!pending(leg)||games.has(leg.game))continue;
    const box=finals.get(leg.game);
    if(box?.players?.size&&Number.isFinite(Date.parse(box.tip))&&box.a&&box.h&&
      Number.isSafeInteger(box.awayScore)&&Number.isSafeInteger(box.homeScore))games.set(leg.game,box);
  }
  return loadVerifiedNbaInactives(games,read);
}

export async function loadVerifiedNbaInactives(games,read=fetch){
  const results=new Map();
  if(!games.size)return results;
  const days=(await json(read,scheduleUrl))?.leagueSchedule?.gameDates;
  if(!Array.isArray(days))return results;
  const schedule=new Map();
  for(const day of days)for(const game of day.games||[]){
    if(!/^\d{10}$/.test(game.gameId)||game.gameStatus!==3)continue;
    const key=fixture(game.gameDateTimeUTC,game.awayTeam?.teamTricode,game.homeTeam?.teamTricode);
    schedule.set(key,schedule.has(key)?null:game);
  }
  const matches=[...games].flatMap(([id,box])=>{
    const game=schedule.get(fixture(box.tip,box.a,box.h));
    return game?[[id,box,game]]:[];
  });
  for(let i=0;i<matches.length;i+=5)await Promise.all(matches.slice(i,i+5).map(async ([id,box,game])=>{
    const official=(await json(read,summaryUrl+game.gameId))?.boxScoreSummary;
    results.set(id,checkedNames(official,game,box));
  }));
  return results;
}

export function gradeNbaInactive(leg,box,inactives,now){
  if(!pending(leg)||!box?.players?.size||box.players.has(String(leg.player))||
    !inactives.get(leg.game)?.has(identity(leg.team,leg.name)))return leg;
  return {...leg,value:null,result:'void',graded:new Date(now).toISOString(),resultSource:'NBA official final · Inactive'};
}
