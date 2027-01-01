// Discord alerts for the Fanatics NBA Jackpot, on Wednesdays and Fridays. The Book Lag loop reads every price once a minute anyway and
// passes its answer on, so this costs no extra requests. It builds the likeliest +2000 entry the way the Jackpot page does and sends it
// marked BET NOW when a slow Fanatics price lifts its chance to 5.5% (a usual one is near 4.5%). A morning card gives the plan. The
// remaining tickets come about an hour before the first game, except one: it waits for late injury news, when slow prices are likeliest.
// Test: end of research/jackpot-v4/PREREG.md.
//   node scripts/jackpot-alert.mjs --record     copies the entries that were sent to the tracker and grades them (each deploy)
import {mkdir,readFile,readdir,rename,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {slipLink} from '../site/bet-links.mjs';
import {bookChance} from '../site/market-chance.mjs';
import {jackpotRules} from '../site/nba-jackpot-engine.mjs';
import {isStrong,planFor,readLegs} from '../site/nba-jackpot-picks.mjs';
import {planTogether} from '../site/nba-jackpot-set.mjs';
import {modeledLeg,sitChance,studIds,teamGameDates} from '../site/nba-jackpot-players.mjs';
import {teamSchedules} from '../site/nba-schedule-spots.mjs';
import {injuryLevels,normName} from '../site/quote-core.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {dayET,propOffers,teamOf} from './propline.mjs';
import {actuals,gradeSet,tracked} from './nba-jackpot-freeze.mjs';

export const jackpotDays=[3,5];   // Wednesday and Friday
const minute=60000, code=t=>teamCode('nba',t), site='https://goingplaybook.com';
const statName={player_points:'Points',player_rebounds:'Rebounds',player_assists:'Assists',player_threes:'Threes'};
export const isJackpotDay=now=>jackpotDays.includes(new Date(dayET(now)+'T12:00Z').getUTCDay());
// The held ticket goes with the last tip that still leaves five games to pick from, at most three hours after the first.
export const held=1;
// Nothing is sent closer to a start than this, in minutes. Prices two checks in a row may be up to `checkGap` apart: on a day short of
// requests the checks are spread out to ten minutes.
export const jackpotUntilMin=10, checkGap=12;
export const lateTip=tips=>{const t=[...tips].sort((a,b)=>a-b), most=t[0]+180*minute;return Math.max(...t.filter((x,i)=>!i||x<=most&&t.filter(y=>y>=x).length>=5));};
// A strong ticket needs three games, so it can come until the third-last start.
export const strongTip=tips=>[...tips].sort((a,b)=>b-a)[jackpotRules.minLegs-1]??Math.min(...tips);
const hourET=now=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(now)), overnight=now=>hourET(now)<6;
const dec=a=>a>0?1+a/100:1-100/a, signed=a=>a>0?'+'+a:String(a);

