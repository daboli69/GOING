// After the games: compares the King of the Court colors, player leans, Big Night Watch and prop leans saved before tip with the final box scores.
// Runs every deploy and fills in as games end. A finished night is read once more four hours later, for stat corrections, and then never changed. Writes site/data/tracker/nba-night-review.json.
import {readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadNbaFinals} from './nba-finals.mjs';
import {reviewNight} from '../site/nba-night-review.mjs';
import {seasonFor} from '../site/season.mjs';

export async function review(data,{load=loadNbaFinals,now=Date.now()}={}){
  const read=name=>readFile(join(data,name),'utf8').then(JSON.parse).catch(()=>null), store=join(data,'tracker','nba-night-review.json');
  const [file,calls,leans,props,totals]=await Promise.all(['review','king-calls','leans','stat-leans','totals'].map(f=>read(`tracker/nba-${f==='review'?'night-review':f}.json`)));
  const nights=file?.nights??[];let changed=0;
  for(const n of (calls?.nights??[]).slice(-3)){
    const old=nights.findIndex(x=>x.date===n.date), l=leans?.days?.[n.date], p=props?.days?.[n.date];
    // The leans of a night are cleared once its games are settled, so a night without them can no longer be reviewed.
    const full=old>=0&&nights[old].done>=nights[old].games;   // a full night is read once more four hours later: the league corrects some stats
    if(full&&(nights[old].checked||now-Date.parse(nights[old].at)<4*36e5)||!l?.players||!p?.players)continue;
    const finals=await load(n.ids,{refresh:full});if(!finals.size||(full?finals.size<nights[old].done:finals.size<=(nights[old]?.done??0)))continue;
    const names=(await read(`nba-${seasonFor('nba',n.date)}.json`))?.players??{}, known=new Map([...n.players,...l.players,...(l.highs??[]),...p.players].map(x=>[String(x.id),[x.name,x.team]]));
    const row={...reviewNight({night:n,leans:l,props:p,totals:totals?.games,finals,person:id=>known.get(id)??[names[id]?.[0]??'Unknown player',names[id]?.[3]??'']}),at:new Date(now).toISOString()};
    if(full)row.checked=true;
    if(old<0)nights.push(row);else nights[old]=row;changed++;
  }
  nights.sort((a,b)=>a.date.localeCompare(b.date));
  await writeFile(store+'.tmp',JSON.stringify({updated:new Date(now).toISOString(),since:'2026-12-29',nights}));await rename(store+'.tmp',store);
  return {nights,changed};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {nights,changed}=await review(process.env.REVIEW_DATA||fileURLToPath(new URL('../site/data/',import.meta.url))), n=nights.at(-1);
  console.log(`Night review: ${changed?'updated':'nothing new'}${n?`, ${n.date} has ${n.done} of ${n.games} games`:''}.`);
}
