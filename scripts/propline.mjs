// PropLine: GOING's odds provider for NBA and NFL sportsbook prices (https://prop-line.com/docs). The key is the GitHub
// Actions secret PROPLINE_API_KEY. It is read here on the server only; nothing in site/ may use it.
// The plan allows 5,000 requests a day, reset at 00:00 UTC. One bulk request returns every upcoming game of a sport.
import {setTimeout as wait} from 'node:timers/promises';

const host='https://api.prop-line.com/v1/';
export const sportKey={nba:'basketball_nba',nfl:'football_nfl',fbs:'football_ncaaf'};
const nicknames={
  nba:{Hawks:'ATL',Celtics:'BOS',Nets:'BKN',Hornets:'CHA',Bulls:'CHI',Cavaliers:'CLE',Mavericks:'DAL',Nuggets:'DEN',Pistons:'DET',Warriors:'GSW',
    Rockets:'HOU',Pacers:'IND',Clippers:'LAC',Lakers:'LAL',Grizzlies:'MEM',Heat:'MIA',Bucks:'MIL',Timberwolves:'MIN',Pelicans:'NO',Knicks:'NYK',
    Thunder:'OKC',Magic:'ORL','76ers':'PHI',Suns:'PHX',Blazers:'POR',Kings:'SAC',Spurs:'SAS',Raptors:'TOR',Jazz:'UTAH',Wizards:'WSH'},
  nfl:{Cardinals:'ARI',Falcons:'ATL',Ravens:'BAL',Bills:'BUF',Panthers:'CAR',Bears:'CHI',Bengals:'CIN',Browns:'CLE',Cowboys:'DAL',Broncos:'DEN',
    Lions:'DET',Packers:'GB',Texans:'HOU',Colts:'IND',Jaguars:'JAX',Chiefs:'KC',Raiders:'LV',Chargers:'LAC',Rams:'LA',Dolphins:'MIA',Vikings:'MIN',
    Patriots:'NE',Saints:'NO',Giants:'NYG',Jets:'NYJ',Eagles:'PHI',Steelers:'PIT','49ers':'SF',Seahawks:'SEA',Buccaneers:'TB',Titans:'TEN',Commanders:'WAS'}
};
export const teamOf=(sport,name)=>nicknames[sport]?.[String(name??'').trim().split(/\s+/).at(-1)]??null;
export const dayET=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
export const american=v=>Number.isSafeInteger(v)&&Math.abs(v)>=100?v:null;
export const signed=v=>v>0?'+'+v:String(v);
export const keyMissing='PROPLINE_API_KEY is not set';