// GOING's own data for tonight: projections, who played when, the schedule and the prop leans.
export async function readData(get){
  const [opportunity,situations,games,leans]=await Promise.all(['models/nba-opportunity','models/nba-situations','nba-trends-games','tracker/nba-stat-leans'].map(f=>get(site+'/data/'+f+'.json',20000)));
  if(!opportunity?.players||!Array.isArray(games))throw new Error('projections or schedule are missing');
  const logs={}, ids=new Map();
  for(const [id,p] of Object.entries(opportunity.players)){
    logs[id]=(situations?.players?.[id]||[]).map(r=>[null,r[0],p.team]);
    ids.set(normName(p.name)+'|'+code(p.team),id);
  }
  // The box scores behind `logs` can run a day late, so rest comes from the schedule and "missed the last game" from the box scores alone.
  const played={...logs};for(const g of games)for(const t of [g[3],g[4]])(played['team:'+t]??=[]).push([null,g[2],t]);
  return {opportunity,leans,logs,ids,studs:studIds(opportunity),teamDates:teamGameDates(played),schedules:teamSchedules({},games)};
}
export const sampleEntry=now=>{
  const legs=[['Player One',23,'Points',-110,.57,34],['Player Two',6,'Rebounds',150,.45,31],['Player Three',3,'Threes',340,.25,29]].map(([name,milestone,stat,price,hit,minutes])=>({name:'SAMPLE '+name,team:'AAA',opp:'BBB',stat,side:'Over',line:milestone-.5,milestone,price,hit,minutes,sit:.02,tip:new Date(now+4*36e5).toISOString()}));
  return {legs,decimal:legs.reduce((a,l)=>a*dec(l.price),1),chance:legs.reduce((a,l)=>a*l.hit*(1-l.sit),1)};
};
// Every Fanatics leg up now, with the chance the Jackpot page gives it. `matched`: provider game -> GOING's game. `before`: the prices of the
// last check; the worse of the two is used, so a price must be there twice in a row to count.
export function readBoard(events,matched,data,{now=Date.now(),injuries,before=null}={}){
  const hurt=injuryLevels(injuries,name=>teamOf('nba',name)), outs=new Map(), date=dayET(now), legs=new Map(), kalshi=new Map(), draft=new Map(), seen=new Map();
  for(const [report,list] of Object.entries(injuries||{}))outs.set(code(teamOf('nba',report)??''),(list||[]).filter(p=>/\bout\b|doubtful|suspend/i.test(p.status??'')).map(p=>({name:p.name})));
  for(const o of propOffers('nba',events,now)){
    const game=matched.get(o.game.id), stat=statName[o.market];
    if(!game||!stat||o.line%1!==.5||dayET(Date.parse(game.iso))!==date)continue;
    const teams=(o.team?[o.team]:[o.game.a,o.game.h]).map(code), id=teams.map(t=>data.ids.get(normName(o.player)+'|'+t)).find(Boolean);
    if(!id)continue;
    const team=data.opportunity.players[id].team;
    const age=(now-Date.parse(o.checked))/minute, k=[id,stat,o.line,o.side].join('|');
    if(o.book==='kalshi'&&age<=10&&o.kind!=='milestone'){const key=[id,stat,o.line].join('|');(kalshi.get(key)??kalshi.set(key,{player:{id},quote:{provider:'Kalshi',market:stat,line:o.line}}).get(key)).quote[o.side.toLowerCase()]=o.american;}
    if(o.book==='draftkings'&&age<=10)draft.set(k,bookChance(o.american,'DraftKings'));
    if(o.book!=='fanatics'||age>5||hurt(o.player,[o.game.a,o.game.h]))continue;
    const old=legs.get(k);
    if(!old||dec(o.american)>dec(old.price))legs.set(k,{key:k,provider:'Fanatics',game:String(game.id),player:id,name:o.player,team,opp:code(team)===code(game.h)?game.a:game.h,home:code(team)===code(game.h)?team:game.h,stat,side:o.side,line:o.line,
      ...(o.kind==='milestone'?{milestone:o.line+.5}:{}),price:o.american,date,tip:game.iso,ids:o.ids??null});
  }
  const props=[];
  for(const [k,l] of legs){
    seen.set(k,l.price);
    const last=before?.get(k);
    if(before&&last==null)continue;
    const leg={...l,price:last!=null&&dec(last)<dec(l.price)?last:l.price}, modeled=modeledLeg({...leg,context:{absences:outs.get(code(l.team))||[]}},data.opportunity,{teamDates:data.teamDates,homeTeam:l.home,schedules:data.schedules});
    const b2b=modeled?.sched?.b2b===true, dk=draft.get(k);
    props.push({...leg,modeled,b2b,stud:data.studs.has(l.player),minutes:data.opportunity.players[l.player]?.minutes??null,sit:sitChance((Date.parse(l.tip)-now)/36e5,b2b),priceChance:dk??bookChance(leg.price,'Fanatics'),outside:dk!=null});
  }
  return {legs:readLegs(props,{rows:[...kalshi.values()],logs:data.logs,leans:data.leans,date}),seen};
}
// The likeliest entry right now, if it is a strong one. Players projected for 28+ minutes are tried first.
export function strongEntry(legs,used=[]){
  const by=new Map(legs.map(l=>[l.player,l.minutes])), minutes=id=>by.get(id);
  for(const who of ['Regulars','Everyone']){const [t]=planFor(who,legs,{minutes,entries:1,used});if(t&&isStrong(t))return {...t,who};}
  return null;
}

