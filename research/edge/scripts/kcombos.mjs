import {get} from './klib.mjs';
import {writeFileSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const [,,from,to,maxPages]=process.argv;
const min=Date.parse(from)/1000,max=Date.parse(to)/1000;
let cursor='',all=0,pages=0;const stats={v:0,nba:0};const out=[];
do{
  const j=await get('/markets',{mve_filter:'only',status:'settled',limit:'1000',min_close_ts:String(min),max_close_ts:String(max),...(cursor?{cursor}:{})});
  for(const m of j.markets){all++;const v=Number(m.volume_fp??0);
    const legs=m.custom_strike?.['Associated Markets']||'';
    const games=new Set(legs.split(',').map(x=>x.split('-')[1]));const nbaOnly=legs&&legs.split(',').every(x=>/^KXNBA/.test(x));
    if(v>0)stats.v++; if(v>0&&/KXNBA/.test(legs))stats.nba++;
    const propOnly=legs&&legs.split(',').every(x=>/^KXNBA(PTS|REB|AST|3PT)-/.test(x));const nl=legs?legs.split(',').length:0;
    if(v>0&&propOnly&&games.size===1&&nl>=2&&nl<=4)out.push({t:m.ticker,legs,sides:m.custom_strike?.['Associated Market Sides'],created:m.created_time,close:m.close_time,res:m.result,vol:v,last:m.last_price_dollars,misses:m.allowed_leg_misses});}
  cursor=j.cursor;pages++;if(pages%25===0)console.log(pages,all,stats,out.length);await sleep(300);
}while(cursor&&pages<Number(maxPages||50));
writeFileSync('raw/combos-'+from.slice(0,10)+'.json',JSON.stringify(out));console.log(stats,'all',all,'nba traded',out.length,'pages',pages,cursor?'TRUNCATED':'');
