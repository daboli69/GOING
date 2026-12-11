// Download settled+open market METADATA only. Outcome fields (result, expiration_value, settlement_*) are dropped at download time.
import {get} from '../../../scripts/klib.mjs';
import {writeFileSync} from 'node:fs';
const out=process.argv[2];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const series=['KXNHLGAME','KXNHLSPREAD','KXNHLTOTAL','KXNHL1PTOTAL','KXNHL1PBTTS','KXNHLFIRSTGOAL'];
const drop=['result','expiration_value','settlement_value','settlement_value_dollars','settlement_ts','rules_secondary'];
const all=[];
for(const s of series){
  let cursor='',n=0;
  do{
    const p={series_ticker:s,limit:'1000',min_close_ts:String(Date.parse('2026-10-01')/1000)};if(cursor)p.cursor=cursor;
    const j=await get('/markets',p);
    for(const m of j.markets){for(const k of drop)delete m[k];all.push({series:s,...m});n++;}
    cursor=j.cursor;await sleep(250);
  }while(cursor);
  console.log(s,n);
}
writeFileSync(out,JSON.stringify(all));
