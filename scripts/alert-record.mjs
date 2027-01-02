// How the alerts that were sent did. scripts/book-lag-alerts.mjs registers each one with the odds provider as a one-unit bet; the
// provider settles it from the official stats. Results are copied to the tracker because the provider keeps them 90 days.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {dayET,gameOf,keyMissing,legIn,marketId,proplineReader,sportKey} from './propline.mjs';
import {stats} from './propline-quotes.mjs';
import {alertBooks,alertPrefix,gradeLetters,GRADES} from './book-lag-alerts.mjs';
import {slateDay} from './book-lag.mjs';
import {evRecord,mergeEv,mergeTop,readTops,readTracked} from './ev-record.mjs';
import {mergePrices,readPrices} from './price-record.mjs';
import {isMore,more} from '../site/book-lag-names.mjs';

// The bet types added on December 28 are counted apart, so the older record keeps meaning the same thing.
const added=r=>isMore(r.said?.market)||/^(h2h|spreads|totals|player_(points_rebounds_assists|steals|blocks|double_double|triple_double|2plus_td|1st_td))$/.test(r.market??'');

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
export function mergeBets(rows,bets){
  const by=new Map(rows.map(r=>[r.ref,r]));
  for(const b of bets){
    const leg=b.legs?.[0];
    if(!b.ref?.startsWith(alertPrefix)||!leg)continue;
    const {said,game}=by.get(b.ref)??{};
    by.set(b.ref,{...(said?{said}:{}),...(game?{game}:{}),event:leg.event_id,period:leg.period??null,team:leg.team??null,ref:b.ref,at:b.created_at,sport:leg.sport_key==='football_nfl'?'nfl':'nba',player:leg.selection,market:leg.market,side:leg.side,line:leg.point,
      price:b.price,status:b.status,result:b.result,profit:b.profit});
  }
  return [...by.values()].sort((a,b)=>b.at.localeCompare(a.at));
}
// Adds what the alert said when it was sent (from the alert loop's saved state) and the last Kalshi chance seen before the game.
export function mergeLog(rows,entries){
  const by=new Map(rows.map(r=>[r.ref,r]));
  for(const {ref,at,sport,american,...said} of entries||[]){
    const row=by.get(ref);
    by.set(ref,{...(row??{ref,at,sport:sport==='NFL'?'nfl':'nba',price:american,status:'untracked',result:null}),said});
  }
  return [...by.values()].sort((a,b)=>b.at.localeCompare(a.at));
}
const mean=list=>list.length?+(list.reduce((s,x)=>s+x,0)/list.length).toFixed(4):null;
// Did Kalshi's price keep favoring the alert (last chance minus the price paid), and how did each label do?
export function judged(rows){
  const said=rows.filter(r=>r.said), closing=said.filter(r=>r.said.last!=null), paid=r=>r.said.fair-r.said.gap;
  const grades={};
  for(const r of said.filter(r=>['won','lost'].includes(r.result))){const g=grades[r.said.grade]??={n:0,won:0,needed:0};g.n++;g.won+=r.result==='won'?1:0;g.needed+=paid(r);}
  for(const g of Object.values(grades))g.needed=+g.needed.toFixed(2);
  return {logged:said.length,gapSent:mean(closing.map(r=>r.said.gap)),gapLast:mean(closing.map(r=>r.said.last-paid(r))),withLast:closing.length,grades};
}
export function summary(rows){
  const one=list=>{const done=list.filter(r=>['won','lost'].includes(r.result));
    const need=done.map(r=>Number(r.price)>0?100/(Number(r.price)+100):-Number(r.price)/(100-Number(r.price)));
    return {sent:list.length,needed:+need.reduce((s,x)=>s+x,0).toFixed(1),since:list.length?list.map(r=>r.at).sort()[0]:null,nights:new Set(done.map(r=>dayET(r.at))).size,won:done.filter(r=>r.result==='won').length,lost:done.filter(r=>r.result==='lost').length,units:+done.reduce((s,r)=>s+(r.profit||0),0).toFixed(2)};};
  const old=rows.filter(r=>!added(r)), fresh=rows.filter(added);
  return {nba:one(old.filter(r=>r.sport==='nba')),nfl:one(old.filter(r=>r.sport==='nfl')),nbaMore:one(fresh.filter(r=>r.sport==='nba')),nflMore:one(fresh.filter(r=>r.sport==='nfl'))};
}
// The record of each label, from the first day the label was saved with the alert. `test` is the same label worked out for past plays.
const labelOf=r=>r.said?.grade??gradeLetters[r.ref.split('-')[2]?.[1]]??null;
const priceNeeds=r=>Number(r.price)>0?100/(Number(r.price)+100):-Number(r.price)/(100-Number(r.price));
const labelTest=JSON.parse(await readFile(new URL('../research/book-lag-labels/backtest.json',import.meta.url),'utf8'));
export function labelRecord(rows,sport){
  const mine=rows.filter(r=>r.sport===sport&&labelOf(r)), {labels,...test}=labelTest[sport];
  return {since:mine.length?mine.map(r=>r.at).sort()[0]:null,test,rows:Object.keys(GRADES).map(label=>{
    const list=mine.filter(r=>labelOf(r)===label), done=list.filter(r=>['won','lost'].includes(r.result));
    return {label,sent:list.length,won:done.filter(r=>r.result==='won').length,lost:done.filter(r=>r.result==='lost').length,needed:+done.reduce((s,r)=>s+priceNeeds(r),0).toFixed(2),
      units:+done.reduce((s,r)=>s+(r.profit||0),0).toFixed(2),test:labels[label]??null};})};
}
// Alerts on games being played today or later, for the list on the Book Lag pages. Until the alert loop saves its log, the bet comes from
// the provider's own fields and the game from its schedule.
export function todayAlerts(rows,sport,now){
  const day=slateDay(now), table={...stats[sport],...more[sport]};
  return rows.filter(r=>r.sport===sport).flatMap(r=>{
    const {said,game}=r, tip=said?.tip??game?.tip;
    if(tip?slateDay(Date.parse(tip))<day:slateDay(Date.parse(r.at))<day)return [];
    let bet=said;
    if(!bet&&game){
      const market={key:r.market,period:r.period,team:r.team}, prop=/^player_/.test(r.market);
      const leg=legIn(sport,game,market,prop?{name:r.side,point:r.line,description:r.player}:{name:r.player,point:r.line});
      bet=leg&&{...leg,market:table[marketId(market)],matchup:game.a+'@'+game.h};
    }
    if(!bet?.market)return [];
    return [{name:bet.player,stat:bet.market,side:bet.side,line:bet.line,matchup:bet.matchup,book:said?.book??alertBooks[r.ref.split('-')[2]?.[0]]??null,american:r.price,
      gap:said?.gap??null,label:labelOf(r),tip,sentAt:r.at,result:['won','lost','push','void'].includes(r.result)?r.result:null}];
  }).sort((a,b)=>a.tip.localeCompare(b.tip)||a.name.localeCompare(b.name));
}
// The schedule is read only when an open alert has no game yet.
export async function addGames(rows,read){
  for(const sport of ['nba','nfl']){
    const need=rows.filter(r=>r.sport===sport&&r.status==='open'&&!r.said&&!r.game&&r.event);
    if(!need.length)continue;
    const events=await read('sports/'+sportKey[sport]+'/events').catch(e=>{console.log('::warning::Alert games: '+e.message);return [];});
    const games=new Map(events.map(e=>[String(e.id),gameOf(sport,e)]));
    for(const r of need){const g=games.get(String(r.event));if(g)r.game={a:g.a,h:g.h,tip:g.iso};}
  }
}
async function main(){
  const key=process.env.PROPLINE_API_KEY;
  if(!key){console.log('Alert record: '+keyMissing+'.');return;}
  const read=proplineReader(key,{reserve:50,behind:true}), file=join(data,'tracker','alert-record.json');
  const evFile=join(data,'tracker','ev-record.json'), topFile=join(data,'tracker','top-picks.json'), saved=f=>readFile(f,'utf8').then(JSON.parse).catch(()=>[]);
  const [rows,evOld,tracked,prices]=await Promise.all([saved(file),readFile(evFile,'utf8').catch(e=>{if(e.code==='ENOENT')return '[]';throw e;}).then(JSON.parse),readTracked(),readPrices()]), bets=[];
  const write=async(path,value)=>{await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);};
  // The bets and their prices come from GOING's Worker, so they are saved even when the provider's daily limit stops the results below.
  let evRows=mergeEv(evOld,tracked,[]);
  try{evRows=mergePrices(evRows,prices);}catch(e){console.log('::warning::Closing prices of the +EV bets: '+e.message);}
  await mkdir(join(data,'tracker'),{recursive:true});
  await write(evFile,evRows);
  // The log of Tonight's Picks. A damaged file is left as it is, and the rest of the record goes on without it.
  let top=null;
  try{
    const old=JSON.parse(await readFile(topFile,'utf8').catch(e=>{if(e.code==='ENOENT')return '[]';throw e;}));
    if(!Array.isArray(old))throw new Error('unexpected format');
    top=mergeTop(old,await readTops());
    await write(topFile,top);
  }catch(e){console.log('::warning::Tonight’s Picks were not saved: '+e.message);}
  const known=new Set([...rows.filter(r=>r.status!=='open'),...evRows.filter(r=>r.status&&r.status!=='open')].map(r=>r.ref));
  // Newest first; stop at a page of bets that were already final in the last run.
  for(let before=null,page=0;page<8;page++){
    const answer=await read('bets',{limit:100,before_id:before}), list=answer.bets||[];
    bets.push(...list);before=answer.next_before_id;
    if(before==null||list.length&&list.every(b=>known.has(b.ref)))break;
  }
  const state=await readFile(process.env.ALERT_STATE||'.alerts/state.json','utf8').then(JSON.parse).catch(()=>null);
  const next=mergeLog(mergeBets(rows,bets),state?._log), handle=process.env.PROPLINE_RECORD_HANDLE?.trim()||null;
  await addGames(next,read);
  const now=Date.now(), today={nba:todayAlerts(next,'nba',now),nfl:todayAlerts(next,'nfl',now)};
  const ev=mergeEv(evRows,tracked,bets);
  for(const [path,value] of [[evFile,ev],[join(data,'ev-record.json'),evRecord(ev,now,top)],[file,next],[join(data,'alert-record.json'),{updated:new Date().toISOString(),...summary(next),judged:judged(next),labels:{nba:labelRecord(next,'nba'),nfl:labelRecord(next,'nfl')},today,handle}]]){
    await write(path,value);
  }
  console.log('Alert record: '+next.length+' alerts, '+next.filter(r=>r.status==='open').length+' waiting for a result. Strong +EV: '+ev.length+' tracked, '+ev.filter(r=>!r.result).length+' waiting.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
