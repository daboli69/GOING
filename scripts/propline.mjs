// PropLine: GOING's odds provider for NBA and NFL sportsbook prices (https://prop-line.com/docs). The key is the GitHub
// Actions secret PROPLINE_API_KEY. It is read here on the server only; nothing in site/ may use it.
// The plan allows 5,000 requests a day, reset at 00:00 UTC. One bulk request returns every upcoming game of a sport.
import {setTimeout as wait} from 'node:timers/promises';
import {mkdirSync,readFileSync,renameSync,statSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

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
// College teams have no short code here: they keep the provider's school name.
export const teamOf=(sport,name)=>sport==='fbs'?String(name??'').trim()||null:nicknames[sport]?.[String(name??'').trim().split(/\s+/).at(-1)]??null;
export const dayET=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
export const american=v=>Number.isSafeInteger(v)&&Math.abs(v)>=100?v:null;
export const signed=v=>v>0?'+'+v:String(v);
export const keyMissing='PROPLINE_API_KEY is not set';

// The day's budget. The alerts and NBA Live come first, so every other job stops while what is left would only just cover them.
// Requests an hour, by Eastern hour: the alerts read two sports every five minutes overnight, every two from 6 AM and every minute from 9 AM
// until the last tip is near. NBA Live reads three times a minute from about 7 PM to 1 AM.
// College football prices for +EV Bets (scripts/college-ev.mjs) are the last part: every five minutes from 9 AM, every ten before.
export const collegePerHour=hour=>hour>=9?12:6;
export const alertsPerHour=hour=>(hour<6||hour>=22?24:hour<9?60:120)+collegePerHour(hour);
export const livePerHour=hour=>hour>=19||hour<1?180:0;
const hourET=t=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(t));
export function needUntil(now,reset,rate=h=>alertsPerHour(h)+livePerHour(h)){
  let sum=0;const step=10*60000;
  for(let t=now;t<reset;t+=step)sum+=rate(hourET(t))*Math.min(step,reset-t)/36e5;
  return Math.ceil(sum);
}

// Jobs of one site refresh share what they read (PROPLINE_SHARED names a folder; see deploy.yml). The first job that needs a sport's prices
// reads every market and book once, and the others take their part from that answer. It also keeps the day's count between jobs.
export const sharedForMin=3;
const sharedDir=()=>process.env.PROPLINE_SHARED?.trim()||null;
const savedJson=(file,maxAge)=>{try{return Date.now()-statSync(file).mtimeMs<maxAge?JSON.parse(readFileSync(file,'utf8')):null;}catch{return null;}};
function saveJson(dir,name,value){try{mkdirSync(dir,{recursive:true});writeFileSync(join(dir,name+'.tmp'),JSON.stringify(value));renameSync(join(dir,name+'.tmp'),join(dir,name));}catch(e){console.log('::warning::A shared price read was not saved: '+e.message);}}
export async function sharedRead(read,path,params){
  const dir=sharedDir(), name=dir&&createHash('sha256').update(JSON.stringify([path,params])).digest('hex').slice(0,16)+'.json';
  const kept=dir&&savedJson(join(dir,name),sharedForMin*60000);
  if(kept)return kept;
  const value=await read(path,params);
  if(dir)saveJson(dir,name,value);
  return value;
}

