import {get} from './klib.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const OUT=process.env.OUT;mkdirSync(OUT,{recursive:true});
const min=Date.parse('2026-11-03T00:00:00Z')/1000,max=Date.parse('2026-12-11T20:00:00Z')/1000;
for(const s of process.argv.slice(2)){
  const out=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)out.push({t:m.ticker,e:m.event_ticker,title:m.title,sub:m.yes_sub_title,strike:m.floor_strike,cap:m.cap_strike,stype:m.strike_type,open:m.open_time,close:m.close_time,occ:m.occurrence_datetime,exp:m.expected_expiration_time,res:m.result,vol:Number(m.volume_fp??m.volume??0),oi:Number(m.open_interest_fp??m.open_interest??0),liq:m.liquidity_dollars,ev:m.expiration_value});
    cursor=j.cursor;await sleep(130);
  }while(cursor);
  writeFileSync(OUT+'/markets-'+s+'.json',JSON.stringify(out));
  console.log(s,out.length,'markets',new Set(out.map(m=>m.e)).size,'events');
}
