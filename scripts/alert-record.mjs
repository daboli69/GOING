// How the alerts that were sent did. scripts/book-lag-alerts.mjs registers each one with the odds provider as a one-unit bet; the
// provider settles it from the official stats. Results are copied to the tracker because the provider keeps them 90 days.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {dayET,keyMissing,proplineReader} from './propline.mjs';
import {alertPrefix} from './book-lag-alerts.mjs';
import {isMore} from '../site/book-lag-names.mjs';

// The bet types added on December 28 are counted apart, so the older record keeps meaning the same thing.
const added=r=>isMore(r.said?.market)||/^(h2h|spreads|totals|player_(points_rebounds_assists|steals|blocks|double_double|triple_double|2plus_td|1st_td))$/.test(r.market??'');

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
export function mergeBets(rows,bets){
  const by=new Map(rows.map(r=>[r.ref,r]));
  for(const b of bets){
    const leg=b.legs?.[0];
    if(!b.ref?.startsWith(alertPrefix)||!leg)continue;
    by.set(b.ref,{...(by.get(b.ref)?.said?{said:by.get(b.ref).said}:{}),ref:b.ref,at:b.created_at,sport:leg.sport_key==='football_nfl'?'nfl':'nba',player:leg.selection,market:leg.market,side:leg.side,line:leg.point,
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
async function main(){
  const key=process.env.PROPLINE_API_KEY;
  if(!key){console.log('Alert record: '+keyMissing+'.');return;}
  const read=proplineReader(key,{reserve:300}), file=join(data,'tracker','alert-record.json');
  const rows=await readFile(file,'utf8').then(JSON.parse).catch(()=>[]), bets=[];
  const known=new Set(rows.filter(r=>r.status!=='open').map(r=>r.ref));
  // Newest first; stop at a page of bets that were already final in the last run.
  for(let before=null,page=0;page<8;page++){
    const answer=await read('bets',{limit:100,before_id:before}), list=answer.bets||[];
    bets.push(...list);before=answer.next_before_id;
    if(before==null||list.length&&list.every(b=>known.has(b.ref)))break;
  }
  const state=await readFile(process.env.ALERT_STATE||'.alerts/state.json','utf8').then(JSON.parse).catch(()=>null);
  const next=mergeLog(mergeBets(rows,bets),state?._log), handle=process.env.PROPLINE_RECORD_HANDLE?.trim()||null;
  await mkdir(join(data,'tracker'),{recursive:true});
  for(const [path,value] of [[file,next],[join(data,'alert-record.json'),{updated:new Date().toISOString(),...summary(next),judged:judged(next),handle}]]){
    await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);
  }
  console.log('Alert record: '+next.length+' alerts, '+next.filter(r=>r.status==='open').length+' waiting for a result.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
