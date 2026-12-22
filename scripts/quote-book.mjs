// Quote book: every NBA prop Fanatics and DraftKings are offering right now that passed the gates in site/quote-core.mjs,
// with Kalshi's fair chance and the data check attached. Written to site/data/quote-book.json for the Parlay Builder and
// scripts/auto-tickets.mjs. Reads only CURRENT snapshots (never the price archives).
//   node scripts/quote-book.mjs [--now ISO]
import {readFile,writeFile,readdir,rename} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {buildQuoteBook} from '../site/quote-core.mjs';
import {indexRows,withChecks} from '../site/data-check.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data'), live=join(data,'live'), tracker=join(data,'tracker');
const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
export const cat=async(names,dir)=>(await Promise.all(names.map(n=>readJson(join(dir,n))))).flatMap(x=>Array.isArray(x)?x:[]);

// Tracker rows for the days on the board (their form and matchup context); only the newest parts are read.
export async function recentLegs(days){
  const index=await readJson(join(tracker,'parlay-legs-index.json'));
  const files=index?.parts?trackerFiles(index,'parlay-legs'):null;
  if(!files)return [];
  const keep=files.filter(f=>days.some(d=>f.key.startsWith(d)));
  return cat(keep.map(f=>f.stem+'.json'),tracker);
}

export async function build({now=new Date().toISOString()}={}){
  const manifest=await readJson(join(live,'manifest.json')), files=await readdir(live).catch(()=>[]);
  const dates=[...new Set(files.map(f=>(f.match(/^nba-main-lines-(\d{4}-\d{2}-\d{2})\.json$/)||[])[1]).filter(Boolean))].sort();
  const pick=prefix=>files.filter(f=>f.startsWith(prefix)&&dates.some(d=>f===prefix+d+'.json'));
  const [dkMain,dkAlt,kalshi,fanatics,injuries,legs]=await Promise.all([cat(pick('nba-main-lines-'),live),cat(pick('nba-dk-alternate-lines-'),live),
    cat(pick('nba-alternate-lines-'),live),readJson(join(data,'market-watch','ladder-fanatics-nba.json')),readJson(join(live,'injuries-nba.json')),recentLegs(dates)]);
  const slate=(await Promise.all(dates.map(async date=>((await readJson(join(live,`slate-nba-${date}.json`)))||[]).map(g=>({...g,date}))))).flat();
  const qb=buildQuoteBook({now,fanatics,dkMain,dkAlt,kalshi,injuries,slate});
  const ok=withChecks(qb.quotes.filter(q=>q.status==='ok'),indexRows(legs));
  return {updated:now,manifestUpdated:manifest?.updated??null,health:qb.health,quotes:ok.map(q=>({status:'ok',sport:q.sport,book:q.book,game:q.game??null,matchup:q.matchup,tip:q.tip??null,player:q.player,market:q.market,line:q.line,side:q.side,
    american:q.american,fair:+q.fair.toFixed(4),gap:+q.gap.toFixed(4),fairSrc:q.fairSrc,ageMin:q.ageMin,flags:q.flags,check:q.check}))};
}
async function main(){
  const out=await build({now:arg('--now')||new Date().toISOString()});
  await writeFile(join(data,'quote-book.json.tmp'),JSON.stringify(out));await rename(join(data,'quote-book.json.tmp'),join(data,'quote-book.json'));
  const f=out.health.Fanatics||{};
  console.log(`Quote book: ${out.quotes.length} live quotes (Fanatics ${f.ok??0} of ${f.rows??0} rows pass the gates, board checked ${f.checkedAgoMin??'?'} min ago).`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
