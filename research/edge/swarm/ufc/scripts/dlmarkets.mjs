// Download Kalshi UFC market metadata. Outcome fields (result, settlement) go to a separate file that is not read until PREREG.md exists.
import {get} from '../../../scripts/klib.mjs';
import {writeFileSync} from 'node:fs';
const out=process.argv[2];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const meta=[],outc={};
for(const s of ['KXUFCFIGHT','KXUFCMOV','KXUFCROUNDS','KXUFCDISTANCE']){
  for(const ep of ['/markets','/historical/markets']){
  let cursor='',n=0;
  do{
    const j=await get(ep,{series_ticker:s,limit:'1000',...(cursor?{cursor}:{})});
    for(const m of j.markets){
      const {result,settlement_value,settlement_value_dollars,expiration_value,settlement_ts,...rest}=m;
      meta.push({series:s,hist:ep!=='/markets',...rest});
      outc[m.ticker]={result,settlement_value_dollars,settlement_ts};
    }
    n+=j.markets.length;cursor=j.cursor;await sleep(150);
  }while(cursor);
  console.log(s,ep,n);
  }
}
writeFileSync(out+'/markets-meta.json',JSON.stringify(meta));
writeFileSync(out+'/outcomes-DONOTREAD.json',JSON.stringify(outc));
