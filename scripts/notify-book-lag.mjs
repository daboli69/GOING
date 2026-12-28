// Tell the owner about NEW Book Lag plays as they appear: a Discord message (and an optional phone push) each deploy cycle.
//   node scripts/notify-book-lag.mjs [--dry]
// Secrets (set as GitHub Actions secrets, never in the repo):
//   DISCORD_WEBHOOK_URL   a Discord channel webhook (Channel settings > Integrations > Webhooks)
//   NTFY_TOPIC            optional: an ntfy.sh topic name, for a push to the ntfy phone app
// With neither set it prints what it would send and exits cleanly, so the deploy never fails on it.
//
// What counts as new: an open flag (scripts/book-lag.mjs: the book is showing it on its current board, priced at that price, and still
// below Kalshi by 2+ points) that was not announced in the last 45 minutes. A play that disappears and comes back is announced again.
// What is held back: gaps over 10 points (almost always a stale row or news), games starting within 25 minutes, and anything the quote
// book's own gates dropped. Each message says to confirm the price on the slip, because boards move faster than the 15-minute refresh.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {normName} from '../site/quote-core.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)), data=process.env.GOING_DATA||join(root,'site','data');
const readJson=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
export const RULES={minGap:.02,maxGap:.10,minLeadMin:25,renotifyAfterMin:45,maxPerMessage:10,keepDays:3};
const MARKETS={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'3PM'};
const odds=n=>(Number(n)>0?'+':'')+Number(n);
const et=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'})+' ET';

// Open flags + quote-book quotes + state -> the plays to announce now.
export function selectNew(open,quotes,state,now,rules=RULES){
  const byKey=new Map();
  for(const q of quotes||[])byKey.set([normName(q.player),q.market,Number(q.line),q.side,q.book].join('|'),q);
  const out=[];
  for(const f of open||[]){
    if(f.onBoard===false)continue;
    if(!(f.gap>=rules.minGap&&f.gap<=rules.maxGap))continue;
    const lead=(Date.parse(f.tip)-now)/60000;if(!(lead>=rules.minLeadMin))continue;
    const seen=state[f.id];if(seen&&(now-Date.parse(seen))/60000<rules.renotifyAfterMin)continue;
    const q=byKey.get([normName(f.name),f.stat,Number(f.line),f.side,f.book].join('|'));
    if(quotes?.length&&!q)continue;                 // the quote book dropped it (stale, injured, off-market): do not announce
    out.push({id:f.id,book:f.book,player:f.name,stat:f.stat,line:f.line,side:f.side,american:f.american,fair:f.kalshiMid,gap:f.gap,tip:f.tip,
      verdict:q?.check?.verdict||'No data',questionable:(q?.flags||[]).includes('questionable'),firstAmerican:f.firstAmerican});
  }
  return out.sort((a,b)=>b.gap-a.gap).slice(0,rules.maxPerMessage);
}
export function format(items){
  const lines=items.map(x=>`**${x.book}** · ${x.player} ${x.side} ${x.line} ${MARKETS[x.stat]||x.stat} · **${odds(x.american)}**\n`+
    `   Kalshi’s chance ${Math.round(x.fair*100)}% · about ${Math.round(x.gap*100)} extra wins per 100 bets · data check: ${x.verdict}${x.questionable?' · questionable on the injury report':''} · tip ${et(x.tip)}`);
  return `**New Book Lag: ${items.length} play${items.length===1?'':'s'}**\n${lines.join('\n')}\n_Confirm the price and line on your slip before betting; boards move faster than this refresh._`;
}
export const prune=(state,now,days=RULES.keepDays)=>Object.fromEntries(Object.entries(state).filter(([,t])=>now-Date.parse(t)<days*864e5));

async function post(url,body,headers={'content-type':'application/json'}){
  const r=await fetch(url,{method:'POST',headers,body});
  if(!r.ok)throw new Error('HTTP '+r.status);
}
async function main(){
  const dry=process.argv.includes('--dry'), now=Date.now();
  const [bl,qb]=await Promise.all([readJson(join(data,'book-lag.json')),readJson(join(data,'quote-book.json'))]);
  if(!bl?.open){console.log('Book Lag notifier: no Book Lag file.');return;}
  const statePath=join(data,'tracker','book-lag-notified.json');
  const state=prune((await readJson(statePath))||{},now);
  const items=selectNew(bl.open,qb?.quotes,state,now);
  if(!items.length){console.log(`Book Lag notifier: ${bl.open.length} open flags, none new.`);await save(statePath,state,bl.open,now);return;}
  const text=format(items), webhook=process.env.DISCORD_WEBHOOK_URL, topic=process.env.NTFY_TOPIC;
  if(dry||(!webhook&&!topic)){console.log('Book Lag notifier (not sent: '+(dry?'dry run':'no webhook set')+'):\n'+text);return;}
  let sent=false;
  if(webhook){try{await post(webhook,JSON.stringify({content:text.slice(0,1990),allowed_mentions:{parse:[]}}));sent=true;}catch(e){console.log('::warning::Discord post failed ('+e.message+').');}}
  if(topic){try{await post('https://ntfy.sh/'+encodeURIComponent(topic),text.replace(/\*\*/g,'').replace(/_/g,'').slice(0,3900),{Title:`New Book Lag: ${items.length}`,Tags:'chart_with_upwards_trend'});sent=true;}catch(e){console.log('::warning::ntfy push failed ('+e.message+').');}}
  if(sent){for(const x of items)state[x.id]=new Date(now).toISOString();console.log(`Book Lag notifier: sent ${items.length} new plays.`);}
  await save(statePath,state,bl.open,now);
}
// Keep "last seen" fresh for plays still open, so a play that stays open is not re-announced; one that left and returned is.
async function save(path,state,open,now){
  for(const f of open||[])if(state[f.id])state[f.id]=new Date(now).toISOString();
  await mkdir(join(path,'..'),{recursive:true});await writeFile(path+'.tmp',JSON.stringify(state));await rename(path+'.tmp',path);
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e);process.exit(1);});
