import {kickoff,nflName} from './nfl-availability.mjs';
import {nflOut} from './nfl-workload.mjs';
import {impliedChance,offenseTd} from './nfl-td.mjs';
import {final} from './ui.mjs';
import {thursdayOdds} from './nfl-td-jackpot-estimates.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';

const jackpotQuoteAge=120*60_000;
export const jackpotSlates={Sunday:{weekday:0,minimumOdds:2000},Thursday:{weekday:4,minimumOdds:1000}};
export const tdDefenseMetrics={
  rush:'Rushing TDs',goalLine:'Rush TDs from the 5 or closer',pass:'Receiving TDs',redZonePass:'Receiving TDs from the red zone',
  RB:'RB receiving TDs',WR:'WR receiving TDs',TE:'TE receiving TDs'
};
const metricKeys=Object.keys(tdDefenseMetrics);
const emptyCounts=()=>Object.fromEntries(metricKeys.map(key=>[key,0]));

export function tdDefenseProfile(schedule,events,players,year,week){
  const totals=new Map();
  const entry=code=>{
    if(!totals.has(code))totals.set(code,{games:0,counts:emptyCounts()});
    return totals.get(code);
  };
  for(const game of schedule){
    const plays=events?.[game.id];
    if(+game.id.slice(0,4)!==year||game.week>=week||!final(game)||!plays?.length)continue;
    entry(game.a).games++;
    entry(game.h).games++;
    for(const play of plays){
      const id=offenseTd(play);
      if(!id||![game.a,game.h].includes(play[0]))continue;
      const {counts}=entry(play[0]===game.a?game.h:game.a);
      const yards=play[3],role=players?.[id]?.[1];
      if(play[1]==='run'){
        counts.rush++;
        if(yards>0&&yards<=5)counts.goalLine++;
      }else{
        counts.pass++;
        if(yards>0&&yards<=20)counts.redZonePass++;
        const receiver=role==='FB'?'RB':role;
        if(['RB','WR','TE'].includes(receiver))counts[receiver]++;
      }
    }
  }
  const teamGames=[...totals.values()].reduce((sum,t)=>sum+t.games,0);
  const league=Object.fromEntries(metricKeys.map(key=>[key,teamGames?
    [...totals.values()].reduce((sum,t)=>sum+t.counts[key],0)/teamGames:null]));
  for(const result of totals.values()){
    result.metrics=Object.fromEntries(metricKeys.map(key=>{
      const rate=result.counts[key]/result.games;
      const adjusted=(result.counts[key]+4*league[key])/(result.games+4);
      return [key,{rate,adjusted,rank:null}];
    }));
  }
  const ranked=[...totals.values()].filter(team=>team.games>=3);
  for(const key of metricKeys)for(const team of ranked){
    const m=team.metrics[key];
    m.rank=1+ranked.filter(other=>other.metrics[key].adjusted>m.adjusted+1e-9).length;
  }
  return {teams:totals,league,ranked:ranked.length};
}

export function jackpotBeforeKickoff(game,now,day='Sunday'){
  const start=Date.parse(kickoff(game.date,game.time));
  return new Date(game.date+'T12:00:00Z').getUTCDay()===jackpotSlates[day]?.weekday&&start>now&&!final(game)&&
    !['LIVE','CRIT','IN','STARTED','POST','CANCELED','CANCELLED','POSTPONED','PPD','SUSPENDED'].includes(String(game.status||'').toUpperCase());
}

export function jackpotPrice(value){
  const text=String(value??'').trim();
  const price=/^[+-]?\d+$/.test(text)?Number(text):NaN;
  return Number.isSafeInteger(price)&&impliedChance(price)!=null?price:null;
}

export const jackpotKey=row=>row.game.id+'|'+row.id;
const nameKey=(game,name)=>game.id+'|'+nflName(name);
function matchingQuote(row,quotes,provider,allowName){
  const {game,p,team,id}=row;
  // Quotes arrive newest first. Require a matching ID when supplied and decline ambiguous names.
  return quotes.find(q=>provider.test(q.provider||'')&&q.date===game.date&&q.a===game.a&&q.h===game.h&&
    (!q.game||String(q.game)===String(game.id))&&(!q.team||q.team===team)&&
    (q.id!=null?String(q.id)===String(id):allowName&&nflName(q.player)===nflName(p.name)))??null;
}
export function jackpotCandidates(rows,quotes,entered,now,day='Sunday'){
  const candidates=rows.filter(row=>jackpotBeforeKickoff(row.game,now,day)&&row.p?.name&&row.p.name!=='Unknown player'&&
    Number.isFinite(row.anytime)&&row.anytime>0&&row.anytime<=1&&!nflOut(row.status));
  const names=new Map();
  for(const row of candidates){
    const key=nameKey(row.game,row.p.name);
    names.set(key,(names.get(key)||0)+1);
  }
  const fresh=quotes.filter(q=>{
    if(q.market!=='Anytime TD'||q.line!==.5||jackpotPrice(q.over)==null)return false;
    const at=Date.parse(q.capturedAt);
    return at<=now&&now-at<=jackpotQuoteAge;
  }).sort((a,b)=>Date.parse(b.capturedAt)-Date.parse(a.capturedAt));
  return candidates.map(row=>{
    const allowName=names.get(nameKey(row.game,row.p.name))===1;
    const manual=jackpotPrice(entered[jackpotKey(row)]);
    return {...row,fanatics:manual==null?matchingQuote(row,fresh,/^Fanatics(?: Sportsbook)?$/i,allowName):
      {over:manual,entered:true},reference:matchingQuote(row,fresh,/^Kalshi$/i,allowName)};
  }).sort((a,b)=>b.anytime-a.anytime||a.p.name.localeCompare(b.p.name));
}

