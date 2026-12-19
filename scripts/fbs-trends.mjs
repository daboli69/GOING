// GOING FBS Trends: the GOING LONG Trends engine (site/nfl-trends-core.mjs) run on FBS games since 2022 with ESPN's
// DraftKings closing lines (scripts/fbs-history.mjs). Writes site/data/college/fbs-trends.json and fbs-trends-games.json.
//   node scripts/fbs-trends.mjs [--date YYYY-MM-DD]
import {readFile,writeFile,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {publishCompact} from './nfl-trends.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), out=join(root,'site','data');
const SOURCE='https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard';
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
async function save(p,v){await writeFile(p+'.tmp',JSON.stringify(v));await rename(p+'.tmp',p);}
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);

// History records to the compact columns: season, week, type, date, time, away, home, away score, home score, neutral,
// spread (home favored positive, as nflverse), total, away and home moneylines, rest days, conference game, roof.
// Postseason games are grouped by calendar week from the first postseason game (weeks 101, 102, ...).
export function compactFbs(history){
  const games=[...history].filter(g=>g.away&&g.home&&g.date).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  const firstPost=new Map();
  for(const g of games)if(g.type==='POST'&&!firstPost.has(g.season))firstPost.set(g.season,g.date);
  const last=new Map();
  return games.map(g=>{
    const rest=t=>{const k=g.season+'|'+t, prev=last.get(k);return prev?days(prev,g.date):null;};
    const ar=rest(g.awayId||g.away), hr=rest(g.homeId||g.home);
    last.set(g.season+'|'+(g.awayId||g.away),g.date);last.set(g.season+'|'+(g.homeId||g.home),g.date);
    const week=g.type==='POST'?101+Math.floor(days(firstPost.get(g.season),g.date)/7):g.week;
    return [g.season,week,g.type,g.date,g.time||'',g.away,g.home,g.as??null,g.hs??null,g.neutral?1:0,
      g.spread==null?null:-g.spread,g.total??null,g.aml??null,g.hml??null,ar,hr,g.conference?1:0,g.indoor?'dome':'outdoors'];
  });
}
export const fbsLabel=g=>g.type==='POST'?'Postseason, week '+(g.week-100):'Week '+g.week;

async function main(){
  const history=await readJson(join(out,'college','fbs-history.json'))||await readJson(join(root,'scripts','data','fbs-history-seed.json'));
  if(!history?.length)throw new Error('No FBS history');
  const compact=compactFbs(history);
  const previous=await readJson(join(out,'college','fbs-trends.json'));
  const now=arg('--date')||new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(new Date());
  const {trends,games}=await publishCompact(compact,{now,previous,source:SOURCE,labelOf:fbsLabel,log:()=>{}});
  await save(join(out,'college','fbs-trends-games.json'),games);await save(join(out,'college','fbs-trends.json'),trends);
  console.log(`FBS trends: ${compact.length} games, ${trends.slate?.games.length??0} upcoming, ${trends.weeks.length} graded weeks.`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
