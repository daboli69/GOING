// GOING CBB Ensemble Forecasts: log every pregame forecast with the sportsbook line shown beside it, then grade
// finished games for the forward tests. Reads site/data/cbb-model.json; writes site/data/tracker/cbb-ensemble.json
// (the log) and site/data/tracker/cbb-record.json (the graded record the page reads).
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {cbbForwardStart,logCbb,cbbRecord} from '../site/cbb-forward.mjs';
import {espnDay} from './cbb-model-data.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data'),out=join(data,'tracker');
const read=f=>readFile(join(data,f),'utf8').then(JSON.parse).catch(()=>null);
const nowIso=new Date(Date.parse(process.env.TRACK_NOW||'')||Date.now()).toISOString();
const feed=await read('cbb-model.json');
if(!feed){console.log('::warning::No GOING CBB ensemble feed to log.');process.exit(0);}
const log=await read('tracker/cbb-ensemble.json')||{games:{}};
logCbb(log,feed,nowIso);
const now=Date.parse(nowIso), settleWindow=21*24*3600e3;
const due=new Set(Object.entries(log.games).filter(([id,g])=>{
  const age=now-Date.parse(g.start);
  return g.date>=cbbForwardStart&&log.graded?.[id]?.source!=='ESPN final'&&age>=2*3600e3&&age<=settleWindow;
}).map(([,g])=>g.date));
const events=[];
const days=[...due].sort();
for(let i=0;i<days.length;i+=4){
  for(const daily of await Promise.all(days.slice(i,i+4).map(espnDay)))if(daily)events.push(...daily);
}
const record=cbbRecord(log,events);
await mkdir(out,{recursive:true});
await writeFile(join(out,'cbb-ensemble.json'),JSON.stringify(log));
await writeFile(join(out,'cbb-record.json'),JSON.stringify({updated:nowIso,...record}));
console.log(`GOING CBB ensemble log: ${Object.keys(log.games).length} games; graded ${record.games.n}; spread bets ${record.spread.n}, total bets ${record.total.n}.`);
