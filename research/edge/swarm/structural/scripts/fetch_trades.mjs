// input: [{k,ticker,min_ts,max_ts}] ; output {k:[[ts,yes_cents,count,taker_side]]}
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {get} from '../../../scripts/klib.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const [,,inF,outF]=process.argv;
const list=JSON.parse(readFileSync(inF));
const done=existsSync(outF)?JSON.parse(readFileSync(outF)):{};
let next=0,n=0;
async function worker(){
  while(next<list.length){
    const x=list[next++];if(done[x.k])continue;
    const rows=[];let cursor='';
    try{
      do{
        const j=await get('/markets/trades',{ticker:x.ticker,min_ts:String(x.min_ts),max_ts:String(x.max_ts),limit:'1000',...(cursor?{cursor}:{})});
        for(const t of j.trades||[])rows.push([Math.floor(Date.parse(t.created_time)/1000),Math.round(Number(t.yes_price_dollars)*100),Number(t.count_fp),t.taker_side]);
        cursor=j.cursor;await sleep(120);
      }while(cursor);
      done[x.k]=rows;
    }catch(e){console.warn(e.message.slice(0,120));}
    if(++n%200===0){writeFileSync(outF,JSON.stringify(done));console.log(n,list.length);}
  }
}
await Promise.all([worker(),worker(),worker(),worker()]);
writeFileSync(outF,JSON.stringify(done));console.log('done',Object.keys(done).length);