// The tickets sent earlier today count too. Their legs are read from what was sent.
export function togetherNow(legs,{used=[],sent=[]}={}){
  const by=new Map(legs.map(l=>[l.player,l.minutes])), minutes=id=>by.get(id), fixed=sent.map(s=>s.legs.map(l=>({...l,hit:l.goingChance,chance:l.goingChance,decimal:dec(l.price),sit:0})));
  for(const who of ['Regulars','Everyone']){const plan=planTogether(who,legs,{minutes,entries:jackpotRules.entries-sent.length,used,fixed});if(plan)return {...plan,who};}
  return null;
}

const pct=x=>(100*x).toFixed(1)+'%', whole=x=>Math.round(100*x)+'%';
const et=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
const need=l=>1/dec(l.price), what=l=>l.milestone!=null?`${l.milestone}+ ${l.stat}`:`${l.side} ${l.line} ${l.stat}`;
const page=site+'/up/fanatics-nba-jackpot.html';
// Its own sender name, icon and purple color, so a Jackpot message is never taken for a Book Lag one.
const card=(line,embed,text)=>({tag:'slot_machine',whole:true,username:'Fanatics Jackpot',content:'🎰 '+line,text,embeds:[{url:page,color:0x9b59ff,...embed}]});
// first: the first tip. With it, this is one of the usual tickets sent about an hour before; without it, a strong one to bet now.
export function entryMessage(t,n,{sample=false,first=null,late=false,behind=null}={}){
  const total='+'+Math.floor((t.decimal-1)*100), link=t.legs.every(l=>l.ids)?slipLink('f',t.legs.map(l=>l.ids)):null, strong=first==null;
  const title=`${sample?'SAMPLE, not a bet. ':''}Jackpot Ticket ${n} of ${jackpotRules.entries}: ${total}`, when=strong?'BET NOW':`BET BEFORE ${et(first)}`;
  const why=behind?`One of the tickets built around ${behind}. Fanatics’ price on it is far behind and can be gone in minutes.`:strong?'A slow Fanatics price makes this one likelier to win than usual, and it can be gone in minutes.':late?'This one waited for late injury news.':'The usual tickets are best bet about an hour before the first game, when more is known about who plays.';
  const rows=t.legs.map(l=>({bet:`${l.name} ${what(l)}`,price:signed(l.price),edge:l.hit-need(l),text:`GOING’s chance ${whole(l.hit)} · price needs ${whole(need(l))}`,more:[`${l.team} vs ${l.opp}`,et(l.tip),l.minutes&&`about ${Math.round(l.minutes)} minutes`,l.sit>=.05&&`${whole(l.sit)} chance he sits`].filter(Boolean).join(' · ')}));
  const chance=`${pct(t.chance)} to win, about 1 in ${Math.round(1/t.chance)}.${strong?' A usual ticket is about 4.5%.':''}`;
  const footer=`Bet $${jackpotRules.minStake} or more in cash, opt in, and place it only if the slip says +2000 or longer. A player who sits puts the ticket out of the Jackpot.`;
  return card(`${sample?'SAMPLE · ':''}${when} · Ticket ${n} of ${jackpotRules.entries} · ${total} · ${pct(t.chance)} to win`,
    {title:'🎰 '+title,description:`⏰ **When to bet: ${strong?'now':'before '+et(first)}.** ${why}\n**${chance}**${link?`\n🎟️ [Open this ticket at Fanatics](${link})`:''}`,
      fields:rows.map(r=>({name:`${r.edge>=.02?'🟢 +EV · ':r.edge>=0?'⚪ ':'🔸 '}${r.bet} · ${r.price}`.slice(0,256),value:`${r.text}\n${r.more}`})),footer:{text:footer}},
    `${title}\nWhen to bet: ${strong?'now':'before '+et(first)}. ${why}\n${chance}\n${rows.map(r=>`${r.bet} ${r.price}. ${r.text}. ${r.more}`).join('\n')}\n${footer}`);
}
// The leg Fanatics has badly wrong, as it reads in a message.
export const legText=l=>`${l.name} ${what(l)} at ${signed(l.price)}`;
// Sent above the tickets that are built around it.
export function togetherMessage(plan,sent){
  const {leg,on}=plan.behind[0], n=plan.tickets.length, also=plan.behind.slice(1,3).map(b=>legText(b.leg));
  const text=`Fanatics has ${legText(leg)}. GOING gives it ${whole(leg.hit)} and the price needs only ${whole(need(leg))}. It is on ${on} of the ${n===1?'1 ticket':n+' tickets'} below.${also.length?` Also far behind: ${also.join(' and ')}.`:''} Bet them now, in order. If the price is gone when you open a ticket, or the slip is under +2000, skip it and use the Jackpot page.\nWith these, the chance that at least one of your five wins is about ${whole(plan.chance)}. A usual night is about 20%. If ${leg.name} sits, every ticket with him is out.${sent?` You were already sent ${sent}.`:''}`;
  return card(`BET NOW · Fanatics is far behind on ${leg.name} · ${n} Jackpot ${n===1?'ticket':'tickets'}`,{title:'🎰 Bet All of These Now',description:text},text+' '+page);
}
// The morning plan, and the note above the tickets sent about an hour before the first game.
export function planMessage(games,first,{sample=false,late=first}={}){
  const text=`${sample?'SAMPLE. ':''}${games} games tonight, the first at ${et(first)}. You have ${jackpotRules.entries} tickets.\n1. If a slow Fanatics price makes a ticket unusually good, it comes here marked BET NOW. Many days have none. When a price is far behind, all the tickets you have left come at once, built around it.\n2. The rest come here about an hour before the first game. Hold them until then.\n3. One ticket waits for late injury news and comes about ${et(late-35*minute)}.\n4. A last call with every ticket and its link comes about half an hour before the first game${late!==first?', and again 20 minutes before the later games':''}.\nOn 23 past nights, taking the good moments early instead of betting all five at the end lifted the chance of at least one winner from about 20% to 23%.`;
  return card(`${sample?'SAMPLE · ':''}Fanatics Jackpot day · first game ${et(first)}`,{title:'🎰 Fanatics Jackpot Day: When to Bet',description:text},text+' '+page);
}
export function restMessage(sent,count,first,late=null){
  const text=`The first game is at ${et(first)}. ${sent?`${sent} BET NOW ${sent===1?'ticket was':'tickets were'} sent earlier.`:'No BET NOW ticket came up today.'} Here ${count===1?(late?'is one ticket':'is the last ticket'):`are ${late||!sent?'':'the other '}${count} tickets`}, only players projected for 28+ minutes.${late?` One more is held for late injury news and comes about ${et(late-35*minute)}.`:''}${sent?' If you skipped an earlier one, the Jackpot page can build you another.':''}`;
  return card(`Time to bet · ${count} Jackpot ${count===1?'ticket':'tickets'} before ${et(first)}`,{title:'🎰 Time to Bet the Rest',description:text},text+' '+page);
}

