// 1-minute candles for settled markets that moved to the /historical tier. Same output format as kcandles.mjs.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {get} from '../../../scripts/klib.mjs';
const [,,listFile,outFile,hoursArg]=process.argv;const hours=Number(hoursArg||30);
const list=JSON.parse(readFileSync(listFile));
const done=existsSync(outFile)?JSON.parse(readFileSync(outFile)):{};
const todo=list.filter(x=>!(x.ticker in done));console.log('todo',todo.length);
const num=v=>v==null?null:Number(v);const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let next=0,n=0;
async function worker(){
  while(next<todo.length){
    const x=todo[next++];const end=Math.floor(Date.parse(x.start)/1000)+60;
    try{
      const j=await get('/historical/markets/'+x.ticker+'/candlesticks',{start_ts:String(end-hours*3600-60),end_ts:String(end),period_interval:'1'});
      done[x.ticker]=(j.candlesticks||[]).map(c=>[c.end_period_ts,num(c.yes_bid?.close),num(c.yes_ask?.close),num(c.volume),num(c.price?.close)]);
    }catch(e){console.warn(x.ticker,e.message.slice(0,80));}
    if(++n%200===0){writeFileSync(outFile,JSON.stringify(done));console.log(n);}
    await sleep(120);
  }
}
await Promise.all([worker(),worker(),worker()]);
writeFileSync(outFile,JSON.stringify(done));console.log('done',Object.keys(done).length);
