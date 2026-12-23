// Book Lag alerts: during NBA hours, compare Fanatics and DraftKings with Kalshi every two minutes and send new plays to the owner's
// Discord (and, optionally, phone). Run by .github/workflows/book-lag-alerts.yml, separate from the site deploy: waiting for a deploy
// added about 15 minutes to every alert.
//   node scripts/book-lag-alerts.mjs            the loop: ends when today's games are too close to tip, or after LOOP_MINUTES
//   node scripts/book-lag-alerts.mjs --test     send one test message and stop
//   node scripts/book-lag-alerts.mjs --dry      one pass, printed instead of sent
// Secrets (GitHub Actions secrets, never in the repo): BALLDONTLIE_API_KEY, DISCORD_WEBHOOK_URL and/or NTFY_TOPIC (an ntfy.sh topic).
//
// A play is a quote that passes every gate in site/quote-core.mjs, 2 to 10 points below Kalshi, 60+ minutes before tip (the rule
// Book Lag was tested on). It is announced once, and again only if it was gone for 45 minutes.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath,compactInjuries} from '../site/feeds.mjs';
import {buildQuoteBook,normName} from '../site/quote-core.mjs';
import {bdlReader,joinGames,draftKingsLines} from './nba-book-lines.mjs';
import {fanaticsPlayerProps} from './capture-ladder-fanatics.mjs';
import {publicQuotes} from './market-data.mjs';

const site='https://goingplaybook.com', minute=60000;
export const RULES={minGap:.02,maxGap:.10,minLeadMin:60,renotifyAfterMin:45,maxPerPass:10,keepDays:3,everyMin:2,slateEveryMin:10,startHourET:9,failuresBeforeWarning:5};
const SHORT={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'3PM'};
const odds=n=>(Number(n)>0?'+':'')+Number(n);
const et=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'})+' ET';
const dayET=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const hourET=t=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(t));
export const playKey=q=>[normName(q.player),q.market,Number(q.line),q.side,q.book].join('|');
const playId=q=>[dayET(Date.parse(q.tip)),playKey(q)].join('|');

// Every quote that is a Book Lag play right now, biggest gap first.
export const openPlays=(quotes,now,rules=RULES)=>quotes.filter(q=>q.status==='ok'&&q.tip&&q.gap>=rules.minGap&&q.gap<=rules.maxGap&&
  (Date.parse(q.tip)-now)/minute>=rules.minLeadMin).sort((a,b)=>b.gap-a.gap);
// The open plays not announced yet. `state` maps a play to when it was last seen open.
export const newPlays=(open,state,now,rules=RULES)=>open.filter(q=>{const seen=Date.parse(state[playId(q)]);
  return !(now-seen<rules.renotifyAfterMin*minute);}).slice(0,rules.maxPerPass);
// Announced plays that are still open stay "seen"; old entries drop out.
export function remember(state,open,sent,now,rules=RULES){
  const stamp=new Date(now).toISOString(), next=Object.fromEntries(Object.entries(state).filter(([,t])=>now-Date.parse(t)<rules.keepDays*864e5));
  for(const q of open)if(now-Date.parse(next[playId(q)])<rules.renotifyAfterMin*minute)next[playId(q)]=stamp;
  for(const q of sent)next[playId(q)]=stamp;
  return next;
}
export const active=(games,now,rules=RULES)=>hourET(now)>=rules.startHourET&&games.some(g=>(Date.parse(g.iso)-now)/minute>=rules.minLeadMin);

// Discord refuses messages over 2,000 characters, so a busy pass becomes several messages instead of a cut-off one.
// Returns [{text, plays}] so only the plays in a delivered message are remembered.
export function messages(plays,verdicts=new Map(),limit=1900){
  const foot='_Check the line and price on your slip before betting._', out=[];let lines=[], held=[];
  const text=()=>`**New Book Lag play${lines.length===1?'':'s'}**\n${lines.join('\n')}\n${foot}`;
  for(const q of plays){
    const verdict=verdicts.get(playKey(q));
    lines.push(`**${q.book} ${odds(q.american)}** · ${q.player} ${q.side} ${q.line} ${SHORT[q.market]||q.market}\n`+
      `Kalshi fair ${Math.round(q.fair*100)}%, ${(q.gap*100).toFixed(1)} pts better than the price${verdict?' · season data: '+verdict:''}${q.flags?.includes('questionable')?' · listed questionable':''} · ${et(q.tip)}`);
    held.push(q);
    if(text().length>limit&&lines.length>1){const line=lines.pop(), play=held.pop();out.push({text:text(),plays:held});lines=[line];held=[play];}
  }
  if(lines.length)out.push({text:text(),plays:held});
  return out;
}

