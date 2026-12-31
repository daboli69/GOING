// NBA Live: during games, every ten seconds, one small file for the NBA Live page: the score, each player's stats against the pregame line and
// GOING's projection, and what Fanatics, DraftKings and Kalshi charge right now. Sent to the live Worker (workers/live-prices).
// Run by .github/workflows/nba-live.yml. It stops in seconds when no game is on or about to start.
//   node scripts/nba-live.mjs           the loop
//   node scripts/nba-live.mjs --once F  one pass, written to file F
// Secrets: PROPLINE_API_KEY, CLOUDFLARE_API_TOKEN (only used to make the write key). Prices are read every 20 seconds, or once a minute when the
// day's provider requests would run short; scores and box scores (ESPN's) every pass.
import {writeFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {normName} from '../site/quote-core.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {implied} from '../site/math.mjs';
import {boxOf} from '../site/nba-live-game.mjs';
import {opportunityMeans} from '../site/nba-opportunity.mjs';
import {TARGET,backedPicks,edge,gameClock,kalshiChance,liveProjection,liveStats,statKey,targetOf,targetRecord} from '../site/nba-live-core.mjs';
import {alertsPerHour,dayET,gameOf,legOf,needUntil,propOffers,proplineReader,readBoard} from './propline.mjs';
import {liveKey} from './live-key.mjs';
import {slipSender} from './bet-slips.mjs';

export const RULES={everySec:10,pricesSec:20,slowSec:60,othersPerMin:1.1,slipsSec:55,worth:.005,heldGapSec:120,beforeMin:12,startWithinMin:45,minutes:340,patienceSec:3,reserve:350,lineSpread:3,oldPriceMin:3,pairedSec:90,idleSec:600,recheckHours:8};
const site='https://goingplaybook.com', code=t=>teamCode('nba',t), books={fanatics:'Fanatics',draftkings:'DraftKings'};
export const markets=['h2h','spreads','totals',...Object.keys(liveStats)];
const bookmakers='fanatics,draftkings,kalshi';
const plain=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');

export {boxOf};
// Each player's main line before tip, by stat. Fanatics first, DraftKings when Fanatics has none.
const uneven=pair=>Math.abs(implied(pair.Over)-implied(pair.Under));
export function pregameLines(offers){
  const by=new Map();
  for(const o of offers){
    if(o.kind!=='over_under'||!books[o.book]||!liveStats[o.market])continue;
    const k=[normName(o.player),liveStats[o.market]].join('|'), b=by.get(k)??by.set(k,{}).get(k);((b[o.book]??={})[o.line]??={})[o.side]=o.american;
  }
  const out={};
  for(const [k,b] of by)for(const book of ['fanatics','draftkings']){
    const two=Object.entries(b[book]||{}).filter(([,p])=>p.Over!=null&&p.Under!=null).sort((x,y)=>uneven(x[1])-uneven(y[1]))[0];
    if(two){out[k]={line:Number(two[0]),book:books[book]};break;}
  }
  return out;
}
// The same from the provider's closing prices, for a run that starts after tip.
export function closingLines(event){
  const offers=[];
  for(const b of event?.bookmakers||[])for(const m of b.markets||[]){
    if(m.period||!liveStats[m.key]||m.line_type!=='main')continue;
    for(const o of m.outcomes||[]){const leg=legOf(o);if(leg&&Number.isFinite(o.price))offers.push({...leg,player:plain(leg.player),book:b.key,market:m.key,american:o.price});}
  }
  return pregameLines(offers);
}
// The offer to show for one line: over/under before a "15+" milestone, then the one seen last.
const best=(list,line)=>list.filter(o=>o.line===line).sort((x,y)=>(x.kind==='milestone')-(y.kind==='milestone')||Date.parse(y.checked)-Date.parse(x.checked))[0]??null;
const round3=x=>x==null?null:+x.toFixed(3);

// One game: its provider event's live offers + ESPN's box score -> what the page shows.
// `idle`: players who have not played for ten minutes of game time (hurt, or out of the rotation tonight).
// `held` remembers when a price first looked better than Kalshi. Once the book and Kalshi have both been seen again and it still does, the
// price counts as real; most of the ones that do not last are prices the book had not updated yet.
export function liveGame({game,box,offers,pre,projections,idle=new Set(),held=new Map(),now=Date.now()}){
  const clock=gameClock(box.period,box.clock), lead=box.sh-box.sa, mine=offers.filter(o=>o.game.id===game.event);
  const groups=new Map(), of=(market,player)=>market+'|'+normName(player);
  for(const o of mine){const k=of(o.market,o.player);(groups.get(k)??groups.set(k,[]).get(k)).push(o);}
  // One line at every book: each book's price for one side, Kalshi's chance for it, and the age of the oldest price shown. `apart` names
  // the books whose price and Kalshi's were not seen at about the same time: a gap between those two can be the clock, not the price.
  const offerOf=(list,side,line,what)=>{
    const at=(book,s)=>best(list.filter(o=>o.book===book&&o.side===s&&(book!=='kalshi'||o.kind==='over_under')),line), seen=o=>Date.parse(o.checked);
    const k=[at('kalshi','Over'),at('kalshi','Under')], c=k[0]&&k[1]?kalshiChance(k[0].american,k[1].american):null, out={line,chance:round3(c==null?null:side==='Over'?c:1-c),prices:{},apart:[]};
    let oldest=c==null?Infinity:Math.min(seen(k[0]),seen(k[1]));
    for(const [b,name] of Object.entries(books)){
      const o=at(b,side);if(!o)continue;
      out.prices[name]=o.american;oldest=Math.min(oldest,seen(o));
      if(c!=null&&Math.max(Math.abs(seen(o)-seen(k[0])),Math.abs(seen(o)-seen(k[1])))>RULES.pairedSec*1000)out.apart.push(name);
      if(!what||c==null)continue;
      const key=[game.id,what,side,line,name].join('|'), was=held.get(key), both=Math.min(seen(k[0]),seen(k[1]));
      if(out.apart.includes(name)||!(edge(out.chance,o.american)>=RULES.worth))held.delete(key);
      else{
        const first=was&&now-was.last<RULES.heldGapSec*1000?was:{book:seen(o),kalshi:both};
        held.set(key,{...first,last:now});
        if(seen(o)>first.book&&both>first.kalshi)(out.held??=[]).push(name);
      }
    }
    out.age=Number.isFinite(oldest)?Math.max(0,Math.round((now-oldest)/1000)):null;
    return out;
  };
  // How likely the Over is, from Kalshi, or from a book's own two prices without its margin.
  const chanceOf=(list,line)=>offerOf(list,'Over',line).chance??Object.keys(books).map(b=>{const [a,z]=['Over','Under'].map(s=>implied(best(list.filter(o=>o.book===b&&o.side===s),line)?.american));return a&&z?a/(a+z):null;}).find(x=>x!=null)??null;
  const lines=[];
  for(const market of ['h2h','spreads','totals']){
    const list=mine.filter(o=>o.market===market), booked=[...new Set(list.filter(o=>books[o.book]).map(o=>o.line))];
    // The lines nearest to even, the same ones for both sides.
    const near=booked.map(line=>({line,c:chanceOf(list,line)})).filter(x=>x.c!=null).sort((x,y)=>Math.abs(x.c-.5)-Math.abs(y.c-.5)).slice(0,market==='h2h'?1:RULES.lineSpread).map(x=>x.line).sort((x,y)=>x-y);
    for(const side of ['Under','Over'])for(const line of near){       // away or under first
      const x=offerOf(list,side,line,market);if(!Object.keys(x.prices).length)continue;
      lines.push({...x,market:market==='h2h'?'Moneyline':market==='spreads'?'Spread':'Total',side,team:market==='totals'?null:side==='Over'?game.h:game.a,line:market==='h2h'?null:market==='spreads'?(side==='Over'?-line:line)||0:line});
    }
  }
  const players=[];
  for(const p of box.players)for(const [market,stat] of Object.entries(liveStats)){
    const k=normName(p.name)+'|'+stat, line=pre[k]?.line??null, list=groups.get(of(market,p.name))||[];
    if(line==null&&!list.length)continue;
    const going=projections[normName(p.name)+'|'+p.team]??null, usual=going?.minutes??null, mean=stat==='Pts+Reb+Ast'?going&&going.pts+going.reb+going.ast:going?.[statKey[stat]]??null, have=p.have[stat], ahead=p.team===game.h?lead:-lead, resting=idle.has(p.id)&&(usual??0)>=20;   // a bench player can sit this long on a normal night
    const heading=resting?null:liveProjection({pre:line??mean,have,minutes:p.min,usual,fouls:p.pf,lead:ahead,left:clock.left});
    const main={};
    for(const b of Object.keys(books)){const m=pregameLines(list.filter(o=>o.book===b))[k];if(m)main[books[b]]=m.line;}
    // Both sides of a line he has not passed yet, for his pregame line and for any line the books moved to.
    const both=l=>({line:l,over:offerOf(list,'Over',l,k),under:offerOf(list,'Under',l,k)});
    const open=line!=null&&line>have;
    const row={name:p.name,team:p.team,starter:p.starter,on:p.on,min:p.min,pf:p.pf,stat,have,pre:line,going:mean==null?null:+mean.toFixed(1),usual:usual==null?null:Math.round(usual),
      heading:heading?+heading.final.toFixed(1):null,...(resting?{idle:true}:{}),at:open?both(line):null,now:[...new Set(Object.values(main))].filter(l=>l!==line).map(both)}, target=targetOf(row,{lead,played:clock.played,left:clock.left});
    players.push(target?{...row,target}:row);
  }
  return {id:game.id,a:game.a,h:game.h,iso:game.iso,status:box.status,period:box.period,clock:box.clock,detail:box.detail,sa:box.sa,sh:box.sh,left:Math.round(clock.left),priced:mine.length>0,lines,players};
}

// Remembers when each player's minutes last moved. A bench player who has not come in yet is not idle; one who played and stopped is.
export function idlePlayers(seen,game,box,rules=RULES){
  const {played}=gameClock(box.period,box.clock), out=new Set();
  for(const p of box.players){
    const k=game+'|'+p.id, last=seen[k];
    if(!last||last.min!==p.min)seen[k]={min:p.min,played};
    else if(p.min>0&&played-last.played>=rules.idleSec)out.add(p.id);
  }
  return out;
}
export function projectionMap(state){
  const out={};
  for(const p of Object.values(state?.players||{})){const m=opportunityMeans(p);if(m)out[normName(p.name)+'|'+code(p.team)]={minutes:m.minutes,pts:m.pts,reb:m.reb,ast:m.ast,tpm:m.tpm};}
  return out;
}
const json=async(url,ms=12000)=>{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(new URL(url).host+' HTTP '+r.status);return r.json();};
const same=(a,b)=>code(a.a)===code(b.a)&&code(a.h)===code(b.h)&&Math.abs(Date.parse(a.iso)-Date.parse(b.iso))<3*36e5;

// Seconds between price reads. Fast while the day's requests cover this and what the alerts and deploys still need today.
export const pricesEvery=(usage,now,rules=RULES)=>usage&&usage.remaining<rules.reserve+needUntil(now,usage.reset,alertsPerHour)+rules.othersPerMin*Math.max(0,usage.reset-now)/6e4?rules.slowSec:rules.pricesSec;

// The gold cards' own test: the first time a player and stat qualifies in a game is logged at that price, and graded from the final box score.
export function logTargets(picks,games,now=Date.now()){
  const have=new Set(picks.map(p=>p.game+'|'+p.name+'|'+p.stat)), added=[];
  for(const g of games)for(const p of g.players)if(p.target&&!have.has(g.id+'|'+p.name+'|'+p.stat)){
    have.add(g.id+'|'+p.name+'|'+p.stat);
    added.push({game:g.id,day:dayET(Date.parse(g.iso)),a:g.a,h:g.h,name:p.name,team:p.team,stat:p.stat,...p.target,have:p.have,when:g.detail??('Q'+g.period+' '+g.clock),at:new Date(now).toISOString(),won:null});
  }
  return added;
}
// won: 1, 0, or null while it waits. A live bet stands even if the player never comes back. A game that cannot be read for two days is dropped as void.
export async function gradeTargets(picks,final,get=json,now=Date.now()){
  let changed=false;
  // The league corrects some stats after the final whistle, so each result is read once more, hours later.
  const again=picks.filter(p=>p.won!=null&&!p.checked&&now-Date.parse(p.at)>RULES.recheckHours*36e5);
  for(const id of new Set(again.map(p=>p.game))){
    const box=await get(`${ESPN}/${sportPath.nba}/summary?event=${id}`).then(boxOf).catch(()=>null);
    if(box?.status!=='FINAL'||!box.players.length)continue;
    for(const p of again.filter(p=>p.game===id)){
      const x=box.players.find(x=>x.name===p.name&&x.team===p.team);
      if(x){p.final=x.have[p.stat];p.won=Number((p.final>p.line)===(p.side==='Over'));if(p.final===p.line){p.won=null;p.void=true;}}
      p.checked=true;changed=true;
    }
  }
  for(const id of new Set(picks.filter(p=>p.won==null&&!p.void).map(p=>p.game))){
    const mine=picks.filter(p=>p.game===id&&p.won==null&&!p.void), first=Math.min(...mine.map(p=>Date.parse(p.at)));
    if(!final.has(id)&&now-first<4*36e5)continue;
    const box=await get(`${ESPN}/${sportPath.nba}/summary?event=${id}`).then(boxOf).catch(()=>null);
    if(box?.status!=='FINAL'||!box.players.length){if(now-first>48*36e5){for(const p of mine)p.void=true;changed=true;}continue;}
    for(const p of mine){
      const x=box.players.find(x=>x.name===p.name&&x.team===p.team);
      if(!x){p.void=true;changed=true;continue;}
      p.final=x.have[p.stat];p.won=Number((p.final>p.line)===(p.side==='Over'));if(p.final===p.line){p.won=null;p.void=true;}changed=true;
    }
  }
  return changed;
}

// The night's most points + rebounds + assists so far (King of the Court): live games and finished ones, the first twelve by where they are heading.
export function praRace({slate,boxes,games,projections,pre={},most=12}){
  const rows=[], stat='Pts+Reb+Ast';
  for(const g of slate){
    const box=boxes[g.id], done=g.status==='FINAL', shown=games.find(x=>x.id===g.id);
    if(!box||g.status==='FUT')continue;
    const clock=gameClock(shown?.period??g.period,shown?.clock??g.clock), lead=(shown?.sh??g.sh)-(shown?.sa??g.sa);
    for(const p of box.players){
      if(!(p.min>0))continue;
      const row=shown?.players.find(x=>x.name===p.name&&x.team===p.team&&x.stat===stat), own=projections?.[normName(p.name)+'|'+p.team], pra=p.have[stat];
      const heading=done?pra:row?row.heading:liveProjection({pre:pre[g.id]?.[normName(p.name)+'|'+stat]?.line??(own?own.pts+own.reb+own.ast:null),have:pra,minutes:p.min,usual:own?.minutes,fouls:p.pf,lead:p.team===g.h?lead:-lead,left:clock.left})?.final??null;
      rows.push({name:p.name,team:p.team,pra,heading:heading==null?null:+heading.toFixed(1),pts:p.have.Points,reb:p.have.Rebounds,ast:p.have.Assists,min:p.min,detail:done?'Final':shown?.detail??g.detail,...(done?{done}:{})});
    }
  }
  return {rows:rows.sort((a,b)=>(b.heading??b.pra)-(a.heading??a.pra)||b.pra-a.pra).slice(0,most),left:slate.filter(g=>g.status==='FUT').length};
}
// How old ESPN's newest plays are when we first see them, for the log. A game's first read only sets the starting point.
export function noteDelay(memory,id,summary,now=Date.now()){
  const seen=(memory.plays??={})[id], plays=summary?.plays||[];
  if(seen)for(const p of plays)if(!seen.has(p.id)){const age=(now-Date.parse(p.wallclock))/1000;if(age>=0&&age<180)(memory.delays??=[]).push(age);}
  memory.plays[id]=new Set(plays.map(p=>p.id));
}
export function delayNote(memory,most=60){
  const l=memory.delays??[];if(l.length<most)return '';
  l.sort((a,b)=>a-b);memory.delays=[];
  return ` · ESPN’s last ${l.length} plays: ${Math.round(l[l.length>>1])}s old when seen, ${Math.round(l[Math.floor(.9*l.length)])}s for the slowest tenth`;
}
// One pass. `memory` carries pregame lines and projections from pass to pass.
export async function pass({read,get=json,slips=null,memory,now=Date.now(),rules=RULES}){
  const days=[dayET(now-6*36e5),dayET(now)].filter((d,i,l)=>l.indexOf(d)===i);
  const slate=(await Promise.all(days.map(d=>get(`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`)))).flatMap(j=>{
    const raw=new Map((j.events||[]).map(e=>[e.id,e.status]));
    return scoreboard(j,'nba').map(g=>{const s=raw.get(g.id);return {...g,a:code(g.a),h:code(g.h),period:s?.period??null,clock:s?.displayClock??null,detail:s?.type?.shortDetail??null,off:s?.type?.state==='post'&&!s.type.completed};});
  }).filter(g=>!g.off);   // postponed or canceled
  const live=slate.filter(g=>g.status==='LIVE'), soon=slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)-now<rules.beforeMin*6e4&&now-Date.parse(g.iso)<90*6e4);
  const next=Math.min(...slate.filter(g=>g.status==='FUT'&&Date.parse(g.iso)>now).map(g=>Date.parse(g.iso)));
  const day=dayET(now-6*36e5);
  if(memory.targets&&await gradeTargets(memory.targets,new Set(slate.filter(g=>g.status==='FINAL').map(g=>g.id)),get,now).catch(()=>false))memory.targetsNew=true;
  const tested=()=>memory.targets?{targets:memory.targets.filter(p=>p.day===day),record:{...targetRecord(memory.targets),backed:targetRecord(backedPicks(memory.targets))}}:{};
  if(!live.length&&!soon.length)return {file:null,next,...tested()};
  memory.pre??={};memory.tried??={};memory.box??={};
  if(!Object.keys(memory.projections??{}).length)memory.projections=projectionMap(await get(site+'/data/models/nba-opportunity.json',30000).catch(()=>null));
  const problems=[];
  // Between two price reads the last answer is used again: every price keeps the time it was seen, and old ones drop out by themselves.
  // A slow provider does not hold up the scores: after three seconds the pass goes on with the prices it has, and the next one picks up the answer.
  if(!memory.reading&&(!memory.board||Math.abs(now-memory.board.at)>=pricesEvery(read.usage,now,rules)*1000-1500))memory.reading=(async()=>{
    try{
      memory.board={at:now,events:await readBoard(read,'nba',markets,bookmakers,undefined,true)};
      if(!(now-memory.slipsAt<rules.slipsSec*1000)){memory.slipsAt=now;slips?.('nba',memory.board.events,{markets});}   // keeps the bet slip links current during games
    }catch(e){memory.oddsError=e.message;}finally{memory.reading=null;}
  })();
  if(memory.reading)await (memory.board?Promise.race([memory.reading,wait(rules.patienceSec*1000)]):memory.reading);
  if(memory.oddsError){problems.push(memory.oddsError);memory.oddsError=null;}
  const events=memory.board?.events??[];
  const eventOf=new Map();
  for(const e of events){const g=gameOf('nba',e), m=g&&slate.find(x=>same(x,g));if(m)eventOf.set(m.id,{...g,live:e.live});}
  const before=propOffers('nba',events,now), offers=propOffers('nba',events,now,{lines:true,live:true}).filter(o=>now-Date.parse(o.checked)<rules.oldPriceMin*6e4);
  for(const g of slate){const e=eventOf.get(g.id);if(e&&!e.live){const lines=pregameLines(before.filter(o=>o.game.id===e.id));if(Object.keys(lines).length)memory.pre[g.id]=lines;}}
  const games=(await Promise.all(live.map(async g=>{
    const event=eventOf.get(g.id);
    if(!memory.pre[g.id]&&event&&(memory.tried[g.id]??0)<3){
      memory.tried[g.id]=(memory.tried[g.id]??0)+1;
      const close=await read(`sports/basketball_nba/events/${event.id}/odds/closing`,{markets:Object.keys(liveStats),bookmakers:'fanatics,draftkings'}).catch(()=>null), lines=closingLines(close);
      if(Object.keys(lines).length)memory.pre[g.id]=lines;
    }
    // No player stats this time: keep the last ones, with the score and clock from the scoreboard.
    const fresh=await get(`${ESPN}/${sportPath.nba}/summary?event=${g.id}`).then(j=>{noteDelay(memory,g.id,j);return boxOf(j);}).catch(()=>null), good=!!fresh?.players.length;
    if(good)memory.box[g.id]=fresh;else problems.push(g.a+' at '+g.h+' player stats');
    const last=memory.box[g.id]??{players:[]}, box=good&&fresh.period>0?fresh:{...last,status:'LIVE',period:g.period,clock:g.clock,detail:g.detail,sa:g.sa,sh:g.sh};
    const idle=idlePlayers(memory.minutes??={},g.id,box,rules);
    return liveGame({now,idle,held:memory.held??=new Map(),game:{...g,event:event?.id??null},box,offers,pre:memory.pre[g.id]||{},projections:memory.projections});
  })));
  // Finished games of the night: the final box score is read once.
  const tonight=slate.filter(g=>dayET(Date.parse(g.iso))===day), finals=memory.finals??={};
  await Promise.all(tonight.filter(g=>g.status==='FINAL'&&!finals[g.id]).map(async g=>{const b=await get(`${ESPN}/${sportPath.nba}/summary?event=${g.id}`).then(boxOf).catch(()=>null);if(b?.status==='FINAL'&&b.players.length)finals[g.id]=b;}));
  const race=praRace({slate:tonight,boxes:{...memory.box,...finals},games,projections:memory.projections,pre:memory.pre});
  const added=memory.targets?logTargets(memory.targets,games,now):[];
  if(added.length){memory.targets.push(...added);memory.targetsNew=true;}
  return {file:{updated:new Date().toISOString(),...tested(),race,games:games.sort((a,b)=>a.iso.localeCompare(b.iso)),soon:soon.map(g=>({a:g.a,h:g.h,iso:g.iso})),problems},next};
}

