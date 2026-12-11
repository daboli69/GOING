// Settlement outcomes (run only after PREREG.md was written).
import {get} from '/home/user/GOING/research/edge/scripts/klib.mjs';
import {writeFileSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.env.OUT;
const min=Date.parse('2026-09-01T00:00:00Z')/1000,max=Date.parse('2026-12-11T12:00:00Z')/1000;
for(const s of process.argv.slice(2)){
  const rows=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)rows.push({t:m.ticker,res:m.result,sub:m.yes_sub_title});
    cursor=j.cursor;await sleep(150);
  }while(cursor);
  writeFileSync(out+'/res-'+s+'.json',JSON.stringify(rows));console.log(s,rows.length);
}
