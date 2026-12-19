// Evidence levels for GOING's pick tools from the Pick Tracker (site/evidence.mjs explains the scale). Runs each deploy
// after the picks are graded; writes site/data/evidence.json.
//   node scripts/evidence.mjs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {blank,add,edgeOverPrice,edgeT} from '../site/track-core.mjs';
import {ROUTE_TOOLS,evidenceLevel} from '../site/evidence.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=join(root,'site','data'), tracker=join(data,'tracker');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);

// One route's record: every pick any of its tools made, each pick once (a pick shared by two tools counts once).
export function routeRecord(picks,tools){
  const s=blank(), seen=new Set();
  let graded=0;
  for(const p of picks){
    // Only the side the tool recommended: tracked lines it leaned against are not its picks.
    const t=tools.find(t=>p.tools?.[t]&&p.tools[t].lean!==false);
    if(!t||seen.has(p.k))continue;
    seen.add(p.k);
    if(p.result&&p.result!=='void')graded++;
    add(s,p,p.tools[t].prob);
  }
  const games=Object.keys(s.egames||{}).length;
  return {graded,priced:s.exN||0,games,edge:edgeOverPrice(s),t:edgeT(s)};
}

export function evidenceFor(picks){
  const routes={};
  for(const [key,tools] of Object.entries(ROUTE_TOOLS)){
    const r=routeRecord(picks,tools), level=evidenceLevel(r);
    if(level)routes[key]={...level,...r};
  }
  return routes;
}

async function main(){
  const index=await readJson(join(tracker,'index.json'));
  const months=index?.months||[];
  const picks=(await Promise.all(months.map(m=>readJson(join(tracker,`picks-${m}.json`))))).filter(Array.isArray).flat();
  if(!picks.length){console.warn('Evidence: no tracker picks found; keeping the last file.');return;}
  const routes=evidenceFor(picks);
  const out={updated:new Date().toISOString(),picks:picks.length,routes};
  await writeFile(join(data,'evidence.json.tmp'),JSON.stringify(out));await rename(join(data,'evidence.json.tmp'),join(data,'evidence.json'));
  console.log('Evidence:',Object.entries(routes).map(([k,v])=>k+' '+v.level).join(', '));
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
