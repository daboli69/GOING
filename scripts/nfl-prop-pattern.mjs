// NFL Prop Pattern board data: site/data/nfl-prop-pattern.json from the live Kalshi prop board (site/data/live/nfl-alternate-lines.json).
//   node scripts/nfl-prop-pattern.mjs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patternPicks,PATTERN} from '../site/prop-pattern-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data');
const read=n=>readFile(join(data,n),'utf8').then(JSON.parse).catch(()=>null);
export async function build(now=new Date()){
  const rows=await read('live/nfl-alternate-lines.json');
  if(!Array.isArray(rows))return null;
  const nowMs=now.getTime(),starts=new Map(((await read('nfl-trends.json'))?.slate?.games||[]).map(g=>[g.away+'@'+g.home+'|'+g.date,g]));
  const picks=patternPicks(rows).filter(p=>{const g=starts.get(p.game+'|'+p.date);return !g||g.as==null;});
  const captured=rows.map(r=>r.capturedAt).filter(Boolean).sort().at(-1)||null;
  return {updated:now.toISOString(),capturedAt:captured,tier:'B',slope:PATTERN.slope,offsets:PATTERN.offsets,evidence:PATTERN.evidence,picks};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=await build();
  if(!out){console.log('NFL prop pattern: no prop board.');process.exit(0);}
  const f=join(data,'nfl-prop-pattern.json');await writeFile(f+'.tmp',JSON.stringify(out));await rename(f+'.tmp',f);
  console.log(`NFL prop pattern: ${out.picks.length} picks from the board captured ${out.capturedAt}.`);
}
