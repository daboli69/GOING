// Book Lag for the bet types added on December 28, 2026 (site/book-lag-names.mjs): combined stats, steals, blocks, double-doubles and
// game lines. Open plays now, and a record built by replaying each finished game's stored prices, as for the NFL. Kept apart from the
// older Book Lag records so those tests are not changed. Writes site/data/book-lag-more.json and the tracker file of the same name.
//   node scripts/book-lag-more.mjs
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {ESPN,sportPath,compactInjuries} from '../site/feeds.mjs';
import {more} from '../site/book-lag-names.mjs';
import {gameOf,keyMissing,proplineReader,readBoard,sharedRead,sportKey} from './propline.mjs';
import {bookQuotes,booksRead,marketsOf} from './propline-quotes.mjs';
import {replayGame,RULE} from './propline-replay.mjs';
import {openPlays,RULES} from './book-lag-alerts.mjs';
import {record} from './book-lag.mjs';
import {recordRows} from './nfl-book-lag.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
const save=async(p,x)=>{await writeFile(p+'.tmp',JSON.stringify(x));await rename(p+'.tmp',p);};
export const FIRST='2026-12-28', everyMin=30, gamesPerRun=6;
// The replay of 140 random games from November 28 to December 27, run before these went live (research/book-lag-more).
export const backtest=JSON.parse(await readFile(new URL('../research/book-lag-more/backtest.json',import.meta.url),'utf8'));
const longshot=p=>p.price<RULES.minChance;
// The record of one sport: everything, gaps the alerts would send, and each bet type.
export function records(plays){
  const rows=recordRows(plays.filter(p=>!longshot(p))), by={};
  for(const r of rows)(by[r.stat]??=[]).push(r);
  return {all:record(rows),alerts:record(rows.filter(r=>r.gap>=RULES.moreGap-1e-9)),types:Object.entries(by).map(([stat,list])=>({stat,...record(list)})).sort((a,b)=>b.takeable-a.takeable)};
}
async function finished(read,sport,store){
  const scores=await sharedRead(read,'sports/'+sportKey[sport]+'/scores',{days_from:sport==='nfl'?10:4});
  const due=scores.filter(e=>e.status==='final'&&!store.games[e.id]&&gameOf(sport,e)?.date>=FIRST).slice(0,gamesPerRun);
  for(const event of due)try{
    const plays=await replayGame(read,sport,event,more[sport]);if(!plays)continue;
    const {a,h,date}=gameOf(sport,event);
    store.games[event.id]={sport,date,a,h};store.plays.push(...plays.map(p=>({...p,sport,date,matchup:a+'@'+h})));
    console.log(`Book Lag, added bets: replayed ${a} at ${h}, ${plays.length} plays.`);
  }catch(e){console.log('::warning::Book Lag, added bets, could not replay a game: '+e.message);}
  return due.length;
}
async function open(read,sport,now){
  const [events,injuries]=await Promise.all([readBoard(read,sport,marketsOf(more[sport]),booksRead,'all'),
    fetch(`${ESPN}/${sportPath[sport]}/injuries`,{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null)]);
  if(!Array.isArray(injuries?.injuries))throw new Error('the injury report could not be read');
  const {quotes}=bookQuotes(sport,events,{now,injuries:compactInjuries(injuries),table:more[sport]});
  return openPlays(quotes.filter(q=>q.tip&&Date.parse(q.tip)-now<=RULE.days*864e5),now,{...RULES,moreGap:RULE.minGap}).slice(0,60)
    .map(q=>({name:q.player,matchup:q.matchup,stat:q.market,side:q.side,line:q.line,book:q.book,american:q.american,price:q.bookP,kalshiMid:q.fair,gap:q.gap,tip:q.tip,flags:q.flags}));
}
async function main(){
  const key=process.env.PROPLINE_API_KEY, now=Date.now(), file=join(data,'book-lag-more.json');
  if(!key){console.log('Book Lag, added bets: '+keyMissing+'.');return;}
  // A fresh checkout has no earlier build, so the published one is used.
  const before=await readJson(file)??await fetch('https://goingplaybook.com/data/book-lag-more.json',{signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null);
  if(now-Date.parse(before?.updated)<everyMin*60000){await save(file,before);console.log('Book Lag, added bets, was built in the last '+everyMin+' minutes.');return;}
  const read=proplineReader(key,{reserve:50,behind:true,timeout:90000}), trackerFile=join(data,'tracker','book-lag-more.json');
  const store=await readJson(trackerFile)??{games:{},plays:[]}, out={updated:new Date(now).toISOString(),since:FIRST,rule:{...RULE,alertGap:RULES.moreGap}};
  let changed=0, good=0;
  for(const sport of ['nba','nfl']){
    try{changed+=await finished(read,sport,store);}catch(e){console.log('::warning::Book Lag record, added '+sport+' bets: '+e.message);}
    const plays=store.plays.filter(p=>p.sport===sport), rows=recordRows(plays.filter(p=>!longshot(p)));
    let now_=null;
    try{now_=await open(read,sport,now);good++;}catch(e){console.log('::warning::Book Lag, added '+sport+' bets: '+e.message);}
    out[sport]={checked:now_?out.updated:before?.[sport]?.checked??null,open:now_??(before?.[sport]?.open??[]).filter(p=>Date.parse(p.tip)-now>=RULE.leadMin*60000),
      backtest:backtest[sport],record:records(plays),games:Object.values(store.games).filter(g=>g.sport===sport).length,
      recent:rows.filter(p=>p.takeable).sort((a,b)=>b.tip.localeCompare(a.tip)).slice(0,40)};
  }
  if(changed){await mkdir(join(data,'tracker'),{recursive:true});await save(trackerFile,store);}
  if(!good)throw new Error('neither sport could be read');
  await save(file,out);
  console.log(`Book Lag, added bets: ${out.nba.open.length} NBA and ${out.nfl.open.length} NFL open plays; ${Object.keys(store.games).length} games replayed.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
