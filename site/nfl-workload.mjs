import {kickoff,nflName,nflTeamCode} from './nfl-availability.mjs';
import {mean,total} from './math.mjs';

const positions=['QB','RB','WR','TE'];
const sleeperRoot='https://api.sleeper.com/projections/nfl';
const statFields={Receiving:'rec_yd',Receptions:'rec',Rushing:'rush_yd','Rush Attempts':'rush_att',
  Passing:'pass_yd','Pass Attempts':'pass_att',Completions:'pass_cmp'};
const stats=[...Object.values(statFields),'rec_tgt'];
const groups={
  QB:[{key:'pass',projected:'pass_att',min:10,markets:['Passing','Pass Attempts','Completions']}],
  RB:[{key:'rush',projected:'rush_att',min:3,markets:['Rushing','Rush Attempts']},
    {key:'targets',projected:'rec_tgt',min:2,markets:['Receiving','Receptions']}],
  WR:[{key:'targets',projected:'rec_tgt',min:2,markets:['Receiving','Receptions']}],
  TE:[{key:'targets',projected:'rec_tgt',min:2,markets:['Receiving','Receptions']}]
};
const perOpportunity={Receiving:['recY','targets',6],Receptions:['rec','targets',6],
  Rushing:['rushY','rush',8],Passing:['passY','pass',10],Completions:['comp','pass',10]};
const key=(date,team,opponent,name)=>[date,team,opponent,nflName(name)].join('|');
export const nflOut=x=>/^(inactive|out|injured reserve|suspen|physically unable|pup|non-football)/i.test(x||'');
const validStat=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;

// Sleeper numbers the playoffs from 1 again, under their own season type. GOING keeps nflverse's weeks (19 to 22).
export const sleeperWeek=week=>week>18?{type:'post',week:week-18}:{type:'regular',week};
export function parseSleeperNfl(rows,season,week,now=Date.now()){
  if(!Array.isArray(rows))return null;
  const players={}, source=sleeperWeek(week);
  for(const r of rows){
    const p=r?.player,name=[p?.first_name,p?.last_name].filter(Boolean).join(' ');
    const updated=r?.updated_at,team=nflTeamCode(r?.team),opponent=nflTeamCode(r?.opponent);
    if(r?.company!=='rotowire'||r.category!=='proj'||r.season_type!==source.type||Number(r.season)!==season||Number(r.week)!==source.week||
      !positions.includes(p?.position)||!nflName(name)||!/^\d{4}-\d{2}-\d{2}$/.test(r.date||'')||!team||!opponent||
      typeof updated!=='number'||!Number.isFinite(updated)||updated<=0||updated>now)continue;
    const values=Object.fromEntries(stats.filter(k=>validStat(r.stats?.[k])).map(k=>[k,r.stats[k]]));
    if(!Object.keys(values).length)continue;
    const id=key(r.date,team,opponent,name);
    if(!players[id]||players[id].updated<updated)players[id]={updated,name,position:p.position,stats:values};
  }
  return Object.keys(players).length?{season,week,players}:null;
}

export async function fetchSleeperNfl(season,week){
  if(!Number.isInteger(season)||!Number.isInteger(week)||week<1||week>22)return null;
  const source=sleeperWeek(week), query=new URLSearchParams({season_type:source.type});
  for(const pos of positions)query.append('position[]',pos);
  try{
    const r=await fetch(`${sleeperRoot}/${season}/${source.week}?${query}`,{signal:AbortSignal.timeout(6500)});
    return r.ok?parseSleeperNfl(await r.json(),season,week):null;
  }catch{return null;}
}

export function mergeSleeperNfl(previous,next){
  if(!next)return previous;
  if(previous?.season!==next.season||previous?.week!==next.week)return next;
  const players={...previous.players};
  let changed=false;
  for(const [id,row] of Object.entries(next.players)){
    if(players[id]&&players[id].updated>=row.updated)continue;
    players[id]=row;changed=true;
  }
  return changed?{...next,players}:previous;
}

