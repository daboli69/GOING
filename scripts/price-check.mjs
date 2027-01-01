// Is the price record (docs/price-record.md) complete and unchanged? Reads saved files only and asks no odds provider for anything.
//   node scripts/price-check.mjs                the record on goingplaybook.com now
//   node scripts/price-check.mjs DIR            a tracker folder
//   node scripts/price-check.mjs [DIR] --history   also compares the saved copies on the tracker branch (needs `git fetch origin tracker`)
// Ends with code 1 when a saved row is duplicated, invalid, changed or lost. Missing prices and low coverage are reported, not failures.
import {readFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {normName} from '../site/quote-core.mjs';
import {BOARD_AGE,FRESH,mine,newRows,ours,pickKey,priceSender,readPrices,sharp,sources} from './price-record.mjs';

export const SINCE=Date.parse('2026-12-30T20:19:00Z');   // the first refresh that kept prices
const secs=t=>Math.floor(Date.parse(t)/1000), pickOf=key=>key.slice(0,key.lastIndexOf('|'));
const share=(n,of)=>of?Math.round(1000*n/of)/10:null, odds=v=>Number.isSafeInteger(v)&&Math.abs(v)>=100;

// What is wrong with a saved row, as short names. An empty list is a row that can be used.
export function rowFaults(r,pick){
  const out=[], bad=(x,name)=>{if(x)out.push(name);};
  bad(!(r.at<r.start),'made after the start');
  bad(r.board!=null&&(r.board>r.at||r.at-r.board>BOARD_AGE),'board from another time');
  for(const s of sources){
    const q=r[s];if(!q)continue;
    bad(r.board==null,'price without a board');bad(!(q[1]<=r.at),'price seen after the pick');
    bad(mine.includes(s)?!odds(q[0]):!(q[0]>0&&q[0]<1),'not a price');
    bad(r.at-q[1]>FRESH&&!r.stale?.includes(s),'old price without a mark');
  }
  // The first sighting of a pick is saved by the tracker on its own, so the two must say the same.
  if(pick?.first&&secs(pick.first.at)===r.at){
    bad(String(pick.first.odds)!==String(r.odds),'pick odds differ');
    bad(pick.market!=='Winner'&&pick.first.line!=null&&Number(pick.first.line)!==Number(r.key.slice(r.key.lastIndexOf('|')+1)),'pick line differs');
  }
  return [...new Set(out)];
}
// original: the price when the pick was first made. later: the pick moved to another line. Rows from before `original` was saved are
// told apart by the pick's own first sighting; a withdrawn pick is no longer there, so those stay unknown.
export const rowKind=(r,pick)=>r.original!=null?(r.original?'original':'later'):!pick?.first?'unknown':secs(pick.first.at)===r.at?'original':'later';
const tally=rows=>{
  const n=rows.length, has=s=>rows.filter(r=>r[s]).length, both=rows.filter(r=>r.draftkings&&r.fanatics).length, neither=rows.filter(r=>!r.draftkings&&!r.fanatics).length;
  return {rows:n,draftkings:share(has('draftkings'),n),fanatics:share(has('fanatics'),n),both:share(both,n),one:share(n-both-neither,n),neither:share(neither,n),sharp:share(rows.filter(r=>sharp.some(s=>r[s])).length,n),noBoard:rows.filter(r=>r.board==null).length};
};
// Fanatics' own archive is captured by another job at other minutes. A price it also showed within 15 minutes is confirmed.
export function confirmFanatics(rows,picks,archive){
  const at=new Map(), out={confirmed:0,other:0,notInArchive:0};
  for(const a of archive){const k=[a.game,a.market,normName(a.player),a.kind==='milestone'?a.line-.5:a.line].join('|');(at.get(k)??at.set(k,[]).get(k)).push(a.path);}
  for(const r of rows){
    const p=picks.get(pickOf(r.key));
    if(!r.fanatics||p?.sport!=='nba'||p.kind!=='prop')continue;
    const paths=at.get([p.game,p.market.toLowerCase(),normName(p.player),Number(r.key.slice(r.key.lastIndexOf('|')+1))].join('|')), m=r.fanatics[1]/60, side=p.side==='Over'?1:2;
    out[!paths?'notInArchive':paths.some(path=>path.some((s,i)=>s[side]===r.fanatics[0]&&s[0]<=m+15&&(path[i+1]?.[0]??Infinity)>=m-15))?'confirmed':'other']++;
  }
  return out;
}
export function changes(before,after){
  const now=new Map(after.map(r=>[r.key,JSON.stringify(r)]));let changed=0,lost=0;
  for(const r of before)if(!now.has(r.key))lost++;else if(now.get(r.key)!==JSON.stringify(r))changed++;
  return {compared:before.length,changed,lost};
}
export const openings=ev=>ev.filter(r=>r.prices?.open).map(r=>({key:r.ref,open:r.prices.open}));
export function check({rows,picks,ev=[],index={},archive=[],now=Date.now()}){
  const by=new Map(picks.map(p=>[p.k,p])), have=new Set(rows.map(r=>r.key)), faults={}, kinds={}, coverage={}, players={};
  for(const r of rows)for(const f of rowFaults(r,by.get(pickOf(r.key))))(faults[f]??=[]).push(r.key);
  const originals=rows.filter(r=>{const k=rowKind(r,by.get(pickOf(r.key)));kinds[k]=(kinds[k]??0)+1;return k==='original';});
  const sportOf=r=>r.key.startsWith('model|')?r.key.split('|')[1]:r.key.split('|')[0];
  for(const r of originals){
    const p=by.get(pickOf(r.key)), sport=sportOf(r), groups=['all',sport,sport+' '+(r.key.startsWith('model|')?'Winner':p?.market??'withdrawn'),...(p?.kind==='prop'?[sport+' '+p.side]:[])];
    for(const g of groups)(coverage[g]??=[]).push(r);
  }
  // A player no source ever had is often a name two feeds spell differently.
  for(const r of rows){const p=by.get(pickOf(r.key));if(p?.kind==='prop'&&r.board!=null){const x=players[p.sport+' '+p.player]??=[0,0];x[0]++;x[1]+=sources.some(s=>r[s]);}}
  const made=picks.filter(p=>ours(p)&&Date.parse(p.first?.at)>=SINCE);
  const bets=ev.filter(r=>['nba','nfl'].includes(r.sport)&&Date.parse(r.at)>=SINCE), started=bets.filter(r=>secs(r.tip)*1000<=now), closing={};
  for(const s of sources){const x=closing[s]={};for(const r of started){const v=r.prices?.closing?.[s]??'not saved yet';x[v]=(x[v]??0)+1;}}
  const newest=list=>list.length?Math.round(now/60000-Math.max(...list)/60):null;
  return {
    picks:{observations:rows.length,uniquePicks:new Set(rows.map(r=>pickOf(r.key))).size,kinds,withoutRow:made.filter(p=>!have.has(pickKey(p))).length},
    coverage:Object.fromEntries(Object.entries(coverage).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,tally(v)])),
    duplicates:rows.length-have.size, faults:Object.fromEntries(Object.entries(faults).map(([k,v])=>[k,{rows:v.length,example:v[0]}])),
    neverMatched:Object.entries(players).filter(([,x])=>x[0]>=6&&!x[1]).map(([k,x])=>k+' ('+x[0]+')'),
    fanaticsArchive:confirmFanatics(rows,by,archive),
    strongBets:{tracked:bets.length,withOpen:bets.filter(r=>r.prices?.open).length,started:started.length,closing,
      waitingHours:Math.max(0,...started.filter(r=>!r.prices?.closing).map(r=>Math.round((now-Date.parse(r.tip))/36e4)/10))},
    minutesOld:{record:index.updated?Math.round((now-Date.parse(index.updated))/60000):null,newestRow:newest(rows.map(r=>r.at)),newestBetCheck:newest(ev.flatMap(r=>r.prices?.check??[]))}
  };
}
// Runs the real collector and reader with every request caught, and counts where they go.
export async function requestHosts(){
  const hosts={}, caught=async url=>{const h=new URL(url).host;hosts[h]=(hosts[h]??0)+1;return new Response('{}');}, real=globalThis.fetch;
  globalThis.fetch=caught;
  try{await priceSender({token:'x',url:'https://live.goingplaybook.com/ev/',log(){}})('nba',[],[],()=>null,Date.now());await readPrices({token:'x',url:'https://live.goingplaybook.com/ev/'});newRows({picks:[],at:new Date().toISOString(),known:new Set(),have:new Set(),files:{},fairOver:()=>null});}
  finally{globalThis.fetch=real;}
  return hosts;
}
async function main(args){
  const dir=args.find(a=>!a.startsWith('--')), site='https://goingplaybook.com/data/tracker/';
  const read=async f=>{if(dir)return JSON.parse(await readFile(join(dir,f),'utf8'));const r=await fetch(site+f);if(r.status===404)return [];if(!r.ok)throw new Error(f+': HTTP '+r.status);return r.json();};
  const months=[], days=[];
  for(let d=new Date('2026-12-01T00:00:00Z');d<Date.now()+60*864e5;d.setUTCMonth(d.getUTCMonth()+1))months.push(d.toISOString().slice(0,7));
  for(let t=SINCE;t<Date.now()+864e5;t+=864e5)days.push(new Date(t).toISOString().slice(0,10));
  const names=dir?await readdir(dir):[...months.flatMap(m=>['pick-prices-'+m+'.json','picks-'+m+'.json']),...days.slice(-4).map(d=>'fanatics-nba-props-'+d+'.json')];
  const all=async re=>(await Promise.all(names.filter(f=>re.test(f)).map(read))).flat();
  const [rows,picks,archive,ev,index]=await Promise.all([all(/^pick-prices-\d{4}-\d\d\.json$/),all(/^picks-\d{4}-\d\d\.json$/),all(/^fanatics-nba-props-\d{4}-\d\d-\d\d\.json$/),read('ev-record.json'),read('index.json')]);
  const out=check({rows,picks,ev,index,archive});
  out.requests=await requestHosts();
  let broken=out.duplicates||Object.keys(out.faults).length||Object.keys(out.requests).some(h=>h!=='live.goingplaybook.com');
  if(args.includes('--history')){
    const git=(...a)=>execFileSync('git',a,{encoding:'utf8',maxBuffer:1<<28,stdio:['ignore','pipe','ignore']});
    out.history=git('log','origin/tracker','--format=%h %cI','--since='+new Date(SINCE).toISOString()).trim().split('\n').reverse().map(line=>{
      const [commit,at]=line.split(' '), show=f=>JSON.parse(git('show',commit+':'+f));
      const old=git('ls-tree','--name-only',commit).split('\n').filter(f=>/^pick-prices-\d{4}-\d\d\.json$/.test(f)).flatMap(show);
      return {at,picks:changes(old,rows),openPrices:changes(openings(show('ev-record.json')),openings(ev))};
    });
    broken||=out.history.some(h=>h.picks.changed+h.picks.lost+h.openPrices.changed+h.openPrices.lost);
  }
  const {coverage,history,...rest}=out;
  console.table(coverage);console.log(JSON.stringify(rest,null,1));if(history)console.table(history.map(h=>({at:h.at,rows:h.picks.compared,changed:h.picks.changed,lost:h.picks.lost,openPrices:h.openPrices.compared,openChanged:h.openPrices.changed,openLost:h.openPrices.lost})));
  console.log(broken?'PROBLEM: see above.':'Saved rows: no duplicates, no invalid rows'+(history?', nothing changed or lost.':'.'));
  if(broken)process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exit(1);});
