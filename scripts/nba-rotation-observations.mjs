import {marketName,readInParallel} from './market-data.mjs';
import {parseNbaFinal} from './nba-finals.mjs';
import {loadVerifiedNbaInactives} from './nba-inactives.mjs';
import {nbaRotation} from '../site/nba-rotation-data.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {currentStint} from '../site/nba-role-data.mjs';
import {dateKey} from '../site/ui.mjs';
import {roleMinutes,roleValues} from './nba-joint-rotation.mjs';

export function pregameReports(payload,now){
  const reported=Date.parse(payload?.timestamp);
  if(!Array.isArray(payload?.injuries)||!(reported<=now&&reported>=now-35*60000))return null;
  return {
    timestamp:payload.timestamp,
    teams:Object.fromEntries(payload.injuries.filter(t=>t.displayName&&Array.isArray(t.injuries)).map(t=>[
      t.displayName,t.injuries.filter(i=>i.athlete?.displayName).map(i=>({
        id:i.athlete.id==null?null:String(i.athlete.id),name:i.athlete.displayName,
        status:i.status||'',date:i.date||null
      }))
    ]))
  };
}

const approvedOut=/^(out|injured reserve|suspension|suspended)$/i;
const approvedIn=/^(available|active|in)$/i;

export function expectedRotation(roster,team,day,teamLogs,report,reportTime){
  if(!Array.isArray(report))return [];
  const recent=new Set(teamLogs.filter(g=>g[1]<day).toSorted((a,b)=>b[1].localeCompare(a[1])).slice(0,6).map(g=>String(g[0])));
  return roster.flatMap(p=>{
    const stint=currentStint(p.logs,team,day);
    if(!stint.length)return [];
    const named=report.filter(row=>row.id?row.id===String(p.id):marketName(row.name)===marketName(p.name));
    const agreed=new Set(named.map(row=>row.status.trim()));
    const checked=named.length>0&&named.every(row=>Date.parse(row.date)<=Date.parse(reportTime))&&agreed.size===1;
    const status=checked?named[0].status.trim():'';
    const games=stint.filter(g=>recent.has(String(g[0])));
    const minutes=games.reduce((n,g)=>n+g[5],0)/Math.max(1,recent.size);
    const appearances=stint.slice(-6);
    const typical=appearances.reduce((n,g)=>n+g[5],0)/appearances.length;
    // Include every explicit report status for an established teammate and recent rotation players.
    if(!named.length&&games.length<2)return [];
    const state=approvedOut.test(status)?'out':approvedIn.test(status)?'in':
      named.length?'provisional':minutes>=8?'in':'unknown';
    return [{id:String(p.id),name:p.name,joined:stint[0][1],state,minutes,weight:Math.max(1,state==='out'?typical:minutes),
      basis:checked?'reported':named.length?'unverified report':'recent rotation',status:status||null,
      statusAt:checked?named.map(row=>row.date).sort().at(-1):null}];
  });
}

export function historicalTeam(summary,fixture,team,officialInactive,observedAt){
  const box=parseNbaFinal(summary,fixture.id);
  const norm=code=>teamCode('nba',code);
  if(!box?.players?.size||!(Date.parse(box.tip)<Date.parse(observedAt))||
    dateKey(new Date(box.tip))!==fixture.date||
    ![box.a,box.h].some(code=>norm(code)===norm(team)))return null;
  const side=summary.boxscore?.players?.find(t=>norm(t.team?.abbreviation)===norm(team));
  const group=side?.statistics?.find(row=>row.labels?.includes('MIN'));
  if(!Array.isArray(group?.athletes))return null;
  const rotation=nbaRotation(summary,fixture.id,team);
  const players={}, played={};
  const periods=summary.header?.competitions?.[0]?.status?.period;
  const gameLength=Number.isInteger(periods)&&periods>=4?48+(periods-4)*5:48;
  for(const athlete of group.athletes){
    const id=athlete.athlete?.id;
    if(id==null)continue;
    if(athlete.didNotPlay===true||athlete.didNotDress===true){played[String(id)]=false;continue;}
    const boxMinutes=roleMinutes(athlete.stats?.[group.labels.indexOf('MIN')]);
    const actual=rotation?.totals.get(String(id))/60;
    const minutes=actual>0?actual:boxMinutes;
    if(!(minutes>0))continue;
    played[String(id)]=true;
    const values=roleValues(group.labels,athlete), ratio=48/gameLength;
    players[String(id)]={minutes:minutes*ratio,values:Object.fromEntries(Object.entries(values).map(([stat,v])=>[stat,v*ratio]))};
  }
  return {id:String(fixture.id),date:fixture.date,tip:box.tip,observedAt,team,played,players,
    inactives:[...(officialInactive||[])],source:rotation?'verified substitutions and final box':'final box'};
}

export function propHistory(leg,rotation,history,since){
  return history.flatMap(row=>{
    const player=row.players[String(leg.player)];
    if(!since||row.date<since||!player||!Number.isFinite(player.values[leg.stat]))return [];
    const played={...row.played};
    for(const mate of rotation){
      if(row.date<mate.joined){delete played[mate.id];continue;}
      if(played[mate.id]===undefined&&row.inactives.includes(teamCode('nba',row.team)+'|'+marketName(mate.name)))played[mate.id]=false;
    }
    return [{id:row.id,date:row.date,team:row.team,tip:row.tip,observedAt:row.observedAt,
      played,minutes:player.minutes,value:player.values[leg.stat]}];
  });
}

export async function historyForTeams(teams,tg,day,now,readFinal){
  const fixtures=new Map(), perTeam=new Map();
  for(const team of teams){
    const rows=(tg[team]||[]).filter(g=>g[1]<day).toSorted((a,b)=>b[1].localeCompare(a[1])).slice(0,18);
    perTeam.set(team,rows);
    for(const row of rows)fixtures.set(String(row[0]),row[1]);
  }
  const finals=new Map();
  await readInParallel([...fixtures],async ([id,date])=>{
    const fetched=await readFinal(id);
    const box=parseNbaFinal(fetched?.summary,id);
    if(box?.players?.size&&box.awayScore!=null&&box.homeScore!=null&&Date.parse(box.tip)<now){
      finals.set(id,{...fetched,box,date});
    }
  });
  const inactive=await loadVerifiedNbaInactives(new Map([...finals].map(([id,row])=>[id,row.box])));
  return new Map([...perTeam].map(([team,rows])=>[team,rows.flatMap(r=>{
    const id=String(r[0]), found=finals.get(id);
    const history=found&&historicalTeam(found.summary,{id,date:found.date},team,inactive.get(id),found.observedAt);
    return history?[history]:[];
  })]));
}
