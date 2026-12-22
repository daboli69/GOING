// Download the NBA leg tracker's published files (every part) into a folder, for research scripts.
// Usage: node scripts/fetch-nba-legs.mjs OUT_DIR [BASE_URL]
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {fetchData} from './read-data.mjs';
const [out,base='https://goingplaybook.com/data/tracker/']=process.argv.slice(2);
await mkdir(out,{recursive:true});
const index=await (await fetch(base+'parlay-legs-index.json')).json();
const files=trackerFiles(index,'parlay-legs')||[];
let n=0;
for(const f of files){
  await writeFile(join(out,'parlay-legs-'+f.key+'.json'),JSON.stringify(await fetchData(base+f.file)));n++;
}
console.log(`NBA leg tracker: ${n} files`);
