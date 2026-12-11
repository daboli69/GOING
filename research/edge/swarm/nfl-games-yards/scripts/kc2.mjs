// usage: node kc2.mjs list.json out.json hoursBefore period(1|60) [hoursAfter=0]
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {get} from '../../../scripts/klib.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const [,,listFile,outFile,hoursArg,periodArg,afterArg]=process.argv;
const hours=Number(hoursArg),period=Number(periodArg||1),after=Number(afterArg||0);
const list=JSON.parse(readFileSync(listFile));
const done=existsSync(outFile)?JSON.parse(readFileSync(outFile)):{};
const todo=list.filter(x=>!done[x.ticker]);
const byStart=new Map();for(const x of todo){(byStart.get(x.start)??byStart.set(x.start,[]).get(x.start)).push(x.ticker);}
const batches=[];const per=Math.min(60,Math.max(1,Math.floor(9000/((hours+after)*60/period+5))));
for(const [start,ts] of byStart)for(let i=0;i<ts.length;i+=per)batches.push([start,ts.slice(i,i+per)]);
console.log('tickers',todo.length,'batches',batches.length);
const num=v=>v==null?null:Number(v);
let n=0,next=0;
async function worker(){
  while(next<batches.length){
    const [start,ts]=batches[next++];const k=Math.floor(Date.parse(start)/1000);
    try{
      const j=await get('/markets/candlesticks',{market_tickers:ts.join(','),start_ts:String(k-hours*3600),end_ts:String(k+after*3600+60),period_interval:String(period)});
      for(const m of j.markets||[])done[m.market_ticker]=(m.candlesticks||[]).map(c=>[c.end_period_ts,num(c.yes_bid?.close_dollars),num(c.yes_ask?.close_dollars),num(c.volume_fp),num(c.price?.close_dollars)]);
      for(const t of ts)done[t]??=[];
    }catch(e){console.warn(e.message.slice(0,120));}
    if(++n%100===0){writeFileSync(outFile,JSON.stringify(done));console.log(n);}
    await sleep(250);
  }
}
await Promise.all([worker(),worker()]);
writeFileSync(outFile,JSON.stringify(done));console.log('done',Object.keys(done).length);
