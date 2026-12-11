// list settled markets per series -> out.json (all fields incl. result; prereg already written)
import {writeFileSync} from 'node:fs';
import {get} from '../../../scripts/klib.mjs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.argv[2];const series=process.argv.slice(3);
const all={};
for(const s of series){
  let cursor='',n=0;all[s]=[];
  for(;;){
    const p={series_ticker:s,limit:'1000',min_close_ts:String(Date.parse('2026-09-01Z')/1000)};
    if(cursor)p.cursor=cursor;
    const j=await get('/markets',p);
    for(const m of j.markets||[])all[s].push(m);
    cursor=j.cursor;n++;await sleep(500);
    if(!cursor||!(j.markets||[]).length)break;
  }
  console.log(s,all[s].length);
}
writeFileSync(out,JSON.stringify(all));
