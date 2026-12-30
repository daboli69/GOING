// GOING UP player-prop picks: which players count, the price each one is matched to and the picks that come out of it.
// The All Props page (nba.mjs) draws these rows and the tracker (scripts/track.mjs) records them. No page code here.
import {mean} from './math.mjs';
import {nbaName} from './nba-names.mjs';
import {propStats} from './nba-role-data.mjs';
import {gameOf,makePick,quoteFor} from './pick-core.mjs';

// Averages 12 minutes or more: below that a player is not in the rotation and gets no prop row.
export const rotationMinutes=12;
export const nbaMarkets=Object.keys(propStats);
export const playedBefore=(logs,day)=>logs.filter(r=>r[1]<day).sort((a,b)=>a[1].localeCompare(b[1]));

// Every player with a game before `day`, with his team on that day.
export function nbaPlayers(archive,day){
  // Past slates keep the team he played for then.
  const moved=archive.roster?.day<=day?archive.roster.players:null;
  return Object.entries(archive.players||{}).map(([id,[name,pos,img,team]])=>{
    const l=playedBefore(archive.pg?.[id]||[],day),a=mean(l,x=>x[8]),reb=mean(l,x=>x[9]);
    const position=pos==='G'?a>=3.2?'PG':'SG':pos==='F'?reb>=5?'PF':'SF':pos;
    const last=l.at(-1)?.[2]||team, now=moved?.[id]||last;
    return {id,name,pos:position,rawPos:pos,img,team:now,...(now!==last?{newTeam:true}:{}),logs:l,gp:l.length,min:mean(l,x=>x[5])};
  }).filter(p=>p.gp);
}

// One row per player and market, priced or not. The page narrows these with its own filters.
export const nbaPropRows=(slate,players,markets=nbaMarkets)=>players.filter(p=>p.min>=rotationMinutes)
  .flatMap(p=>markets.map(m=>({p,m,price:quoteFor('nba',slate,p,m),avg:mean(p.logs,r=>r[propStats[m]])})));

// The sides a row offers. The Under exists only when it is priced; the Over also stands for a line without an Over price.
export function nbaRowPicks(slate,{p,m,price,avg}){
  const over=makePick('nba',slate,p,m,gameOf(slate,p.team),{line:price?.line,side:'Over',odds:price?.over,average:avg});
  return {over,under:price?.under!=null?{...over,side:'Under',odds:price.under}:null};
}

// The tools the tracker records, as jobs it can run one by one (see scripts/pick-capture.mjs).
export const nbaCaptures=slate=>[{tool:'nba-props',markets:nbaMarkets,run:()=>{
  const players=nbaPlayers(slate.data,slate.day).filter(p=>gameOf(slate,p.team));
  const bench=players.filter(p=>p.min!=null&&p.min<rotationMinutes).flatMap(p=>nbaMarkets.map(m=>({p,m,price:quoteFor('nba',slate,p,m)}))).filter(row=>row.price);
  return [...nbaPropRows(slate,players).flatMap(row=>{
    const {over,under}=nbaRowPicks(slate,row);
    return under?[over,under]:[over];
  }),...bench.map(row=>({...nbaRowPicks(slate,row).over,skip:'not in the rotation'}))];
}}];

// Does the archive still hold this player? Every recorded pick came from it, so a missing player means it is damaged.
export const nbaKnows=(archive,id)=>!!archive.players?.[id]&&!!archive.pg?.[id]?.length;

// The final stat for a pick: null when it is not known yet, undefined when GOING cannot grade the bet.
export function nbaResult(archive,p){
  if(p.slip){
    // A bet from your slip knows the player's name, the teams and the date, not the box score's ids.
    if(p.slip.a){const row=(archive.tg?.[p.slip.h]||[]).find(r=>r[1]===p.date&&r[2]===p.slip.a);if(!row)return null;
      return p.market==='Total'?row[4]+row[5]:['Spread','Moneyline'].includes(p.market)?(p.side===p.slip.h?row[4]-row[5]:row[5]-row[4]):undefined;}
    const keys=String(p.market).split('+').map(k=>propStats[({Pts:'Points',Reb:'Rebounds',Ast:'Assists'})[k]??k]);
    if(keys.some(k=>k==null))return undefined;
    const id=Object.keys(archive.players||{}).find(k=>nbaName(archive.players[k][0])===nbaName(p.slip.player)), row=(archive.pg?.[id]||[]).find(r=>r[1]===p.date);
    return row?keys.reduce((n,k)=>n+(row[k]||0),0):null;
  }
  const idx=propStats[p.market];if(idx==null)return null;
  return (archive.pg?.[p.id]||[]).find(r=>r[0]===p.game)?.[idx]??null;
}
