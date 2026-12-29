// NFL Book Lag: the open plays right now, and a record built by replaying each finished game's stored prices minute by minute
// (scripts/propline-replay.mjs). Writes site/data/nfl-book-lag.json and the tracker file nfl-book-lag.json.
//   node scripts/nfl-book-lag.mjs
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {ESPN,sportPath,compactInjuries} from '../site/feeds.mjs';
import {gameOf,keyMissing,proplineReader,readBoard,sharedRead} from './propline.mjs';
import {bookQuotes,booksRead,stats} from './propline-quotes.mjs';
import {replayGame,RULE} from './propline-replay.mjs';
import {openPlays} from './book-lag-alerts.mjs';
import {record} from './book-lag.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
const save=async(p,x)=>{await writeFile(p+'.tmp',JSON.stringify(x));await rename(p+'.tmp',p);};
export const FIRST='2026-12-28', gamesPerRun=6;
// The replay of every NFL game from November 27 to December 26, 2026, graded before this page existed (research/nfl-book-lag).
export const backtest={from:'2026-11-27',through:'2026-12-26',games:63,flags:1228,clv:.0223,t:6.8,outcome:.0584,outcomeT:2.6,random:-.0319,gone:.35};

export const recordRows=plays=>plays.filter(p=>p.result!=='void').map(p=>({...p,takeable:p.openMin>=1,result:p.result==='won'?1:p.result==='lost'?0:null}));

async function main(){
  const key=process.env.PROPLINE_API_KEY;
  if(!key){console.log('NFL Book Lag: '+keyMissing+'.');return;}
  const now=Date.now(), read=proplineReader(key,{reserve:50,behind:true,timeout:90000}), file=join(data,'tracker','nfl-book-lag.json');
  const store=await readJson(file)??{games:{},plays:[]};
  // Finished games not in the record yet. History is kept 30 days, so a missed run catches up later.
  try{
    const scores=await sharedRead(read,'sports/football_nfl/scores',{days_from:10});
    const due=scores.filter(e=>e.status==='final'&&!store.games[e.id]&&gameOf('nfl',e)&&gameOf('nfl',e).date>=FIRST).slice(0,gamesPerRun);
    for(const event of due)try{
      const plays=await replayGame(read,'nfl',event);if(!plays)continue;
      const {a,h,date}=gameOf('nfl',event);
      store.games[event.id]={date,a,h};store.plays.push(...plays.map(p=>({...p,date})));
      console.log(`NFL Book Lag: replayed ${a} at ${h}, ${plays.length} plays.`);
    }catch(e){console.log('::warning::NFL Book Lag could not replay a game: '+e.message);}
    if(due.length){await mkdir(join(data,'tracker'),{recursive:true});await save(file,store);}
  }catch(e){console.log('::warning::NFL Book Lag record: '+e.message);}
  const [events,injuries]=await Promise.all([readBoard(read,'nfl',Object.keys(stats.nfl),booksRead),
    fetch(`${ESPN}/${sportPath.nfl}/injuries`,{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null)]);
  if(!Array.isArray(injuries?.injuries))throw new Error('The injury report could not be read, so no play was checked.');
  const {quotes}=bookQuotes('nfl',events,{now,injuries:compactInjuries(injuries)});
  const open=openPlays(quotes.filter(q=>q.tip&&Date.parse(q.tip)-now<=RULE.days*864e5),now).slice(0,60)
    .map(q=>({name:q.player,team:q.team,game:q.matchup,stat:q.market,side:q.side,line:q.line,book:q.book,american:q.american,price:q.bookP,kalshiMid:q.fair,gap:q.gap,tip:q.tip,flags:q.flags}));
  const rows=recordRows(store.plays), graded=record(rows);
  await save(join(data,'nfl-book-lag.json'),{sport:'nfl',updated:new Date(now).toISOString(),since:FIRST,rule:RULE,backtest,open,record:graded,games:Object.keys(store.games).length,
    recent:rows.filter(p=>p.takeable).sort((a,b)=>b.tip.localeCompare(a.tip)).slice(0,60)});
  console.log(`NFL Book Lag: ${open.length} open plays from ${quotes.filter(q=>q.status==='ok').length} checked quotes; ${Object.keys(store.games).length} games replayed.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