export function sender(env=process.env,post=fetch){
  const webhook=env.DISCORD_WEBHOOK_URL?.trim(), topic=env.NTFY_TOPIC?.trim();
  const to=async(name,url,init)=>{
    for(let i=0;i<2;i++){
      const r=await post(url,{method:'POST',signal:AbortSignal.timeout(10000),...init}).catch(()=>null);
      if(r?.ok)return true;
      if(r?.status!==429){console.log(`::warning::${name} did not accept the message (${r?'HTTP '+r.status:'no answer'}).`);return false;}
      await wait(Math.min(10,Number(r.headers?.get('retry-after'))||2)*1000);
    }
    console.log(`::warning::${name} is rate limiting.`);return false;
  };
  if(!webhook&&!topic)return null;
  return async text=>{
    const done=await Promise.all([
      webhook&&to('Discord',webhook,{headers:{'content-type':'application/json'},body:JSON.stringify({content:text,allowed_mentions:{parse:[]}})}),
      topic&&to('ntfy','https://ntfy.sh/'+encodeURIComponent(topic),{headers:{Title:'GOING Book Lag'},body:text.replace(/\*\*|_/g,'')})]);
    return webhook?done[0]:done[1];
  };
}

const json=async(url,ms=10000)=>{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(new URL(url).host+' HTTP '+r.status);return r.json();};
// Kalshi limits requests per internet address, and GitHub's machines share theirs, so a read can come back without some markets.
// Read those again before giving up on them. Returns the lines and the markets still missing.
export async function kalshiLines(games,{read=publicQuotes,sleep=wait,tries=3}={}){
  let need=Object.keys(SHORT);const lines=[];
  for(let i=0;i<tries&&need.length;i++){
    if(i)await sleep(3000);
    const failed=new Set();let rows=[];
    await read('nba',games,{only:need,onAlternates:r=>{rows=r;},onFailure:f=>f.forEach(x=>failed.add(x.market))});
    lines.push(...rows.filter(r=>!failed.has(r.market)));need=need.filter(m=>failed.has(m));
  }
  return {lines,missing:need};
}
const books=['fanatics','draftkings'];
export async function board(read,game_id,vendors=books){
  const data=[], cursors=new Set(), params={game_id,'vendors[]':vendors};
  for(;;){
    const page=await read('/nba/v2/odds/player_props',params);
    data.push(...page.data);
    if(page.more==null)return {data,pages:cursors.size+1};
    const cursor=String(page.more);
    if(!cursor||cursors.has(cursor)||cursors.size>=99)throw Error('Invalid NBA prop pagination');
    cursors.add(cursor);params.cursor=cursor;
  }
}
// Compare exact offer identities. Prices can move between successive reads.
async function audit(read){
  const now=Date.now(), games=await read('/nba/v1/games',{'dates[]':[dayET(now)],per_page:100});
  const identity=o=>JSON.stringify([o.game_id,o.vendor,o.player_id,o.prop_type,o.market?.type,o.line_value]);
  const totals={fanatics:0,draftkings:0};
  let mismatch=0;
  for(const game of games.data){
    if(game.postponed||!(Date.parse(game.datetime)>now))continue;
    const combined=await board(read,game.id);
    for(const vendor of books){
      const solo=await board(read,game.id,[vendor]);
      const keys=x=>new Set(x.data.filter(o=>o.vendor===vendor&&o.game_id===game.id).map(identity));
      const a=keys(combined), b=keys(solo);
      const missing=[...b].filter(k=>!a.has(k)).length, extra=[...a].filter(k=>!b.has(k)).length;
      totals[vendor]+=a.size;mismatch+=missing+extra;
      console.log(game.id,vendor,'combined',a.size,'single',b.size,'pages',combined.pages,solo.pages,'missing',missing,'extra',extra);
    }
  }
  console.log('Combined offer counts',totals);
  if(mismatch||!totals.fanatics||!totals.draftkings)throw Error('Book coverage not confirmed');
}