// Compare games where the same teammates had already played for this team and then sat.
export function nflReplacementGames(player,absences,players,teamGames,snapsIn){
  const mates=players.filter(p=>absences.includes(p.name));
  if(!mates.length||mates.length!==absences.length)return [];
  const first=mates.map(p=>teamGames.findIndex(id=>p.logs.some(log=>log.game===id)));
  if(first.some(i=>i<0))return [];
  const pastGames=teamGames.slice(Math.max(...first)+1);
  const name=nflName(player.name), mateNames=new Set(mates.map(p=>nflName(p.name)));
  return pastGames.flatMap(game=>{
    const snaps=snapsIn(game);
    const offense=snaps.filter(row=>row[2]>0);
    if(offense.length<11||offense.some(row=>mateNames.has(nflName(row[0])))||
      mates.some(p=>p.logs.some(log=>log.game===game)))return [];
    const played=offense.find(row=>nflName(row[0])===name);
    return played?[{game,snaps:played[2]}]:[];
  });
}

export function nflTeammateGames(player,mates,teamGames,snapsIn){
  const result={withMate:[],withoutMate:[]};
  if(!mates.length)return result;
  const names=new Set(mates.map(p=>nflName(p.name))), name=nflName(player.name);
  const appeared=p=>new Set(p.logs.map(log=>log.game));
  const playerLogs=appeared(player), mateLogs=mates.map(appeared);
  const games=teamGames.map(game=>{
    const offense=new Set(snapsIn(game).filter(row=>row[2]>0).map(row=>nflName(row[0])));
    return {game,offense,played:playerLogs.has(game)||offense.has(name)};
  });
  const first=mates.map((p,i)=>games.findIndex(({game,offense})=>mateLogs[i].has(game)||offense.has(nflName(p.name))));
  if(first.some(i=>i<0))return result;
  for(const {game,offense,played} of games.slice(Math.max(...first))){
    if(!played||offense.size<11)continue;
    const present=mates.filter((p,i)=>offense.has(nflName(p.name))||mateLogs[i].has(game)).length;
    if(present===names.size)result.withMate.push(game);
    if(present===0)result.withoutMate.push(game);
  }
  return result;
}

export function nflTeammateSplit(label,groups,values,allowed=null,prior=new Set()){
  const sample=games=>games.filter(game=>!allowed||allowed.has(game)).map(game=>({game,value:values.get(game)??0}));
  const allWith=sample(groups.withMate), allWithout=sample(groups.withoutMate);
  const freshWith=allWith.filter(g=>!prior.has(g.game)), freshWithout=allWithout.filter(g=>!prior.has(g.game));
  const currentOnly=freshWith.length>=2&&freshWithout.length>=2;
  const withMate=currentOnly?freshWith:allWith, withoutMate=currentOnly?freshWithout:allWithout;
  const withAvg=mean(withMate,g=>g.value), withoutAvg=mean(withoutMate,g=>g.value);
  const n=Math.min(withMate.length,withoutMate.length);
  const priorWith=withMate.length-freshWith.length, priorWithout=withoutMate.length-freshWithout.length;
  const effective=Math.min(withMate.length-priorWith/2,withoutMate.length-priorWithout/2);
  return {name:label,n:withoutMate.length,withN:withMate.length,withAvg,withoutAvg,
    withoutGames:withoutMate,priorWith,priorWithout,delta:n>=2?withoutAvg-withAvg:null,strength:effective/(effective+5)};
}