// The last call before a start. open: today's tickets whose games have not begun. GOING cannot see what was placed, so all of them are listed.
export function callMessage(open,start,{sample=false,late=null}={}){
  const n=open.length, title=(sample?'SAMPLE, not a bet. ':'')+(n?`Last Call: Place Your ${n===1?'Ticket':n+' Tickets'}`:'Last Call: No Ticket Was Sent'), by=et(start);
  const lead=n?`Your ${n===1?'ticket needs':n+' tickets need'} to be in before ${by}. Skip any you already placed.`:`Games start at ${by} and no ticket could be sent. Build yours on the Jackpot page now.`;
  const next=late?` One more ticket comes about ${et(late-35*minute)}.`:'', tail='Prices may have moved: place a ticket only if the slip says +2000 or longer. If it does not, the Jackpot page has a fresh one.';
  return {ping:true,...card(`${sample?'SAMPLE · ':''}LAST CALL · ${n?`place ${n===1?'your Jackpot ticket':`all ${n} Jackpot tickets`}`:'build your Jackpot tickets'} before ${by}`,
    {title:'⏰ '+title,description:lead+next+'\n'+tail,fields:open.map(t=>({name:`Ticket ${t.n} · ${t.total}`,value:`${t.legs.join('\n')}${t.link?`\n🎟️ [Open this ticket at Fanatics](${t.link})`:''}`.slice(0,1024)}))},
    `${title}. ${lead}${next} ${tail}\n${open.map(t=>`Ticket ${t.n} ${t.total}: ${t.legs.join(', ')}`).join('\n')}\n${page}`)};
}
const openTicket=(t,n)=>({n,total:'+'+Math.floor((t.decimal-1)*100),legs:t.legs.map(l=>`${l.name} ${what(l)}`),link:t.legs.every(l=>l.ids)?slipLink('f',t.legs.map(l=>l.ids)):null,tip:Math.min(...t.legs.map(l=>Date.parse(l.tip)))});

