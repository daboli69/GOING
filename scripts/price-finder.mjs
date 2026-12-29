// Price Finder: DraftKings and Fanatics props that pay more than the no-vig chance at the other books, with the best price
// anywhere, the opening price, the player's recent hit rate and same-game pair prices. Writes site/data/price-finder.json.
// Fair chance: the median no-vig chance at three or more other books on the exact line, when they agree within 6 points. This is
// the rule tested in research/nfl-book-lag/RESULTS.md. Only the short list on the page is published, never the full board.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {ESPN,sportPath,compactInjuries} from '../site/feeds.mjs';
import {dec,imp,injuryLevels,normName} from '../site/quote-core.mjs';
import {keyMissing,legOf,propOffers,proplineReader,readBoard,sportKey,teamOf} from './propline.mjs';
import {stats} from './propline-quotes.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
export const bookNames={draftkings:'DraftKings',fanatics:'Fanatics',fanduel:'FanDuel',betmgm:'BetMGM',betrivers:'BetRivers',hardrock:'Hard Rock',
  thescorebet:'theScore',pinnacle:'Pinnacle',kalshi:'Kalshi',bovada:'Bovada',unibet:'Unibet',novig:'Novig',betonlineag:'BetOnline',lowvig:'LowVig'};
const mine=new Set(['draftkings','fanatics']), noTicket=new Set(['pinnacle','kalshi']);   // read for the fair chance, not shown as a place to bet
export const RULES={books:3,agree:.06,minEv:0,maxEv:.15,leadMin:20,maxAgeMin:15,rows:25,pairs:3,everyMin:25,nightEveryMin:55,days:4};
const median=v=>{const s=[...v].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2;};
const lineKey=o=>[o.game.id,o.market,o.player,o.line].join('|');

export function findPrices(sport,events,{now=Date.now(),injuries,rules=RULES}={}){
  const hurt=injuryLevels(injuries,name=>teamOf(sport,name)), teams=o=>[o.game.a,o.game.h], lines=new Map();
  for(const o of propOffers(sport,events,now)){
    const start=Date.parse(o.game.iso)-now;
    if(!stats[sport][o.market]||now-Date.parse(o.checked)>rules.maxAgeMin*60000||start<rules.leadMin*60000||start>rules.days*864e5)continue;
    const line=lines.get(lineKey(o))??lines.set(lineKey(o),{Over:new Map(),Under:new Map()}).get(lineKey(o)), old=line[o.side].get(o.book);
    if(!old||dec(o.american)>dec(old.american))line[o.side].set(o.book,o);
  }
  const rows=[];
  for(const line of lines.values()){
    const fair=new Map();
    for(const [book,over] of line.Over){
      const under=line.Under.get(book);if(!under)continue;
      const a=imp(over.american), b=imp(under.american);
      if(a+b>=.98&&a+b<=1.16)fair.set(book,a/(a+b));
    }
    for(const side of ['Over','Under'])for(const [book,o] of line[side]){
      if(!mine.has(book)||hurt(o.player,teams(o))==='out')continue;
      const others=[...fair].filter(([b])=>b!==book).map(([,p])=>p);
      if(others.length<rules.books||Math.max(...others)-Math.min(...others)>rules.agree)continue;
      const chance=side==='Over'?median(others):1-median(others), ev=chance*dec(o.american)-1;
      if(ev<rules.minEv||ev>rules.maxEv)continue;
      const best=[...line[side].values()].filter(x=>!noTicket.has(x.book)).sort((x,y)=>dec(y.american)-dec(x.american))[0];
      rows.push({event:o.game.id,game:o.game.a+'@'+o.game.h,tip:o.game.iso,player:o.player,playerId:o.playerId,team:o.team,market:o.market,stat:stats[sport][o.market],
        side,line:o.line,milestone:o.milestone??null,book:bookNames[book],american:o.american,fair:+chance.toFixed(4),ev:+ev.toFixed(4),books:others.length,checked:o.checked,
        best:{book:bookNames[best.book]??best.book,american:best.american},questionable:hurt(o.player,teams(o))==='questionable'});
    }
  }
  // One row per bet: the better of the two books.
  const top=new Map();
  for(const r of rows.sort((a,b)=>b.ev-a.ev)){const k=[r.event,r.market,r.player,r.side,r.line].join('|');if(!top.has(k))top.set(k,r);}
  return [...top.values()].slice(0,rules.rows);
}
// Opening price of one row from the closing-lines answer: the first price the provider saw for that book.
export function opening(row,event){
  const book=Object.entries(bookNames).find(([,name])=>name===row.book)[0];
  for(const market of event?.bookmakers?.find(b=>b.key===book)?.markets||[])if(market.key===row.market&&!market.period)for(const o of market.outcomes||[]){
    const now=legOf(o);if(!now||normName(now.player)!==normName(row.player)||now.side!==row.side||now.line!==row.line||(now.milestone??null)!==row.milestone||o.opening_price==null)continue;
    const then=legOf({...o,point:o.opening_point??o.point});
    return {american:o.opening_price,line:then?.line??row.line,at:o.opening_at};
  }
  return null;
}
export function hitRate(row,trend){
  const m=trend?.markets?.find(x=>x.market===row.market), w=m?.last_10??m?.last_5;
  return w?.games?{over:w.over,games:w.games,average:m.avg_actual,line:m.recent_line}:null;
}
// The two best rows of a game that belong to different players.
export function pairs(rows,max=RULES.pairs){
  const out=[];
  for(const event of new Set(rows.map(r=>r.event))){
    const list=rows.filter(r=>r.event===event), first=list[0], second=list.find(r=>normName(r.player)!==normName(first.player));
    if(second)out.push([first,second]);
  }
  return out.slice(0,max);
}
export const slipLeg=row=>row.market==='player_anytime_td'?{market:row.market,name:row.player,description:row.player}:{market:row.market,name:row.side,description:row.player,point:row.line};

