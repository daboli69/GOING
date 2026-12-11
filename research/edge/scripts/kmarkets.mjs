import {get} from './klib.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const series=process.argv.slice(2);
const min=Date.parse('2026-11-12T00:00:00Z')/1000,max=Date.parse('2026-12-11T12:00:00Z')/1000;
mkdirSync('raw',{recursive:true});
for(const s of series){
  const out=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)out.push({t:m.ticker,e:m.event_ticker,sub:m.yes_sub_title,strike:m.floor_strike,open:m.open_time,close:m.close_time,occ:m.occurrence_datetime,res:m.result,vol:Number(m.volume_fp??m.volume??0),ev:m.expiration_value,rules:undefined});
    cursor=j.cursor;await sleep(120);
  }while(cursor);
  writeFileSync('raw/markets-'+s+'.json',JSON.stringify(out));
  console.log(s,out.length,'markets',new Set(out.map(m=>m.e)).size,'events');
}