export const jackpotSamples=now=>{const t=sampleEntry(now), first=now+4*36e5;return [planMessage(9,first,{sample:true,late:first+90*minute}),entryMessage(t,1,{sample:true}),entryMessage({...t,chance:.044},2,{sample:true,first}),{...callMessage([openTicket(t,1),openTicket(t,2)],first,{sample:true,late:first+90*minute}),ping:false}];};
// Returns check(events, matched, injuries, slate) for the alert loop. A failure is logged and never stops the other alerts.
export function jackpotWatcher({send,get,load=async()=>null,save=async()=>{},now=()=>Date.now(),log=console.log}){
  let data=null,dataAt=0,before=null,beforeAt=0,state=null,busy=false;
  return async(events,matched,injuries,slate)=>{
    const at=now();
    if(busy||!isJackpotDay(at))return null;
    busy=true;
    try{
      const day=dayET(at);
      state??=await load()??{};
      if(state.day!==day)state={day,used:[],planned:false,reminded:false,sent:(state.sent??[]).filter(s=>at-Date.parse(s.at)<14*864e5)};
      if(!data||at-dataAt>15*minute)try{data=await readData(get);dataAt=at;}catch(e){
        // The last copy is good for the rest of the day. Without any there is nothing to build from.
        if(!data||dayET(dataAt)!==day)throw e;
        log('::warning::Jackpot alerts keep GOING’s data from '+et(dataAt)+': '+e.message);
      }
      const mine=state.sent.filter(s=>s.date===day), {legs,seen}=readBoard(events,matched,data,{now:at,injuries,before:before&&at-beforeAt<checkGap*minute?before:null}), again=!!before&&at-beforeAt<checkGap*minute;
      before=seen;beforeAt=at;
      const tips=slate.filter(g=>dayET(Date.parse(g.iso))===day).map(g=>Date.parse(g.iso)), first=Math.min(...tips), left=first-at, late=lateTip(tips), lateLeft=late-at,
        last=left<=75*minute&&left>=20*minute, end=lateLeft<=35*minute&&lateLeft>=jackpotUntilMin*minute;
      if(!state.planned&&!overnight(at)&&hourET(at)>=9&&left>2*60*minute&&tips.length>=jackpotRules.minLegs&&await send(planMessage(tips.length,first,{late}))){state.planned=true;await save(state);}
      const deliver=async(t,n,options)=>{
        if(!await send({...entryMessage(t,n,options),silent:overnight(at)||options?.first!=null&&!options.late,ping:!!options?.late||options?.first==null&&!options?.behind})){log(`::warning::Jackpot ticket ${n} was not delivered`);return false;}
        log(`Jackpot ticket ${n} sent: ${options?.behind?'built around a slow price':options?.first!=null?'bet before':'bet now'}, ${pct(t.chance)}`);
        state.used.push(...t.legs.map(l=>l.player));
        state.sent.push({date:day,at:new Date(at+n).toISOString(),kind:options?.behind?'together':options?.first!=null?'rest':'strong',who:t.who??'Regulars',decimal:+t.decimal.toFixed(3),bookChance:+t.plain.toFixed(4),goingChance:+t.chance.toFixed(4),
          legs:t.legs.map(l=>({game:l.game,player:l.player,name:l.name,team:l.team,opp:l.opp,stat:l.stat,side:l.side,line:l.line,price:l.price,bookChance:+l.plain.toFixed(4),goingChance:+l.hit.toFixed(4)}))});
        (state.open??=[]).push(openTicket(t,n));await save(state);return true;
      };
      const canBet=again&&strongTip(tips)-at>=jackpotUntilMin*minute&&mine.length<jackpotRules.entries;
      // A price that is far behind: all the tickets that are left at once, built around it. Regulars first, like the other tickets.
      const together=canBet?togetherNow(legs,{used:state.used,sent:mine}):null;
      if(together&&await send({...togetherMessage(together,mine.length),silent:overnight(at),ping:true})){
        const behind=legText(together.behind[0].leg);
        for(const [i,x] of together.tickets.entries())if(!await deliver({...x,who:together.who},mine.length+i+1,{behind}))break;
        return together.tickets[0];
      }
      const t=canBet?strongEntry(legs,state.used):null;
      if(t)await deliver(t,mine.length+1);
      // About an hour before the first game: the tickets that are left but one, built like the page's Regulars view. The last comes half an hour
      // before the later games, or all of them if none could be sent earlier. One that did not arrive is tried again.
      const count=(end?jackpotRules.entries:jackpotRules.entries-held)-mine.length;
      if(!t&&again&&(last||end)&&count>0){
        const by=new Map(legs.map(l=>[l.player,l.minutes])), open=end?legs.filter(l=>Date.parse(l.tip)>=late):legs, before=end?late:first;
        const rest=planFor('Regulars',open,{minutes:id=>by.get(id),entries:count,used:state.used});
        if(rest.length&&!state.reminded&&await send({...restMessage(mine.length,rest.length,before,end?null:late),ping:!end})){state.reminded=true;await save(state);}
        if(state.reminded)for(const [i,x] of rest.entries())if(!await deliver(x,mine.length+i+1,{first:before,late:end}))break;
      }
      // Last calls: half an hour before the first game for the tickets sent so far, and 20 minutes before the later games for the one held.
      const call=async(name,start,more)=>{
        const open=(state.open??[]).filter(x=>x.tip>at&&(name!=='late'||late===first||x.tip>=late));
        if(!state.called?.[name]&&(open.length||mine.length<jackpotRules.entries)&&await send(callMessage(open,start,{late:more}))){(state.called??={})[name]=true;await save(state);}
      };
      if(late!==first&&left<=30*minute&&left>=jackpotUntilMin*minute)await call('first',first,state.sent.filter(s=>s.date===day).length<jackpotRules.entries?late:null);
      if(lateLeft<=20*minute&&lateLeft>=jackpotUntilMin*minute)await call('late',late,null);
      const [best]=planFor('Everyone',legs,{minutes:()=>null,entries:1,used:state.used});
      if(Math.floor(at/minute)%10===0||t)log(`Jackpot: ${legs.length} legs, best entry ${best?pct(best.chance):'none'}${t?', sent':''}`);
      return t;
    }catch(e){log('::warning::Jackpot alerts: '+e.message);return null;}
    finally{busy=false;}
  };
}
export const jackpotFile='.alerts/jackpot.json';
export const fileState=(file=jackpotFile)=>({load:()=>readFile(file,'utf8').then(JSON.parse).catch(()=>null),
  save:async s=>{await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(s));await rename(file+'.tmp',file);}});

