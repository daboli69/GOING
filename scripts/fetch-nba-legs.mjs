// Download the NBA leg tracker's published files (every part) into a folder, for research scripts.
// Usage: node scripts/fetch-nba-legs.mjs OUT_DIR [BASE_URL]
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {trackerFiles} from '../site/tracker-layout.mjs';
const [out,base='https://daboli69.github.io/GOING/data/tracker/']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const index=await (await fetch(base+'parlay-legs-index.json')).json();
const files=trackerFiles(index,'parlay-legs')||[];
let n=0;
for(const f of files){
  const r=await fetch(base+f.path+'.json');
  if(!r.ok)throw new Error('missing tracker file '+f.path);
  await writeFile(join(out,'parlay-legs-'+f.key+'.json'),await r.text());n++;
}
console.log(`NBA leg tracker: ${n} files`);
