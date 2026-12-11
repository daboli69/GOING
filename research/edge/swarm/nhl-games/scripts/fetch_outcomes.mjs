// Run only after PREREG.md is saved. Kalshi results for finalized markets.
import {get} from '../../../scripts/klib.mjs';
import {writeFileSync} from 'node:fs';
const out=process.argv[2];const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const res={};
for(const s of ['KXNHLGAME','KXNHLTOTAL','KXNHLFIRSTGOAL']){
  let cursor='';
  do{
    const p={series_ticker:s,limit:'1000',min_close_ts:String(Date.parse('2026-10-01')/1000)};if(cursor)p.cursor=cursor;
    const j=await get('/markets',p);
    for(const m of j.markets)if(m.result)res[m.ticker]=m.result;
    cursor=j.cursor;await sleep(250);
  }while(cursor);
  console.log(s,Object.keys(res).length);
}
writeFileSync(out,JSON.stringify(res));
