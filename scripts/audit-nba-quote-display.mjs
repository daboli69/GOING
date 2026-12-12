import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {nbaLegEstimate} from '../site/nba-parlay-engine.mjs';
import {adjustedLegChance} from '../site/parlay-core.mjs';

// Read only. This compares two definitions on the same rows, never predictive performance.
const read=async name=>JSON.parse(await readFile(join(process.argv[2],name+'.json'),'utf8'));
const prefix='parlay-legs',index=await read(prefix+'-index');
const rows=(await Promise.all(trackerFiles(index,prefix).map(f=>read(f.path)))).flat();
if(rows.length!==index.count)throw Error('Incomplete archive');
const selected=rows.filter(l=>l.decision==='Selected'&&l.form?.season?.n&&l.price);
const audit=selected.map(l=>({
  key:l.k,at:l.capturedAt,observed:l.observedAt,tip:l.tip,price:l.price,provider:l.provider,
  season:l.form.season,priceEstimate:nbaLegEstimate(l),smoothed:adjustedLegChance(l),
  factors:l.reasons.length,result:l.result,value:l.value,source:l.resultSource
}));
console.log(JSON.stringify({updated:index.updated,rows:rows.length,selected:audit.length,
  gap10:audit.filter(l=>Math.abs(l.priceEstimate-l.smoothed)>=.10).length,
  meanFactors:audit.reduce((n,l)=>n+l.factors,0)/audit.length,audit},null,2));