// The Kalshi price, less a small margin, predicted graded Anytime TDs better than the TD model, so it sets
// the hit chance when a Kalshi quote exists. The model fills in players without one.
export function tdChance(row){
  const price=jackpotPrice(row.reference?.over);
  const market=price==null?null:marketChance(price,marketMargin.nfl);
  return market==null?{chance:row.anytime,basis:'model'}:{chance:market,basis:'market'};
}
export function jackpotLegs(rows,source,{blocked=new Set(),minimum=0,questionable=false,exactAsk=false}={}){
  return rows.flatMap(row=>{
    const price=jackpotPrice(row[source]?.over);
    const available=!row.status||questionable&&/^questionable$/i.test(row.status);
    const {chance,basis}=tdChance(row);
    if(price==null||!available||blocked.has(String(row.id))||chance<minimum)return [];
    const ask=row[source]?.yes;
    const implied=exactAsk&&typeof ask==='number'&&ask>0&&ask<1?ask:impliedChance(price);
    return [{row,price,decimal:1/implied,chance,basis}];
  }).sort((a,b)=>b.chance-a.chance);
}
export const jackpotLegKey=leg=>jackpotKey(leg.row);
export const jackpotTicketKey=legs=>legs.map(jackpotLegKey).sort().join('~');
const meetsMinimum=(decimal,minimumOdds)=>decimal>=1+minimumOdds/100-1e-10;

export function makeJackpotTicket(legs,minimumOdds=jackpotSlates.Sunday.minimumOdds,coScoring){
  if(legs.length!==3||legs.some(leg=>!leg))return null;
  const [a,b,c]=legs;
  const aId=String(a.row.id),bId=String(b.row.id),cId=String(c.row.id);
  if(aId===bId||aId===cId||bId===cId)return null;
  const aGame=a.row.game.id,bGame=b.row.game.id,cGame=c.row.game.id;
  if(coScoring){
    const estimate=thursdayOdds(legs,coScoring);
    return estimate&&meetsMinimum(estimate.decimal,minimumOdds)?{legs,...estimate}:null;
  }
  if(aGame===bGame||aGame===cGame||bGame===cGame)return null;
  const decimal=legs.reduce((value,leg)=>value*leg.decimal,1);
  if(!meetsMinimum(decimal,minimumOdds))return null;
  return {legs,decimal,chance:legs.reduce((value,leg)=>value*leg.chance,1)};
}

export const compareJackpotTickets=(a,b)=>b.chance-a.chance||b.decimal-a.decimal;

export function findJackpotTickets(eligible,{limit=4,skip=new Set(),minimumOdds=jackpotSlates.Sunday.minimumOdds,coScoring}={}){
  if(limit<=0)return [];
  const tickets=[];
  for(let i=0;i<eligible.length-2;i++){
    const a=eligible[i];
    for(let j=i+1;j<eligible.length-1;j++){
      const b=eligible[j], sameGame=a.row.game.id===b.row.game.id;
      if((!coScoring&&sameGame)||String(a.row.id)===String(b.row.id))continue;
      const pairChance=a.chance*b.chance;
      for(let k=j+1;k<eligible.length;k++){
        const c=eligible[k];
        // A change in game shape can change the dependence adjustment, so search all Thursday combinations.
        if(!coScoring&&tickets.length===limit&&pairChance*c.chance<tickets.at(-1).chance)break;
        const ticket=makeJackpotTicket([a,b,c],minimumOdds,coScoring);
        if(!ticket||skip.size&&skip.has(jackpotTicketKey(ticket.legs)))continue;
        tickets.push(ticket);
        tickets.sort(compareJackpotTickets);
        if(tickets.length>limit)tickets.pop();
      }
    }
  }
  return tickets;
}

export function jackpotReplacements(ticket,previousKey,eligible,minimumOdds=jackpotSlates.Sunday.minimumOdds,coScoring){
  const slot=ticket?.legs.findIndex(leg=>jackpotLegKey(leg)===previousKey)??-1;
  if(slot<0)return [];
  const original=ticket.legs[slot];
  return eligible.flatMap(leg=>{
    if(String(leg.row.id)===String(original.row.id))return [];
    const legs=ticket.legs.with(slot,leg);
    const next=makeJackpotTicket(legs,minimumOdds,coScoring);
    return next?[{leg,ticket:next}]:[];
  }).sort((a,b)=>compareJackpotTickets(a.ticket,b.ticket));
}
