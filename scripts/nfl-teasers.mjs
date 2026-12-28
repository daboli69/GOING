// NFL Teaser Finder data: site/data/nfl-teasers.json from the game history and the coming slate (site/data/nfl-trends*.json).
//   node scripts/nfl-teasers.mjs
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {teaserLegs,classicRecord,TEASER_PRICES,TEASER_POINTS} from '../site/teaser-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data');
const read=n=>readFile(join(data,n),'utf8').then(JSON.parse).catch(()=>null);
export async function build(now=new Date()){
  const [hist,trends]=await Promise.all([read('nfl-trends-games.json'),read('nfl-trends.json')]);
  if(!hist?.games?.length||!trends?.slate?.games?.length)return null;
  const rows=hist.games.map(r=>Object.fromEntries(hist.cols.map((c,i)=>[c,r[i]])));
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(now);
  const legs=teaserLegs(rows,trends.slate.games,{today,now:now.getTime()});
  return {updated:now.toISOString(),week:trends.slate.label,season:trends.slate.season,points:TEASER_POINTS,prices:TEASER_PRICES,
    source:'DraftKings 6-point NFL teaser prices (house rules, Oct 2026). Fanatics does not publish its chart: check your slip.',
    games:rows.filter(r=>r.hs!=null).length,legs,classic:{y2018:classicRecord(rows,2018),y2022:classicRecord(rows,2022)},
    spots:Object.fromEntries(['dogs','favorites'].map(k=>[k,{y2018:classicRecord(rows,2018,k),y2022:classicRecord(rows,2022,k)}]))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const out=await build();
  if(!out){console.log('NFL teasers: no slate or history.');process.exit(0);}
  const f=join(data,'nfl-teasers.json');await writeFile(f+'.tmp',JSON.stringify(out));await rename(f+'.tmp',f);
  console.log(`NFL teasers: ${out.legs.length} legs, ${out.legs.filter(l=>l.classic).length} in classic spots.`);
}
