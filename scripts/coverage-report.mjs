// Public coverage report: for each scheduled NBA and NFL game, what prices visitors can see and how old they are.
// Reads the PUBLISHED files (or a local folder with --local DIR). Usage: node scripts/coverage-report.mjs [--local site/data/live]
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {easternDate} from './freshness-policy.mjs';

const local=process.argv.includes('--local')?process.argv[process.argv.indexOf('--local')+1]:null;
const now=Date.now(), today=easternDate(now);
async function read(file){
  if(local)return readFile(join(local,file),'utf8').then(JSON.parse).catch(()=>null);
  const r=await fetch(`https://goingplaybook.com/data/live/${file}?coverage=${now}`,{headers:{'user-agent':'going-coverage-report'}}).catch(()=>null);
  return r?.ok?r.json().catch(()=>null):null;
}
const age=stamp=>{const t=Date.parse(stamp);return Number.isFinite(t)?Math.round((now-t)/60000):null;};
export function gameCoverage(games,quotes,{key=g=>g.a+'|'+g.h,quoteKey=q=>q.a+'|'+q.h}={}){
  const by=new Map();
  for(const q of quotes||[])(by.get(quoteKey(q))||by.set(quoteKey(q),[]).get(quoteKey(q))).push(q);
  return (games||[]).map(g=>{
    const rows=by.get(key(g))||[];
    const newest=rows.map(q=>Date.parse(q.capturedAt)).filter(Number.isFinite);
    const markets={};for(const q of rows)markets[q.market]=(markets[q.market]||0)+1;
    return {game:g.a+' @ '+g.h,start:g.iso||g.date,status:g.status,quotes:rows.length,markets,
      newestQuoteAgeMin:newest.length?Math.round((now-Math.max(...newest))/60000):null,
      reason:rows.length?null:['FUT','PRE'].includes(g.status)||!g.status?'no quotes published for this game':'game started or finished'};
  });
}
async function main(){
  const [manifest,slate,main,nflOdds]=await Promise.all([read('manifest.json'),read(`slate-nba-${today}.json`),
    read(`nba-main-lines-${today}.json`),read('odds-nfl.json')]);
  const report={checked:new Date(now).toISOString(),source:local||'https://goingplaybook.com',manifestAgeMin:age(manifest?.updated),
    nba:{date:today,games:gameCoverage(slate,main)},
    nfl:{quotes:Array.isArray(nflOdds)?nflOdds.length:null,games:[...new Set((nflOdds||[]).map(q=>q.a+' @ '+q.h))].length,
      newestQuoteAgeMin:Array.isArray(nflOdds)&&nflOdds.length?Math.min(...nflOdds.map(q=>age(q.capturedAt)).filter(x=>x!=null)):null}};
  report.nba.summary={scheduled:report.nba.games.length,withQuotes:report.nba.games.filter(g=>g.quotes).length,
    quotedWithin25Min:report.nba.games.filter(g=>g.newestQuoteAgeMin!=null&&g.newestQuoteAgeMin<=25).length};
  console.log(JSON.stringify(report,null,1));
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
