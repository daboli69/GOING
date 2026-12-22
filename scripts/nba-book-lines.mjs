// DraftKings NBA player lines from GOING's licensed odds provider (BALLDONTLIE). DraftKings' terms forbid collecting
// its own site, so nothing here contacts it. Runs only where BALLDONTLIE_API_KEY is set, never in the browser.
import {setTimeout as wait} from 'node:timers/promises';
import {markets} from '../site/nba-parlay-engine.mjs';
import {teamCode} from '../site/market-watch-data.mjs';

const stats={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'Threes'};
const team=value=>teamCode('nba',value);
const american=value=>Number.isSafeInteger(value)&&Math.abs(value)>=100?(value>0?'+':'')+value:null;
const oldest=6*60*60000;   // a row the provider has not confirmed for this long is dropped

// One request at a time, spaced to the plan's limit.
export function bdlReader(key,{fetchImpl=fetch,spacing=process.env.BDL_GOAT_PAID==='true'?250:12500}={}){
  let next=0;
  return async (path,params)=>{
    const url=new URL(path,'https://api.balldontlie.io');
    for(const [k,v] of Object.entries(params))for(const value of Array.isArray(v)?v:[v])url.searchParams.append(k,value);
    const slot=Math.max(next,Date.now());
    next=slot+spacing;
    await wait(Math.max(0,slot-Date.now()));
    const response=await fetchImpl(url,{headers:{Authorization:key,Accept:'application/json'},redirect:'error',
      signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('NBA odds provider returned '+response.status);
    const {data,meta}=await response.json();
    if(!Array.isArray(data))throw new Error('NBA odds provider response was unexpected');
    return {data,more:meta?.next_cursor??null};
  };
}

// Provider game id -> GOING slate game. Both teams and the start time must agree, and only one game may match.
export function joinGames(slate,providerGames,now,{statuses=['FUT'],tolerance=5*60000}={}){
  const matched=new Map();
  for(const game of providerGames){
    const tip=Date.parse(game.datetime);
    if(!Number.isSafeInteger(game.id)||game.postponed||['live','final'].includes(game.status_state)||!(tip>now))continue;
    const a=team(game.visitor_team?.abbreviation),h=team(game.home_team?.abbreviation);
    if(!a||!h)continue;
    const matches=slate.filter(g=>statuses.includes(g.status)&&Date.parse(g.iso)>now&&
      Math.abs(Date.parse(g.iso)-tip)<=tolerance&&team(g.a)===a&&team(g.h)===h);
    if(matches.length===1)matched.set(game.id,matches[0]);
  }
  return matched;
}

// Provider rows -> GOING quotes: `quotes` are the two-sided main lines, `alternates` the "N+" milestones.
export function draftKingsLines(matched,players,offers,now=Date.now()){
  const people=new Map(players.map(p=>[p.id,p])), main=new Map(), alternates=new Map();
  for(const offer of offers){
    const game=matched.get(offer.game_id), p=people.get(offer.player_id), market=stats[offer.prop_type];
    const line=Number(offer.line_value), updated=Date.parse(offer.updated_at), kind=offer.market?.type;
    if(offer.vendor!=='draftkings'||!game||!market||!p?.first_name||!p.last_name||!Number.isFinite(line)||line<0||
      !(updated<=now+60000&&now-updated<=oldest))continue;
    const side=team(p.team?.abbreviation), playerTeam=side===team(game.a)?game.a:side===team(game.h)?game.h:null;
    if(!playerTeam)continue;
    const row={player:(p.first_name+' '+p.last_name).trim(),team:playerTeam,market,date:game.date,a:game.a,h:game.h,
      provider:'DraftKings',capturedAt:new Date(Math.min(updated,now)).toISOString()};
    if(kind==='over_under'){
      const over=american(offer.market.over_odds),under=american(offer.market.under_odds);
      if(!over||!under)continue;
      // The book posts one main line per player and stat. Two different ones cannot be told apart, so neither is used.
      const key=[game.id,p.id,market].join('|');
      main.set(key,main.has(key)?null:{...row,line,over,under});
    }else if(kind==='milestone'){
      const over=american(offer.market.odds??offer.market.yes_odds);
      if(!over||!Number.isSafeInteger(line)||line<1)continue;
      // NBA counts are integers, so N+ is the same bet as Over N-0.5.
      const key=[game.id,p.id,market,line].join('|');
      alternates.set(key,alternates.has(key)?null:{...row,line:line-.5,milestone:line,over});
    }
  }
  return {quotes:[...main.values()].filter(Boolean),alternates:[...alternates.values()].filter(Boolean)};
}

// Both boards for the given slate games. A game whose request fails twice fails the whole board, so callers keep the last
// complete one instead of publishing a slate with a missing game.
export async function readDraftKingsLines(games,{key=process.env.BALLDONTLIE_API_KEY,read,now=()=>Date.now()}={}){
  const none={quotes:[],failed:[]};
  if(!games.length)return {main:none,milestones:none};
  const failed=markets.map(market=>({market})), bad={main:{quotes:[],failed},milestones:{quotes:[],failed}};
  if(!read&&!key){console.warn('DraftKings NBA lines need BALLDONTLIE_API_KEY.');return bad;}
  read??=bdlReader(key);
  const twice=async(path,params)=>{try{return await read(path,params);}catch{return read(path,params);}};
  try{
    const listed=await twice('/nba/v1/games',{'dates[]':[...new Set(games.map(g=>g.date))],per_page:100});
    const matched=joinGames(games,listed.data,now(),{statuses:['FUT','PRE'],tolerance:30*60000});
    if(matched.size<games.length)console.warn('Odds provider matched '+matched.size+' of '+games.length+' NBA games.');
    const boards=await Promise.all([...matched.keys()].map(game_id=>
      twice('/nba/v2/odds/player_props',{game_id,'vendors[]':['draftkings']})));
    const offers=boards.flatMap(b=>b.data), ids=[...new Set(offers.map(o=>o.player_id).filter(Number.isSafeInteger))], players=[];
    for(let i=0;i<ids.length;i+=100)
      players.push(...(await twice('/nba/v1/players',{'player_ids[]':ids.slice(i,i+100),per_page:100})).data);
    const {quotes,alternates}=draftKingsLines(matched,players,offers,now());
    return {main:{quotes,failed:[]},milestones:{quotes:alternates,failed:[]}};
  }catch(e){console.warn('DraftKings NBA lines unavailable: '+e.message);return bad;}
}