// How much of a projection comes from RotoWire's number, the rest from GOING's own usage estimate. On 3,819 graded lines (Nov 15 to
// Dec 27, 2026) 75% had a lower average error than the old 25% for every stat, before and after December 10.
export const projectionWeight=.75;
export function nflWorkload(game,team,players,teamGames,report,sleeper,now=Date.now()){
  const statuses=new Map(report.map(r=>[nflName(r.name),r]));
  const status=p=>statuses.get(nflName(p.name));
  const start=Date.parse(kickoff(game.date,game.time));
  const opponent=team===game.a?game.h:game.a;
  const isPregame=Number.isFinite(start)&&start>now&&start<=now+8*86400000&&game.sa==null&&game.sh==null;
  const recent=teamGames.slice(-5),shift=new Map(),touchdownShift=new Map();
  const prefix=[game.date,team,opponent].join('|')+'|';
  const sameSlate=sleeper?.week===game.week&&sleeper?.season===Number(game.id.slice(0,4));
  const fresh=entry=>entry&&entry.updated<=now&&now-entry.updated<=48*3600000;
  const knownNames=new Set(players.map(p=>nflName(p.name)));
  const outside=Object.entries(sameSlate?sleeper.players||{}:{}).flatMap(([id,p])=>{
    if(!id.startsWith(prefix)||!fresh(p))return [];
    const name=id.slice(prefix.length);
    return knownNames.has(name)||nflOut(statuses.get(name)?.status)?[]:[p];
  });
  const external=p=>{
    const entry=sameSlate?sleeper.players?.[key(game.date,team,opponent,p.name)]:null;
    return isPregame&&entry?.position===p.pos&&fresh(entry)?entry:null;
  };
  for(const [position,channels] of Object.entries(groups)){
    if(!isPregame||recent.length<2)break;
    const positionPlayers=players.filter(p=>p.pos===position);
    for(const channel of channels){
      const volume=p=>total(recent,id=>p.logs.find(l=>l.game===id)?.[channel.key])/recent.length;
      const absent=positionPlayers.filter(p=>nflOut(status(p)?.status)&&volume(p)>=channel.min);
      if(!absent.length)continue;
      const candidates=positionPlayers.flatMap(p=>{
        if(nflOut(status(p)?.status))return [];
        const historical=volume(p), projected=external(p)?.stats[channel.projected]??0;
        const weight=Math.max(historical,projected)*(/doubtful/i.test(status(p)?.status||'')?0.25:1);
        return weight>0?[{p,weight,historical}]:[];
      });
      const externalPeers=total(outside.filter(p=>p.position===position),p=>p.stats[channel.projected]);
      const all=total(candidates,r=>r.weight)+externalPeers,vacated=total(absent,volume)*0.75;
      const absences=absent.map(p=>p.name);
      const asOf=Math.max(0,...absent.map(p=>Date.parse(status(p)?.date)).filter(Number.isFinite));
      for(const {p,weight,historical} of candidates){
        const add=vacated*weight/all;
        // A small share of extra work does not justify a change of role.
        if(add<0.5)continue;
        const materialShift=add>=Math.max(channel.min,.35*historical);
        const role={add,absences,asOf,materialShift,opportunityKey:channel.key};
        const priority=add/channel.min;
        if(materialShift&&priority>(touchdownShift.get(p.id)?.priority??0))touchdownShift.set(p.id,{...role,priority});
        for(const market of channel.markets){
          const [value,usage,min]=perOpportunity[market]||[];
          const opportunities=value?total(p.logs,l=>l[usage]):0;
          const multiplier=value&&opportunities>=min?total(p.logs,l=>l[value])/opportunities:value?null:1;
          shift.set(p.id+'|'+market,{...role,multiplier});
        }
      }
    }
  }
  return {status,projection(p,market,baseline,historicalSplit=0,injuryAsOf=0){
    if(!Object.hasOwn(statFields,market)){
      const role=touchdownShift.get(p.id);
      return role?{value:baseline,baseline,absences:role.absences,extraOpportunities:role.add,usageShift:true,
        materialShift:true,opportunityKey:role.opportunityKey}:{value:baseline};
    }
    if(start>now-86400000&&start<=now+8*86400000&&nflOut(status(p)?.status))return {value:null,out:true};
    if(!isPregame)return {value:null};
    const role=shift.get(p.id+'|'+market),entry=external(p);
    const sleeperValue=entry&&entry.updated>=Math.max(injuryAsOf,role?.asOf??0)?entry.stats[statFields[market]]??null:null;
    const hasWorkload=role?.multiplier!=null&&baseline!=null;
    const local=baseline==null?null:baseline+(hasWorkload?role.add*role.multiplier:historicalSplit);
    const weight=projectionWeight;
    const value=sleeperValue==null?local:local==null?sleeperValue:(1-weight)*local+weight*sleeperValue;
    return {value,baseline,local,localWeight:sleeperValue==null?1:local==null?0:1-weight,
      sleeper:sleeperValue,sleeperAt:sleeperValue!=null?new Date(entry.updated).toISOString():null,
      absences:role?.absences??[],extraOpportunities:role?.add??null,usageShift:hasWorkload,
      materialShift:role?.materialShift??false,opportunityKey:role?.opportunityKey??null,
      splitApplied:!hasWorkload&&baseline!=null?historicalSplit:0};
  }};
}