// Live prices. The schedule, injuries, provider game list and the site's data checks change slowly and are re-read every ten minutes.
export function reader(key,{rules=RULES}={}){
  const bdl=bdlReader(key), players=new Map();let slow=null;
  const refresh=async now=>{
    const date=dayET(now), [board,injuries,listed,book]=await Promise.all([json(`${ESPN}/${sportPath.nba}/scoreboard?dates=${date.replaceAll('-','')}`),
      json(`${ESPN}/${sportPath.nba}/injuries`),bdl('/nba/v1/games',{'dates[]':[date],per_page:100}),json(site+'/data/quote-book.json',20000).catch(()=>null)]);
    if(!Array.isArray(board?.events))throw new Error('NBA schedule format was unexpected');
    if(!Array.isArray(injuries?.injuries))throw new Error('Injury report format was unexpected');
    slow={at:now,date,slate:scoreboard(board,'nba').map(g=>({...g,date})),injuries:compactInjuries(injuries),listed:listed.data,
      verdicts:new Map((book?.quotes||[]).filter(q=>q.check?.verdict&&q.check.verdict!=='No data').map(q=>[playKey(q),q.check.verdict]))};
  };
  return {
    async slate(now){if(!slow||slow.date!==dayET(now)||now-slow.at>=rules.slateEveryMin*minute)await refresh(now);
      return slow.slate.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now);},
    verdicts:()=>slow.verdicts,
    async quotes(games,now){
      const wanted=games.filter(g=>(Date.parse(g.iso)-now)/minute>=rules.minLeadMin), matched=joinGames(wanted,slow.listed,now,{statuses:['FUT','PRE'],tolerance:30*minute});
      if(!matched.size)throw new Error('the odds provider matched none of '+wanted.length+' games');
      const [boards,{lines,missing:unread}]=await Promise.all([Promise.all([...matched.keys()].map(game_id=>board(bdl,game_id))),
        kalshiLines(wanted)]);
      const offers=boards.flatMap(b=>b.data), missing=[...new Set(offers.map(o=>o.player_id))].filter(id=>Number.isSafeInteger(id)&&!players.has(id));
      for(let i=0;i<missing.length;i+=100)for(const p of (await bdl('/nba/v1/players',{'player_ids[]':missing.slice(i,i+100),per_page:100})).data)players.set(p.id,p);
      const people=[...players.values()], at=Date.now(), {quotes:dkMain,alternates:dkAlt}=draftKingsLines(matched,people,offers,at);
      console.log('Provider rows',...books.map(book=>book+' '+offers.filter(o=>o.vendor===book).length),'pages',boards.reduce((n,b)=>n+b.pages,0));
      return {unread,quotes:buildQuoteBook({now:new Date(at).toISOString(),fanatics:{checked:new Date(at).toISOString(),props:fanaticsPlayerProps(wanted,slow.listed,people,offers,at)},
        dkMain,dkAlt,kalshi:lines,injuries:slow.injuries,slate:wanted}).quotes};
    }
  };
}

// The loop, with everything outside it passed in so the tests can drive it.
export async function watch({source,send,load,save,minutes,rules=RULES,now=()=>Date.now(),sleep=wait,log=console.log}){
  const end=now()+minutes*minute;let {_health,...state}=await load(), failures=_health?.failures||0, warned=!!_health?.warned;
  log('Restored '+Object.keys(state).length+' remembered plays');
  while(now()<end){
    const started=now();
    try{
      const games=await source.slate(started);
      if(!active(games,started,rules)){log('No NBA game to watch right now.');return state;}
      const {quotes,unread}=await source.quotes(games,started), open=openPlays(quotes,now(),rules), fresh=newPlays(open,state,now(),rules), sent=[];
      // A message that fails is not remembered, so its plays are tried again on the next pass.
      for(const m of messages(fresh,source.verdicts()))if(await send(m.text))sent.push(...m.plays);
      state=remember(state,open,sent,now(),rules);
      log(`${new Date(started).toISOString()} · ${quotes.filter(q=>q.status==='ok').length} verified quotes · ${open.length} open plays · ${sent.length} of ${fresh.length} new plays sent · ${Math.round((now()-started)/1000)}s`);
      // What could be read has been sent; a pass with a stat missing still counts toward the warning.
      if(unread.length)throw new Error('no Kalshi prices for '+unread.join(', '));
      if(warned)warned=!await send('Book Lag alerts are working again.');
      failures=0;
    }catch(e){
      failures++;log('::warning::Pass failed: '+e.message);
      if(failures>=rules.failuresBeforeWarning&&!warned)warned=await send(`Book Lag alerts are missing plays: ${failures} checks in a row failed (${e.message}). Still trying.`);
    }
    await save(failures||warned?{...state,_health:{failures,warned}}:state);
    await sleep(Math.max(1000,started+rules.everyMin*minute-now()));
  }
  return state;
}

async function main(){
  if(process.argv.includes('--audit'))return audit(bdlReader(process.env.BALLDONTLIE_API_KEY));
  const dry=process.argv.includes('--dry'), send=dry?async text=>{console.log(text);return true;}:sender();
  if(!send){console.log('Alerts are off: add the DISCORD_WEBHOOK_URL (or NTFY_TOPIC) repository secret. See docs/book-lag-alerts.md.');return;}
  if(process.argv.includes('--test')){
    if(!await send('GOING is connected. New Book Lag plays will show up here.'))throw new Error('The test message was not accepted.');
    console.log('Test message sent.');return;
  }
  const key=process.env.BALLDONTLIE_API_KEY;
  if(!key)throw new Error('BALLDONTLIE_API_KEY is not set.');
  const file=process.env.STATE_FILE||'.alerts/state.json';
  await watch({source:reader(key),send,minutes:dry?.01:Number(process.env.LOOP_MINUTES)||170,
    load:()=>readFile(file,'utf8').then(JSON.parse).catch(()=>({})),
    save:async state=>{if(dry)return;await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(state));await rename(file+'.tmp',file);}});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