// read(path, params, body) -> parsed JSON. A busy answer (429, 503) or a dropped connection is retried after the wait the
// provider asks for. `reserve` leaves that many of the day's requests for other jobs, and `behind` also what the alerts and NBA Live need until the reset.
export function proplineReader(key,{fetchImpl=fetch,reserve=0,behind=false,tries=3,timeout=30000,sleep=wait}={}){
  if(!key)throw new Error(keyMissing);
  const read=async(path,params={},body)=>{
    const u=read.usage;
    if(u&&Date.now()<u.reset&&u.remaining<=(typeof reserve==='function'?reserve(Date.now(),u.reset):reserve)+(behind?needUntil(Date.now(),u.reset):0))throw new Error('the odds provider’s daily limit is nearly used ('+u.remaining+' requests left)');
    const url=new URL(path,host);
    for(const [k,v] of Object.entries(params))if(v!=null)url.searchParams.set(k,Array.isArray(v)?v.join(','):v);
    for(let i=1;;i++){
      let response, failure='no answer', delay=i*1000, again=true;
      try{
        response=await fetchImpl(url,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(timeout),
          headers:{'X-API-Key':key,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
        const n=k=>Number(response.headers?.get('x-daily-'+k)??NaN);
        if(Number.isFinite(n('remaining')))read.usage={limit:n('limit'),used:n('used'),remaining:n('remaining'),reset:n('reset')*1000};
        if(read.usage&&sharedDir())saveJson(sharedDir(),'usage.json',read.usage);
        if(response.ok)return await response.json();
        failure='HTTP '+response.status;again=response.status===429||response.status>=500;
        delay=1000*(Number(response.headers?.get('retry-after'))||i);
      }catch(e){if(e instanceof SyntaxError)failure='an unreadable answer';}
      if(!again||i>=tries||delay>15000)throw Object.assign(new Error('the odds provider returned '+failure),{status:response?.status});
      await sleep(delay);
    }
  };
  read.usage=sharedDir()?savedJson(join(sharedDir(),'usage.json'),60*60000):null;
  return read;
}
// `ids` also asks for the books' own numbers of each bet, which the bet slip links need (site/bet-slip.mjs).
export const wholeBoard={
  books:['draftkings','fanatics','fanduel','betmgm','betrivers','hardrock','thescorebet','pinnacle','kalshi','bovada'],   // the provider takes ten at a time
  nba:['player_points','player_rebounds','player_assists','player_threes','player_points_rebounds_assists','player_steals','player_blocks','player_double_double',
    'player_triple_double','h2h','spreads','totals','player_first_basket','player_first_field_goal','player_most_pra','player_points_rebounds','player_points_assists',
    'player_rebounds_assists','player_blocks_steals'],
  nfl:['player_pass_yds','player_rush_yds','player_reception_yds','player_receptions','player_pass_tds','player_anytime_td','player_2plus_td','player_1st_td','h2h',
    'spreads','totals','player_rush_attempts','player_pass_attempts','player_pass_completions','player_pass_interceptions']
};
const list=x=>Array.isArray(x)?x:String(x??'').split(',').filter(Boolean);
// The part of a whole board that a smaller request would have returned.
export function partOf(events,markets,bookmakers,period,ids){
  const m=new Set(list(markets)), b=new Set(list(bookmakers));
  return events.map(e=>({...e,bookmakers:(e.bookmakers||[]).filter(x=>b.has(x.key)).map(x=>({...x,markets:(x.markets||[]).filter(y=>m.has(y.key)&&(period==='all'||(y.period??null)===(period??null)))
    .map(y=>ids?y:{...y,outcomes:(y.outcomes||[]).map(({book_outcome_id,book_market_id,...o})=>o)})})).filter(x=>x.markets.length)})).filter(e=>e.bookmakers.length);
}
export async function readBoard(read,sport,markets,bookmakers,period,ids){
  const whole=wholeBoard[sport];
  if(sharedDir()&&whole&&bookmakers&&list(markets).every(m=>whole.includes(m))&&list(bookmakers).every(b=>wholeBoard.books.includes(b))){
    const events=await sharedRead(read,'sports/'+sportKey[sport]+'/odds',{markets:whole,bookmakers:wholeBoard.books,period:'all',includeBookIds:'true'});
    if(!Array.isArray(events))throw new Error('the odds provider’s answer was unexpected');
    return partOf(events,markets,bookmakers,period,ids);
  }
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
// Some books say "Nebraska", others "Nebraska Cornhuskers". The longer school wins, so "Miami (OH) RedHawks" is not Miami.
// Kalshi writes "Iowa St.", Pinnacle "Mississippi" for Ole Miss.
const school=name=>String(name??'').trim().replace(/ St\.(?=$| )/,' State').replace(/^Mississippi(?=$| Rebels)/,'Ole Miss');
export const schoolIn=(game,name)=>[game.a,game.h].filter(t=>(school(name)+' ').startsWith(school(t)+' ')).sort((x,y)=>y.length-x.length)[0]??null;
export function gameLeg(sport,game,market,outcome){
  if(market.key==='totals'){
    const about=market.team?teamOf(sport,market.team):game.a+'@'+game.h;
    if(!about||market.team&&![game.a,game.h].includes(about)||!['Over','Under'].includes(outcome.name)||!Number.isFinite(outcome.point))return null;
    return {player:about,side:outcome.name,line:outcome.point,kind:'over_under'};
  }
  const team=sport==='fbs'?schoolIn(game,outcome.name):teamOf(sport,outcome.name), point=market.key==='h2h'?0:outcome.point;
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
