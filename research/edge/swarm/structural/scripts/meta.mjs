// Fetch market METADATA (no results/outcomes stored) for series, window by close time.
import {get} from '../../../scripts/klib.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.argv[2];mkdirSync(out,{recursive:true});
const min=Date.parse('2026-11-12T00:00:00Z')/1000,max=Date.parse('2026-12-11T12:00:00Z')/1000;
for(const s of process.argv.slice(3)){
  const rows=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)rows.push({t:m.ticker,e:m.event_ticker,sub:m.yes_sub_title,strike:m.floor_strike,cap:m.cap_strike,stype:m.strike_type,open:m.open_time,close:m.close_time,occ:m.occurrence_datetime,exp:m.expected_expiration_time,vol:Number(m.volume_fp??m.volume??0),mve:m.mutually_exclusive});
    cursor=j.cursor;await sleep(130);
  }while(cursor);
  writeFileSync(out+'/markets-'+s+'.json',JSON.stringify(rows));
  console.log(s,rows.length,'markets',new Set(rows.map(m=>m.e)).size,'events');
}
