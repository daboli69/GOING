// Pregame trades for sampled combos, plus the leg candle list to fetch.
import {readFileSync,writeFileSync,readdirSync,existsSync} from 'node:fs';
import {get} from './klib.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const combos=readdirSync('raw').filter(f=>/^combos-2026-\d\d-\d\d\.json$/.test(f)).flatMap(f=>JSON.parse(readFileSync('raw/'+f)));
const legIdx=new Map();
for(const s of ['KXNBAPTS','KXNBAREB','KXNBAAST','KXNBA3PT'])for(const m of JSON.parse(readFileSync('raw/markets-'+s+'.json')))legIdx.set(m.t,m);
const tip=new Map();for(const p of JSON.parse(readFileSync('raw/picks-mapped.json')))if(p.sport==='nba')tip.set(p.event.split('-')[1],p.start);
const usable=combos.filter(c=>c.legs.split(',').every(t=>legIdx.has(t))&&tip.has(c.legs.split(',')[0].split('-')[1]));
// deterministic sample: every k-th
const N=Number(process.argv[2]||1500),k=Math.max(1,Math.floor(usable.length/N));
const sample=usable.filter((_,i)=>i%k===0).slice(0,N);
console.log('combos',combos.length,'usable',usable.length,'sample',sample.length);
const outFile='raw/t5-trades.json';const done=existsSync(outFile)?JSON.parse(readFileSync(outFile)):{};
let i=0;
for(const c of sample){
  if(done[c.t])continue;
  const start=Date.parse(tip.get(c.legs.split(',')[0].split('-')[1]));
  try{
    const j=await get('/markets/trades',{ticker:c.t,limit:'1000'});
    done[c.t]={...c,start:new Date(start).toISOString(),trades:(j.trades||[]).filter(t=>Date.parse(t.created_time)<start).map(t=>[t.created_time,Number(t.yes_price_dollars),Number(t.count_fp),t.taker_side])};
  }catch(e){console.warn(e.message.slice(0,100));}
  if(++i%200===0){writeFileSync(outFile,JSON.stringify(done));console.log(i);}
  await sleep(120);
}
writeFileSync(outFile,JSON.stringify(done));
const have=JSON.parse(readFileSync('raw/candles-picks.json'));
const need=new Map();
for(const c of Object.values(done))if(c.trades?.length)for(const t of c.legs.split(','))if(!have[t])need.set(t,c.start);
writeFileSync('raw/list-t5.json',JSON.stringify([...need].map(([ticker,start])=>({ticker,start}))));
console.log('combos with pregame trades',Object.values(done).filter(c=>c.trades?.length).length,'leg candles needed',need.size);
