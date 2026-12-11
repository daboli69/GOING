// Market metadata only (no result / settlement fields are stored). Pre-registration step.
import {get} from '/home/user/GOING/research/edge/scripts/klib.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.env.OUT;mkdirSync(out,{recursive:true});
const min=Date.parse('2026-09-01T00:00:00Z')/1000,max=Date.parse('2026-12-11T12:00:00Z')/1000;
for(const s of process.argv.slice(2)){
  const rows=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)rows.push({t:m.ticker,e:m.event_ticker,title:m.title,sub:m.yes_sub_title,strike:m.floor_strike,open:m.open_time,close:m.close_time,occ:m.occurrence_datetime,vol:Number(m.volume_fp??m.volume??0),oi:Number(m.open_interest_fp??0)});
    cursor=j.cursor;await sleep(150);
  }while(cursor);
  writeFileSync(out+'/meta-'+s+'.json',JSON.stringify(rows));
  console.log(s,rows.length,'markets',new Set(rows.map(m=>m.e)).size,'events');
}
