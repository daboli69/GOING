// Fetch NBA tip times (start only; scores are discarded) from the public ESPN scoreboard.
import {writeFileSync} from 'node:fs';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const out=process.argv[2],rows=[];
for(let d=Date.parse('2026-10-20');d<=Date.parse('2026-12-12');d+=864e5){
  const ds=new Date(d).toISOString().slice(0,10).replaceAll('-','');
  const r=await fetch('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates='+ds,{headers:{'User-Agent':'Mozilla/5.0 (compatible; sports-research-script)'}});
  if(!r.ok){console.warn(ds,r.status);continue;}
  const j=await r.json();
  for(const e of j.events||[]){const c=e.competitions[0].competitors;const h=c.find(x=>x.homeAway==='home').team.abbreviation,a=c.find(x=>x.homeAway==='away').team.abbreviation;rows.push({id:e.id,ds,start:e.date,h,a});}
  await sleep(200);
}
writeFileSync(out,JSON.stringify(rows));console.log(rows.length);