async function build(sport,read,before,now){
  const [events,injuries]=await Promise.all([readBoard(read,sport,Object.keys(stats[sport]),Object.keys(bookNames).slice(0,10)),
    fetch(`${ESPN}/${sportPath[sport]}/injuries`,{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null)]);
  if(!Array.isArray(injuries?.injuries))throw new Error('the injury report could not be read');
  const rows=findPrices(sport,events,{now,injuries:compactInjuries(injuries)}), base='sports/'+sportKey[sport];
  const quiet=run=>run().catch(e=>{console.log('Price Finder, '+sport+': '+e.message);return null;});
  // Openings and hit rates change slowly: the last build's answers are reused for the same bet on the same day.
  const day=new Date(now).toISOString().slice(0,10), id=r=>[r.event,r.market,r.player,r.side,r.line,r.book].join('|');
  const old=new Map(before?.day===day?(before[sport]?.rows||[]).map(r=>[id(r),r]):[]), need=rows.filter(r=>!old.has(id(r))||old.get(id(r)).failed);
  for(const r of rows){const o=old.get(id(r));if(o)Object.assign(r,{open:o.open,trend:o.trend});}
  // A lookup that failed is tried again on the next build. One that found nothing is not.
  await Promise.all([...new Set(need.map(r=>r.event))].map(async event=>{
    const list=need.filter(r=>r.event===event), answer=await quiet(()=>read(`${base}/events/${event}/odds/closing`,{markets:[...new Set(list.map(r=>r.market))],bookmakers:'draftkings,fanatics'}));
    for(const r of list){if(answer)r.open=opening(r,answer);else{r.open??=null;r.failed=true;}}
  }));
  const people=new Map();
  await Promise.all(need.map(async r=>{
    const who=(r.playerId??r.player)+'|'+r.market;
    if(!people.has(who))people.set(who,quiet(()=>read(`${base}/players/${encodeURIComponent(r.playerId??r.player)}/trends`,{market:r.market})));
    const found=await people.get(who);
    if(found)r.trend=hitRate(r,found);else{r.trend??=null;r.failed=true;}
  }));
  const games=[];
  for(const pair of pairs(rows)){
    const answer=await quiet(()=>read(`${base}/events/${pair[0].event}/sgp`,{},{bookmaker:'all',legs:pair.map(slipLeg)}));
    const quotes=(answer?.quotes||[]).filter(q=>q.quoted&&q.sgp_price!=null).map(q=>({book:bookNames[q.bookmaker]??q.bookmaker_title??q.bookmaker,american:q.sgp_price}))
      .sort((a,b)=>dec(b.american)-dec(a.american));
    if(quotes.length)games.push({game:pair[0].game,tip:pair[0].tip,legs:pair.map(r=>({player:r.player,stat:r.stat,side:r.side,line:r.line})),fair:+(pair[0].fair*pair[1].fair).toFixed(4),quotes});
  }
  return {updated:new Date(now).toISOString(),rows,pairs:games};
}
async function main(){
  const key=process.env.PROPLINE_API_KEY, file=join(data,'price-finder.json'), now=Date.now();
  if(!key){console.log('Price Finder: '+keyMissing+'.');return;}
  // A fresh checkout has no earlier build, so the published one is used.
  const before=await readFile(file,'utf8').then(JSON.parse).catch(()=>fetch('https://goingplaybook.com/data/price-finder.json',{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null));
  // From midnight to 7 AM about once an hour, which leaves the day's requests for the overnight Book Lag checks.
  const hour=Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(now)), every=hour<7?RULES.nightEveryMin:RULES.everyMin;
  if(now-Date.parse(before?.updated)<every*60000){await writeFile(file,JSON.stringify(before));console.log('Price Finder was built in the last '+every+' minutes.');return;}
  // It asks the most of the page jobs (each bet's opening price, hit rate and parlay price), so it also leaves 25 an hour for the others.
  const read=proplineReader(key,{reserve:(now,reset)=>100+25*(reset-now)/36e5,behind:true,timeout:90000}), out={updated:new Date(now).toISOString(),day:new Date(now).toISOString().slice(0,10)};
  // The sport read longest ago goes first, so a day short on requests does not always leave out the same one.
  for(const sport of ['nba','nfl'].sort((x,y)=>String(before?.[x]?.updated??'').localeCompare(String(before?.[y]?.updated??''))))try{out[sport]=await build(sport,read,before,now);}
    catch(e){console.log('::warning::Price Finder, '+sport+': '+e.message);if(before?.[sport])out[sport]=before[sport];}
  if(!out.nba&&!out.nfl)throw new Error('Price Finder could not read either sport.');
  await mkdir(data,{recursive:true});
  await writeFile(file+'.tmp',JSON.stringify(out));await rename(file+'.tmp',file);
  console.log(`Price Finder: ${out.nba?.rows.length??0} NBA and ${out.nfl?.rows.length??0} NFL prices. ${read.usage?.used} of ${read.usage?.limit} requests used today.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
