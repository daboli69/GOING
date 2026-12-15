// Source Tracker build: read picks from the Google Sheet published as CSV (repository variable SOURCE_SHEET_CSV),
// grade them (site/source-tracker-core.mjs) and write site/data/tracker/sources.json for the Source Tracker page.
// Patterns to test are registered in research/sources/patterns.json; their git history dates the registration.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {picksFromCsv,sourceReport} from '../site/source-tracker-core.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';

const root=join(dirname(fileURLToPath(import.meta.url)),'..'), out=join(root,'site','data','tracker','sources.json');
const LIVE='https://daboli69.github.io/GOING/data/tracker/';
const url=process.env.SOURCE_SHEET_CSV||'';

async function json(path){
  try{return JSON.parse(await readFile(join(root,'site','data','tracker',path),'utf8'));}
  catch{const r=await fetch(LIVE+path).catch(()=>null);return r?.ok?r.json():null;}
}
async function legRecords(){
  const index=await json('parlay-legs-index.json'), files=trackerFiles(index,'parlay-legs')||[];
  return (await Promise.all(files.map(f=>json(f.path+'.json')))).filter(Array.isArray).flat();
}

await mkdir(dirname(out),{recursive:true});
if(!/^https:\/\/docs\.google\.com\/spreadsheets\/.+output=csv/.test(url)){
  await writeFile(out,JSON.stringify({configured:false,generated:new Date().toISOString()}));
  console.log('Source tracker: no published sheet configured (repository variable SOURCE_SHEET_CSV).');
  process.exit(0);
}
const r=await fetch(url,{redirect:'follow'});
if(!r.ok){console.log(`::warning::Source tracker: the sheet returned ${r.status}; keeping the last report.`);process.exit(0);}
const picks=picksFromCsv(await r.text());
const patterns=JSON.parse(await readFile(join(root,'research','sources','patterns.json'),'utf8').catch(()=>'[]'));
const report=sourceReport(picks,await legRecords(),patterns);
await writeFile(out,JSON.stringify({configured:true,...report}));
console.log(`Source tracker: ${report.picks} picks from ${report.sources.length} sources, ${report.patterns.length} registered patterns.`);
