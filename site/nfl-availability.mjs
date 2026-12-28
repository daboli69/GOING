import {sportPath,compactInjuries} from './feeds.mjs';
import {nflNicknames} from './nfl-names.mjs';

// ESPN's web host allows these requests from the published site.
const root='https://site.web.api.espn.com/apis/site/v2/sports/'+sportPath.nfl;
const minute=60000,day=1440*minute;
export const nflTeamCode=code=>({LAR:'LA',WSH:'WAS',JAC:'JAX'}[code]||code);
const instant=ms=>new Date(ms).toISOString();
const eastern=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
// Convert nflverse's Eastern wall clock to an instant with the offset in effect on game day.
export function kickoff(date,time){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!/^\d{1,2}:\d{2}$/.test(time||''))return null;
  const [y,m,d]=date.split('-').map(Number),[hh,mm]=time.split(':').map(Number),guess=Date.UTC(y,m-1,d,hh,mm);
  const parts=Object.fromEntries(eastern.formatToParts(guess).map(x=>[x.type,x.value]));
  const local=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour%24,+parts.minute);
  return instant(guess-(local-guess));
}
const nflNames=new Map();
// One feed's nickname for a player another feed lists by his full name (play-by-play against snap counts and prices).
const nicknames=Object.fromEntries(Object.entries(nflNicknames).map(pair=>pair.map(name=>name.replaceAll(' ',''))));
export function nflName(x){
  let name=nflNames.get(x);
  if(name===undefined)nflNames.set(x,name=String(x||'').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase().replace(/(jr|sr|ii|iii|iv|v)$/,'')),
    nicknames[name]&&nflNames.set(x,name=nicknames[name]);
  return name;
}
export const upcomingNflGames=(games,now)=>games.filter(g=>{
  if(g.sa!=null||g.sh!=null||['FINAL','OFF','LIVE','CRIT'].includes(g.status))return false;
  const start=Date.parse(kickoff(g.date,g.time));
  return start>now&&start<=now+8*day;
});

const gameStatuses={out:'Out',doubtful:'Doubtful',questionable:'Questionable',active:'Active'};

function applyReport(rows){
  const merged=new Map();
  for(const row of rows){
    const key=nflName(row.name), old=merged.get(key);
    const older=old?.date&&(!row.date||Date.parse(old.date)>Date.parse(row.date));
    const inactivePriority=old&&(old.status==='Inactive')!==(row.status==='Inactive');
    if(!old||(inactivePriority?row.status==='Inactive':!older))merged.set(key,row);
  }
  return [...merged.values()];
}

export function gameAvailability(game,payload,now){
  const header=payload?.header?.competitions?.find(c=>String(c.id)===String(game.espn));
  if(!header)return null;
  const start=Date.parse(kickoff(game.date,game.time)),teams={};
  if(!Number.isFinite(start))return null;
  for(const entry of payload.injuries||[]){
    const code=nflTeamCode(entry.team?.abbreviation);
    if(code!==game.a&&code!==game.h)continue;
    const rows=(entry.injuries||[]).flatMap(i=>{
      const published=Date.parse(i.date);
      const status=i.details?.fantasyStatus?.abbreviation==='INACTIVE'?'Inactive':gameStatuses[String(i.status||'').toLowerCase()];
      if(!status||published<start-day||!(published<=now)||!i.athlete?.displayName)return [];
      return [{name:i.athlete.displayName,pos:i.athlete.position?.abbreviation,status,date:i.date,detail:i.shortComment}];
    });
    if(rows.length)teams[code]=rows;
  }
  return Object.keys(teams).length?teams:null;
}

export function gameInactives(game,payload,now){
  const card=gameAvailability(game,payload,now);
  if(!card)return null;
  const inactive=Object.fromEntries(Object.entries(card).flatMap(([team,rows])=>{
    const confirmed=rows.filter(row=>row.status==='Inactive');
    return confirmed.length?[[team,confirmed]]:[];
  }));
  return Object.keys(inactive).length?inactive:null;
}

export function nflInjuryContext(availability,injuries,game,team,opponent,teamName){
  const card=availability?.games?.[game.id]||{};
  const reportFor=code=>{
    const general=injuries[teamName(code)]||[];
    return applyReport([...general,...(card[code]||[])]);
  };
  return {report:reportFor(team),oppReport:reportFor(opponent),
    inactivesPosted:!!card[team]?.some(row=>row.status==='Inactive'),hasReport:Object.hasOwn(injuries,teamName(team))||!!card[team]?.length};
}

async function readJson(url){
  const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(7000)});
  if(!response.ok)return null;
  return response.json();
}
export async function refreshNflAvailability(games,previous,{now=Date.now(),read=readJson}={}){
  const upcoming=upcomingNflGames(games,now);
  const activeIds=new Set(upcoming.map(g=>g.id));
  const applicable=Object.fromEntries(Object.entries(previous?.games||{}).filter(([id])=>activeIds.has(id)));
  const queries=upcoming.filter(g=>/^\d+$/.test(g.espn||'')&&Date.parse(kickoff(g.date,g.time))-now<=110*minute);
  const [league,...cards]=await Promise.all([read(root+'/injuries').catch(()=>null),
    ...queries.map(g=>read(root+'/summary?event='+g.espn).catch(()=>null))]);
  for(const [i,payload] of cards.entries()){
    const card=gameAvailability(queries[i],payload,now);
    if(!card)continue;
    const saved={...applicable[queries[i].id]};
    for(const [team,rows] of Object.entries(card))saved[team]=applyReport([...(saved[team]||[]),...rows]);
    applicable[queries[i].id]=saved;
  }
  const reportTime=Date.parse(league?.timestamp),prevTime=Date.parse(previous?.reportAt);
  const hasReport=Array.isArray(league?.injuries)&&league.injuries.some(t=>t.displayName&&Array.isArray(t.injuries));
  const valid=hasReport&&(!Number.isFinite(prevTime)||Number.isFinite(reportTime)&&reportTime>=prevTime);
  if(!hasReport&&!cards.some(p=>p?.header))return previous;
  return {checkedAt:instant(now),reportAt:valid&&Number.isFinite(reportTime)?instant(reportTime):previous?.reportAt??null,
    teams:valid?{...previous?.teams,...compactInjuries(league)}:previous?.teams??{},games:applicable};
}
