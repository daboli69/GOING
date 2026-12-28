// Auto tickets: the day's best parlays at fixed odds levels, built only from the quote book (live, validated prices), plus a forward log that
// grades every ticket and every leg against what actually happened. Two sets are kept per day, book and odds level: the
// first one built (usually overnight, before most injury news) and the first one built in the last 90 minutes before the first tip.
// Logging every 15-minute rebuild would count one night's opinion dozens of times.
//   node scripts/auto-tickets.mjs
// Writes site/data/auto-tickets.json (today's tickets and the forward record) and site/data/tracker/auto-tickets-log.json (kept on the tracker branch).
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {buildTickets,eligibleLegs,legKey} from '../site/ticket-core.mjs';
import {dataKey} from '../site/data-check.mjs';
import {recentLegs} from './quote-book.mjs';
import {dec} from '../site/quote-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data'), tracker=join(data,'tracker');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
const save=async(p,o)=>{await writeFile(p+'.tmp',JSON.stringify(o));await rename(p+'.tmp',p);};

export const PRESETS=[
  {id:'steady',name:'Steady',odds:'about +250',minDecimal:3.5,maxLegs:4},
  {id:'balanced',name:'Balanced',odds:'about +500',minDecimal:6,maxLegs:5},
  {id:'stretch',name:'Stretch',odds:'about +1000',minDecimal:11,maxLegs:6}
];
export const BOOKS=['Fanatics','DraftKings'];
export const filterLegs=(quotes,book,{requireData=true}={})=>eligibleLegs(quotes,{book,minChance:.3,maxChance:.93}).filter(q=>!requireData||['Supports','Neutral'].includes(q.check?.verdict));

export function makeTickets(quotes,{requireData=true,top=3}={}){
  const out=[];
  for(const book of BOOKS){
    const legs=filterLegs(quotes,book,{requireData}), used=new Set();
    // Each player is used once per book and night, so one bad game cannot sink most of the tickets.
    for(let rank=1;rank<=top;rank++)for(const p of PRESETS){
      const [t]=buildTickets(legs.filter(q=>!used.has(q.player)),{minDecimal:p.minDecimal,maxLegs:p.maxLegs,top:1,stake:1,fanCash:false,groupOf:q=>q.matchup});
      if(!t)continue;
      for(const l of t.legs)used.add(l.player);
      out.push({preset:p.id,book,rank,requireData,...t});
    }
  }
  return out;
}
// Tickets belong to the night their games tip off. Late in the evening the board already holds tomorrow's games.
const easternDay=at=>new Date(at).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
export function nextNight(quotes,updated){
  const day=q=>q.tip?easternDay(q.tip):q.date??easternDay(updated);
  const date=quotes.map(day).filter(Boolean).sort()[0]??easternDay(updated);
  return {date,quotes:quotes.filter(q=>day(q)===date)};
}
const setKey=t=>[t.date,t.book,t.preset,...(t.set?[t.set]:[])].join('|');
// 'tip' in the last 90 minutes before the night's first game, when lineups and injuries are mostly known.
export const nearTip=(quotes,updated)=>{
  const first=Math.min(...quotes.map(q=>Date.parse(q.tip)).filter(Number.isFinite)), left=(first-Date.parse(updated))/60000;
  return left>0&&left<=90;
};
// The first set of the day per book and odds level. Also shrinks a log written before this rule existed.
export function freezeSets(log){
  const first=new Map();
  for(const t of log){const k=setKey(t);if(!first.has(k)||t.createdAt<first.get(k))first.set(k,t.createdAt);}
  return log.filter(t=>t.createdAt===first.get(setKey(t)));
}
// Range for a rate or a return, treating each night as one observation because its tickets share legs and games.
export function nightRange(rows,value){
  const nights=new Map();
  for(const t of rows){const a=nights.get(t.date)??[0,0];a[0]+=value(t);a[1]++;nights.set(t.date,a);}
  const G=nights.size,N=rows.length;if(G<5)return null;
  const m=rows.reduce((s,t)=>s+value(t),0)/N,se=Math.sqrt(G/(G-1)*[...nights.values()].reduce((s,[x,n])=>s+(x-m*n)**2,0))/N;
  return [m-1.96*se,m+1.96*se];
}
const ticketId=(date,t)=>[date,t.book,t.legs.map(l=>l.id).sort().join('+'),...(t.set?[t.set]:[])].join('#');