// read(path, params, body) -> parsed JSON. A busy answer (429, 503) or a dropped connection is retried after the wait the
// provider asks for. `reserve` leaves that many of the day's requests for other jobs.
export function proplineReader(key,{fetchImpl=fetch,reserve=0,tries=3,timeout=30000,sleep=wait}={}){
  if(!key)throw new Error(keyMissing);
  const read=async(path,params={},body)=>{
    const u=read.usage;
    if(u&&u.remaining<=reserve&&Date.now()<u.reset)throw new Error('the odds provider’s daily limit is nearly used ('+u.remaining+' requests left)');
    const url=new URL(path,host);
    for(const [k,v] of Object.entries(params))if(v!=null)url.searchParams.set(k,Array.isArray(v)?v.join(','):v);
    for(let i=1;;i++){
      let response, failure='no answer', delay=i*1000, again=true;
      try{
        response=await fetchImpl(url,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(timeout),
          headers:{'X-API-Key':key,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        const n=k=>Number(response.headers?.get('x-daily-'+k)??NaN);
        if(Number.isFinite(n('remaining')))read.usage={limit:n('limit'),used:n('used'),remaining:n('remaining'),reset:n('reset')*1000};
        if(response.ok)return await response.json();
        failure='HTTP '+response.status;again=response.status===429||response.status>=500;
        delay=1000*(Number(response.headers?.get('retry-after'))||i);
      }catch(e){if(e instanceof SyntaxError)failure='an unreadable answer';}
      if(!again||i>=tries||delay>15000)throw Object.assign(new Error('the odds provider returned '+failure),{status:response?.status});
      await sleep(delay);
    }
  };
  read.usage=null;
  return read;
}
// `ids` also asks for the books' own numbers of each bet, which the bet slip links need (site/bet-slip.mjs).
export async function readBoard(read,sport,markets,bookmakers,period,ids){
  const events=await read('sports/'+sportKey[sport]+'/odds',{markets,bookmakers,period,includeBookIds:ids?'true':null});
  if(!Array.isArray(events))throw new Error('the odds provider’s answer was unexpected');
  return events;
}

// One outcome -> which side of which line it is. "15+ Points" is Over 14.5. Yes/No and a bare player name are the 0.5 line.
export function legOf(outcome){
  const name=String(outcome.name??''), about=String(outcome.description??'').trim(), steps=name.match(/^(\d+)\+/);
  if(name==='Over'||name==='Under')return about&&Number.isFinite(outcome.point)?{player:about,side:name,line:outcome.point,kind:'over_under'}:null;
  if(name==='Yes'||name==='No')return about?{player:about,side:name==='Yes'?'Over':'Under',line:.5,kind:'yes'}:null;
  if(steps)return about?{player:about,side:'Over',line:Number(steps[1])-.5,milestone:Number(steps[1]),kind:'milestone'}:null;
  return name&&outcome.point==null?{player:name,side:'Over',line:.5,kind:'yes'}:null;
}
export function gameOf(sport,event){
  const a=teamOf(sport,event.away_team), h=teamOf(sport,event.home_team);
  return a&&h&&Number.isFinite(Date.parse(event.commence_time))?{id:String(event.id),a,h,iso:event.commence_time,date:dayET(event.commence_time)}:null;
}

// Which stat a market is: its key, ':team' for a team total, ':h1' or ':q1' for part of the game.
export const marketId=market=>market.key+(market.key==='totals'&&market.team?':team':'')+(market.period?':'+market.period:'');
export const gameLine=id=>/^(h2h|spreads|totals)(:|$)/.test(id);
// A game line as a player line, so every check in quote-core works on it. A spread or moneyline is the home team's winning margin over
// or under a number (home -4.5 is Over 4.5, away +4.5 is Under 4.5, a moneyline is over or under 0), a total belongs to "AWAY@HOME".
export function gameLeg(sport,game,market,outcome){
  if(market.key==='totals'){
    const about=market.team?teamOf(sport,market.team):game.a+'@'+game.h;
    if(!about||market.team&&![game.a,game.h].includes(about)||!['Over','Under'].includes(outcome.name)||!Number.isFinite(outcome.point))return null;
    return {player:about,side:outcome.name,line:outcome.point,kind:'over_under'};
  }
  const team=teamOf(sport,outcome.name), point=market.key==='h2h'?0:outcome.point;
  if(![game.a,game.h].includes(team)||!Number.isFinite(point))return null;
  return {player:game.h,side:team===game.h?'Over':'Under',line:(team===game.h?-point:point)||0,kind:'over_under'};
}
// "2+ touchdowns" comes as a plain Yes or a bare name, so the number has to come from the market.
const propLeg=(market,outcome)=>{const leg=legOf(outcome), n=market.key?.match(/^player_(\d)plus_td$/)?.[1];return leg&&n?{...leg,line:n-.5}:leg;};
export const legIn=(sport,game,market,outcome)=>gameLine(marketId(market))?gameLeg(sport,game,market,outcome):periodProp(market)?null:propLeg(market,outcome);

// Player prices a book is showing now for games that have not started. A market the book has pulled, a period market and an
// outcome that was missing from the book's latest board are left out.
const goneAfter=2*60000;
// Some books put a first-half or quarter prop under the full-game stat's name; only the text says so.
export const periodProp=market=>!!market.period||/\b(half|quarter|1st|2nd|[1-4]q|[12]h)\b/i.test(market.description??'');
export function propOffers(sport,events,now=Date.now(),{lines=false,live=false}={}){
  const out=[];
  for(const event of events){
    const game=gameOf(sport,event);
    if(!game||event.is_outright||(live?!event.live:event.live||!(Date.parse(game.iso)>now)))continue;
    for(const book of event.bookmakers||[])for(const market of book.markets||[]){
      const line=lines&&gameLine(marketId(market));
      if(market.suspended_at||!line&&(periodProp(market)||!market.key?.startsWith('player_')))continue;
      const board=Date.parse(market.last_update);
      for(const o of market.outcomes||[]){
        const leg=line?gameLeg(sport,game,market,o):propLeg(market,o), price=american(o.price), seen=Date.parse(o.last_seen_at??market.last_update);
        if(!leg||price==null||!(seen<=now+2*60000)||board-seen>goneAfter)continue;
        const team=teamOf(sport,o.player_team);
        if(team&&![game.a,game.h].includes(team))continue;
        out.push({...leg,game,book:book.key,market:line?marketId(market):market.key,american:price,team,...(line?{bet:{selection:o.name,point:o.point??null,period:market.period??null,team:market.team??null}}:{}),playerId:o.player_id??null,
          ...(o.book_outcome_id?{ids:[o.book_outcome_id,o.book_market_id??null,book.book_event_id??null]}:{}),checked:new Date(Math.min(seen,now)).toISOString()});
      }
    }
  }
  // Books spell a name differently ("N. Jokić", "Nikola Jokic"), sometimes within one board. Use one plain spelling per player.
  const names=new Map(), rank=o=>[/^\w\.\s/.test(o.player)?1:0,/[^\x20-\x7e]/.test(o.player)?1:0,o.book==='draftkings'?0:1,-o.player.length].join('|');
  for(const o of out)if(o.playerId){const best=names.get(o.playerId);if(!best||rank(o)<rank(best))names.set(o.playerId,o);}
  return out.map(o=>({...o,player:(names.get(o.playerId)??o).player.normalize('NFD').replace(/[\u0300-\u036f]/g,'')}));
}
// Provider event -> the same game on GOING's schedule. Teams and start time must agree, and only one game may match.
export function joinSlate(sport,slate,events,now,{statuses=['FUT','PRE'],tolerance=30*60000,code=x=>x}={}){
  const matched=new Map();
  for(const event of events){
    const game=gameOf(sport,event), tip=Date.parse(game?.iso);
    if(!game||event.live||!(tip>now))continue;
    const found=slate.filter(g=>statuses.includes(g.status)&&Date.parse(g.iso)>now&&Math.abs(Date.parse(g.iso)-tip)<=tolerance&&code(g.a)===code(game.a)&&code(g.h)===code(game.h));
    if(found.length===1)matched.set(game.id,found[0]);
  }
  return matched;
}