export async function watch({read,get=json,slips=null,put,load=async()=>null,targets=null,minutes=RULES.minutes,now=()=>Date.now(),sleep=wait,rules=RULES,log=console.log}){
  const end=now()+minutes*6e4, kept=await load().catch(()=>null), memory={pre:kept?.pre??{}};
  // Lines of games that ended days ago are not carried along.
  for(const k of Object.keys(memory.pre))if(!kept?.games?.some(g=>g.id===k)&&!(now()-Date.parse(kept?.updated)<4*36e5))delete memory.pre[k];
  let sent=kept?.games?.length||kept?.soon?.length?1:0;   // a file left by an earlier run is cleared too
  const saveTargets=()=>targets.save({since:TARGET.since,updated:new Date(now()).toISOString(),picks:memory.targets}).then(()=>{memory.targetsNew=false;},e=>log('::warning::The targets were not saved: '+e.message));
  while(now()<end){
    const started=now();
    try{
      // Without the saved targets nothing is logged, so a failed read never wipes the record.
      if(targets&&!memory.targets)memory.targets=await targets.load().then(x=>Array.isArray(x?.picks)?x.picks:null).catch(()=>null);
      const {file,next,...tested}=await pass({read,get,slips,memory,now:started,rules});
      if(file){
        await put({...file,pre:memory.pre});sent++;
        log(`${file.updated} · ${file.games.length} live games · ${file.games.reduce((n,g)=>n+g.players.length,0)} player lines · ${Math.round((now()-started)/1000)}s`+(file.problems.length?' · missing: '+file.problems.join('; '):'')+delayNote(memory));
      }else{
        // The last game just ended: say so once, so the page does not show old prices as live.
        if(sent)await put({updated:new Date(now()).toISOString(),games:[],soon:[],problems:[],...tested,pre:memory.pre});
        sent=0;
        if(!(next-now()<rules.startWithinMin*6e4)){if(targets&&memory.targetsNew)await saveTargets();log('No NBA game is on or about to start.');return;}
      }
    }catch(e){log('::warning::Live pass failed: '+e.message);}
    if(targets&&memory.targetsNew)await saveTargets();
    await sleep(Math.max(1000,started+rules.everySec*1000-now()));
  }
}

async function main(){
  const read=proplineReader(process.env.PROPLINE_API_KEY,{reserve:RULES.reserve}), once=process.argv.indexOf('--once');
  if(once>0){const {file,next}=await pass({read,memory:{}});if(file)await writeFile(process.argv[once+1],JSON.stringify(file));console.log(file?file.games.length+' live games written':'No live game. Next: '+new Date(next).toISOString());return;}
  const key=liveKey(process.env.CLOUDFLARE_API_TOKEN), url=process.env.LIVE_URL?.trim()||'https://live.goingplaybook.com/nba', targetsURL=new URL('/targets',url).href;
  if(!key){console.log('NBA Live is off: add the CLOUDFLARE_API_TOKEN repository secret. See docs/nba-live.md.');return;}
  const send=async(to,file)=>{
    const r=await fetch(to,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(file)});
    if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
  };
  await watch({read,slips:slipSender(),load:()=>json(url),put:file=>send(url,file),targets:{load:()=>json(targetsURL),save:x=>send(targetsURL,x)}});
  if(read.usage)console.log(`Odds provider: ${read.usage.used} of ${read.usage.limit} requests used today.`);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
