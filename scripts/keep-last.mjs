// Boards built late in the deploy are not in any cache, so a failed build step used to leave visitors a missing file.
// This puts back the copy goingplaybook.com already serves, with its own date. scripts/health.mjs reports the age.
import { access, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const boards=['best-bets.json','quote-book.json','nfl-teasers.json','nfl-prop-pattern.json','nfl-weather.json','nba-trends.json',
  'nfl-trends.json','book-lag.json','nfl-book-lag.json','book-lag-more.json','price-finder.json','best-estimate.json','alert-record.json','ev-record.json','alert-checks.json','evidence.json','college/fbs-ensemble.json','cbb-model.json','yard/board.json','yard/board-full.json','yard/odds.json',
  'yard/history.json','yard/results.json','yard/summary.json'];
export async function keepLast(dir,{read=fetch,files=boards,origin='https://goingplaybook.com/data/'}={}){
  const kept=[], lost=[];
  await Promise.all(files.map(async file=>{
    const path=join(dir,file);
    if(await access(path).then(()=>true,()=>false))return;
    try{
      const r=await read(origin+file,{signal:AbortSignal.timeout(20000)});
      if(!r.ok)throw new Error('HTTP '+r.status);
      const text=await r.text();JSON.parse(text);   // a missing page answers with HTML
      await mkdir(dirname(path),{recursive:true});await writeFile(path,text);kept.push(file);
    }catch{lost.push(file);}
  }));
  return {kept:kept.sort(),lost:lost.sort()};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {kept,lost}=await keepLast(fileURLToPath(new URL('../site/data/',import.meta.url)));
  if(kept.length)console.log('::warning::Kept the last published copy of '+kept.join(', '));
  if(lost.length)console.log('::warning::No copy available for '+lost.join(', '));
  if(!kept.length&&!lost.length)console.log('Every board was built.');
}
