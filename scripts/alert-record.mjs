// How the alerts that were sent did. scripts/book-lag-alerts.mjs registers each one with the odds provider as a one-unit bet; the
// provider settles it from the official stats. Results are copied to the tracker because the provider keeps them 90 days.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {keyMissing,proplineReader} from './propline.mjs';
import {alertPrefix} from './book-lag-alerts.mjs';

const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url));
export function mergeBets(rows,bets){
  const by=new Map(rows.map(r=>[r.ref,r]));
  for(const b of bets){
    const leg=b.legs?.[0];
    if(!b.ref?.startsWith(alertPrefix)||!leg)continue;
    by.set(b.ref,{ref:b.ref,at:b.created_at,sport:leg.sport_key==='football_nfl'?'nfl':'nba',player:leg.selection,market:leg.market,side:leg.side,line:leg.point,
      price:b.price,status:b.status,result:b.result,profit:b.profit});
  }
  return [...by.values()].sort((a,b)=>b.at.localeCompare(a.at));
}
export function summary(rows){
  const one=list=>{const done=list.filter(r=>['won','lost'].includes(r.result));
    return {sent:list.length,won:done.filter(r=>r.result==='won').length,lost:done.filter(r=>r.result==='lost').length,units:+done.reduce((s,r)=>s+(r.profit||0),0).toFixed(2)};};
  return {nba:one(rows.filter(r=>r.sport==='nba')),nfl:one(rows.filter(r=>r.sport==='nfl'))};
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
  const next=mergeBets(rows,bets), handle=process.env.PROPLINE_RECORD_HANDLE?.trim()||null;
  await mkdir(join(data,'tracker'),{recursive:true});
  for(const [path,value] of [[file,next],[join(data,'alert-record.json'),{updated:new Date().toISOString(),...summary(next),handle}]]){
    await writeFile(path+'.tmp',JSON.stringify(value));await rename(path+'.tmp',path);
  }
  console.log('Alert record: '+next.length+' alerts, '+next.filter(r=>r.status==='open').length+' waiting for a result.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exit(1);});
