// Fetch outcomes (ticker -> result) AFTER PREREG.md was written.
import {get} from '../../../scripts/klib.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.argv[2];mkdirSync(out,{recursive:true});
const series=['KXNBAGAME','KXNBASPREAD','KXNBATOTAL','KXNBATEAMTOTAL','KXNBA1HSPREAD','KXNBA1HTOTAL','KXNBA1QSPREAD','KXNBA1QTOTAL'];
const min=Date.parse('2026-10-21T00:00:00Z')/1000,max=Date.parse('2026-12-11T12:00:00Z')/1000;
for(const s of series){
  const rows=[];let cursor='';
  do{
    const j=await get('/markets',{series_ticker:s,status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
    for(const m of j.markets)rows.push([m.ticker,m.result]);
    cursor=j.cursor;await sleep(130);
  }while(cursor);
  writeFileSync(out+'/res-'+s+'.json',JSON.stringify(rows));
  console.log(s,rows.length,'markets',new Set(rows.map(m=>m.e)).size,'events');
}