// Result of a leg from tracker rows: true | false | 'void' | undefined (not graded yet). Rows are keyed by date and the same data key.
export function resultIndex(rows){
  const m=new Map();
  for(const r of rows||[]){
    if(!['won','lost','void'].includes(r.result))continue;
    m.set(r.date+'|'+dataKey(r.name,r.stat,r.line,r.side),r.result==='won'?true:r.result==='lost'?false:'void');
  }
  return m;
}
export function gradeLog(log,results){
  for(const t of log){
    let lost=false,pending=false,d=1;
    for(const l of t.legs){
      const r=results.get((t.night??t.date)+'|'+l.key);
      if(r!==undefined)l.result=r;
      if(l.result===undefined||l.result===null)pending=true;else if(l.result===false)lost=true;else if(l.result===true)d*=dec(l.american);
    }
    if(lost){t.status='lost';t.return=0;}else if(pending)t.status='pending';
    else if(t.legs.every(l=>l.result==='void')){t.status='void';t.return=1;}else{t.status='won';t.return=d;}
  }
  return log;
}
// Forward record: tickets and legs, graded, against their own market chances.
export function record(log){
  const done=log.filter(t=>t.status==='won'||t.status==='lost');
  const days=new Set(done.map(t=>t.date)).size;
  const perPreset={};
  for(const p of PRESETS){
    const rows=done.filter(t=>t.preset===p.id), n=rows.length;
    perPreset[p.id]={n,nights:new Set(rows.map(t=>t.date)).size,hitRange:nightRange(rows,t=>t.status==='won'?1:0),chance:n?rows.reduce((s,t)=>s+t.chance,0)/n:null,hit:n?rows.filter(t=>t.status==='won').length/n:null,
      roi:n?rows.reduce((s,t)=>s+(t.return||0)-1,0)/n:null};
  }
  // One leg can sit on several tickets of a night. `n` counts it each time, as the running test does; `legs` counts it once.
  const legs={}, once=new Set();
  for(const t of log)for(const l of t.legs){
    if(l.result!==true&&l.result!==false)continue;
    const v=l.verdict||'No data', a=legs[v]??(legs[v]={n:0,fair:0,won:0,legs:0,legFair:0,legWon:0});
    a.n++;a.fair+=l.fair;a.won+=l.result?1:0;
    const id=[t.date,l.label??[l.player,l.market,l.side,l.line].join('|')].join('|');
    if(!once.has(id)){once.add(id);a.legs++;a.legFair+=l.fair;a.legWon+=l.result?1:0;}
  }
  for(const a of Object.values(legs)){a.fair=a.n?a.fair/a.n:null;a.hit=a.n?a.won/a.n:null;if(a.legs){a.legFair/=a.legs;a.legHit=a.legWon/a.legs;}}
  return {tickets:done.length,pending:log.filter(t=>t.status==='pending').length,days,perPreset,legsByVerdict:legs};
}

async function main(){
  const qb=await readJson(join(data,'quote-book.json'));
  if(!qb?.updated||!Array.isArray(qb.quotes)){console.log('Auto tickets: no quote book; nothing built.');return;}
  // Late at night no price is live. The record is still graded and published, with no tickets.
  const {date,quotes}=nextNight(qb.quotes,qb.updated);
  const tickets=makeTickets(quotes,{requireData:true});
  await mkdir(tracker,{recursive:true});
  const logPath=join(tracker,'auto-tickets-log.json');
  const log=freezeSets((await readJson(logPath))||[]);
  const seen=new Set(log.map(t=>t.id)), frozen=new Set(log.map(setKey));
  for(const t of [...tickets,...(nearTip(quotes,qb.updated)?tickets.map(t=>({...t,set:'tip'})):[])]){
    const id=ticketId(date,t);if(seen.has(id)||frozen.has(setKey({...t,date})))continue;seen.add(id);
    log.push({id,date,...(t.set?{set:t.set}:{}),createdAt:qb.updated,preset:t.preset,book:t.book,rank:t.rank,chance:t.chance,decimal:t.decimal,american:t.american,status:'pending',
      legs:t.legs.map(l=>{const q=qb.quotes.find(x=>legKey(x)===l.id);return {key:dataKey(l.player,l.market,l.line,l.side),label:l.label,american:l.american,fair:l.fair,matchup:l.matchup,verdict:q?.check?.verdict||'No data'};})});
  }
  // Tickets built late on December 24 from the next day's games were filed under the 24th and could never be graded.
  for(const t of log)if(t.status==='pending'&&t.date==='2026-12-24')t.night='2026-12-25';
  const days=[...new Set(log.filter(t=>t.status==='pending').map(t=>t.night??t.date))];
  const results=resultIndex(days.length?await recentLegs(days):[]);
  gradeLog(log,results);
  // Keep the log bounded: graded tickets older than 60 days drop out.
  const cutoff=new Date(Date.now()-60*864e5).toISOString().slice(0,10);
  const kept=log.filter(t=>t.date>=cutoff);
  await save(logPath,kept);
  await save(join(data,'auto-tickets.json'),{updated:qb.updated,date,presets:PRESETS,tickets,record:record(kept.filter(t=>!t.set)),recordTip:record(kept.filter(t=>t.set==='tip')),health:qb.health,note:'Built from live, validated prices only.'});
  console.log(`Auto tickets: ${tickets.length} tickets for ${date}; forward log ${kept.length} tickets (${record(kept).tickets} graded, ${kept.filter(t=>t.set==='tip').length} from near tip).`);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
