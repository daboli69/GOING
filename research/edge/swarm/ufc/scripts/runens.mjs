// Historical walk-forward run of GOING's UFC ensemble (stats-only forecasts for test years).
import {parseFightCards,ufcScoreboard} from '/home/user/GOING/site/fights-feeds.mjs';
import {attachUfcStats} from '/home/user/GOING/scripts/ufc-model-data.mjs';
import {parseFighterDetails} from '/home/user/GOING/scripts/ufc-model-data.mjs';
import {buildUfcEnsemble} from './ens.mjs';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
const out=process.argv[2];mkdirSync(out+'/cache',{recursive:true});
const day=86400000;
async function download(url,type='json'){
  for(let i=0;i<4;i++){
    const r=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0 (compatible; sports-research-script)'},signal:AbortSignal.timeout(30000)}).catch(()=>null);
    if(r?.ok)return type==='text'?r.text():r.json();
    await new Promise(r=>setTimeout(r,1000*2**i));
  }
  throw new Error('fail '+url);
}
async function cached(name,max,read){
  const p=out+'/cache/'+name.replace(/[^\w-]/g,'_')+'.json';
  if(existsSync(p))return JSON.parse(readFileSync(p));
  try{const data=await read();const item={at:new Date().toISOString(),data};writeFileSync(p,JSON.stringify(item));return item;}catch(e){console.warn(name,e.message);return null;}
}
async function mapLimit(rows,limit,fn){let c=0;await Promise.all(Array.from({length:Math.min(limit,rows.length)},async()=>{while(c<rows.length)await fn(rows[c++]);}));}
const cards=[];
for(let y=2020;y<=2026;y++){
  const it=await cached('season-'+y,0,async()=>parseFightCards(await download(ufcScoreboard+'?dates='+y+'&limit=150')));
  cards.push(...it.data);
}
const byId=new Map(cards.map(c=>[c.id,c]));
const completed=[...byId.values()].filter(c=>Date.parse(c.start)<Date.now()&&c.bouts.some(b=>b.status==='final')).sort((a,b)=>a.start.localeCompare(b.start));
console.log('cards',completed.length);
const {counts,rows}=await attachUfcStats(completed,{cached,download,mapLimit,day});
console.log(counts);
const details=await cached('details',0,async()=>{
  const u='https://raw.githubusercontent.com/komaksym/UFC-DataLab/8524e139a08384cff001c222db3b173e2a7a3776/data/external_data/raw_fighter_details.csv';
  return parseFighterDetails(await download(u,'text'));});
const ens=buildUfcEnsemble(completed,{archive:rows,details:details.data,bios:{},markets:{}});
console.log(JSON.stringify({stats:ens.report.stats,elo:ens.report.elo,folds:ens.report.folds.map(f=>({y:f.year,n:f.stats.n,ll:f.stats.logLoss,elo:f.elo.logLoss}))}));
writeFileSync(out+'/ens-preds.json',JSON.stringify(ens.graded.map(g=>({date:g.date,time:g.time,ids:g.ids,names:g.names,y:g.y,stats:g.stats,elo:g.elo}))));
// bout start times and ids for joining to Kalshi
writeFileSync(out+'/bouts.json',JSON.stringify(completed.flatMap(c=>c.bouts.map(b=>({card:c.id,cardName:c.name,cardStart:c.start,cardDate:c.date,bout:b.id,start:b.start,status:b.status,fighters:b.fighters,winner:b.winner,rounds:b.rounds})))));