// The record of the entries that were sent.
export function mergeSent(rows,sent){const by=new Map(rows.map(r=>[r.at,r]));for(const s of sent||[])if(!by.has(s.at))by.set(s.at,s);return [...by.values()].sort((a,b)=>a.at.localeCompare(b.at));}
export function strongSummary(all){const rows=all.filter(r=>!['rest','together'].includes(r.kind)), done=rows.filter(r=>r.won!=null);return {sent:rows.length,graded:done.length,won:done.filter(r=>r.won).length,expected:+done.reduce((s,r)=>s+r.goingChance,0).toFixed(2),since:rows[0]?.date??null};}
async function record(){
  const tracker=join(process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url)),'tracker'), file=join(tracker,'jackpot-strong.json'), read=p=>readFile(p,'utf8').then(JSON.parse).catch(()=>null);
  const rows=mergeSent((await read(file))?.rows??[],(await read(jackpotFile))?.sent), names=await readdir(tracker).catch(()=>[]);
  for(const date of new Set(rows.filter(r=>r.won==null).map(r=>r.date))){
    const legs=(await Promise.all(names.filter(n=>n.startsWith('parlay-legs-'+date)).map(n=>read(join(tracker,n))))).flat().filter(Boolean);
    if(!legs.length)continue;
    const known=tracked(legs), numbers=actuals(legs);
    for(const r of rows)if(r.date===date&&r.won==null)r.won=gradeSet({entries:[r]},known,numbers).entries[0].won;
  }
  const out={updated:new Date().toISOString(),...strongSummary(rows),rows};
  await writeFile(file+'.tmp',JSON.stringify(out));await rename(file+'.tmp',file);
  console.log('Strong Jackpot entries:',JSON.stringify(strongSummary(rows)));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url&&process.argv.includes('--record'))await record();
