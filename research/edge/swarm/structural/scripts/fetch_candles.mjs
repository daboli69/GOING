import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {get} from '../../../scripts/klib.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const [,,listFile,outFile]=process.argv;
const list=JSON.parse(readFileSync(listFile));
const done=existsSync(outFile)?JSON.parse(readFileSync(outFile)):{};
const groups=new Map();
for(const x of list){if(done[x.t])continue;const k=x.end+'|'+x.h;(groups.get(k)??groups.set(k,[]).get(k)).push(x.t);}
const batches=[];
for(const [k,ts] of groups){const [end,h]=k.split('|').map(Number);const per=Math.max(1,Math.floor(9000/(h*60+5)));
  for(let i=0;i<ts.length;i+=per)batches.push([end,h,ts.slice(i,i+per)]);}
console.log('batches',batches.length);
const num=v=>v==null?null:Math.round(Number(v)*100);
let n=0,next=0;
async function worker(){
  while(next<batches.length){
    const [end,h,ts]=batches[next++];
    try{
      const j=await get('/markets/candlesticks',{market_tickers:ts.join(','),start_ts:String(end-h*3600),end_ts:String(end),period_interval:'1'});
      for(const m of j.markets||[])done[m.market_ticker]=(m.candlesticks||[]).map(c=>[c.end_period_ts,num(c.yes_bid?.close_dollars),num(c.yes_ask?.close_dollars),Math.round(Number(c.volume_fp||0))]);
      for(const t of ts)done[t]??=[];
    }catch(e){console.warn(e.message.slice(0,150));}
    if(++n%100===0){writeFileSync(outFile,JSON.stringify(done));console.log(n,batches.length);}
    await sleep(120);
  }
}
await Promise.all([worker(),worker(),worker(),worker(),worker(),worker()]);
writeFileSync(outFile,JSON.stringify(done));console.log('done',Object.keys(done).length);
