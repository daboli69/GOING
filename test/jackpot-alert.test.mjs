import test from 'node:test';
import assert from 'node:assert/strict';
import {entryMessage,jackpotSamples,isJackpotDay,jackpotWatcher,lateTip,strongTip,mergeSent,readBoard,readData,sampleEntry,strongEntry,strongSummary} from '../scripts/jackpot-alert.mjs';

const wed=Date.parse('2026-12-30T17:00:00Z'), tip='2026-12-31T00:00:00Z', teams=[['Boston Celtics','BOS','New York Knicks','NY'],['Miami Heat','MIA','Orlando Magic','ORL'],['Denver Nuggets','DEN','Utah Jazz','UTAH']];
const person=(id,name,team,minutes=33)=>[id,{name,team,group:'G',minutes,gamesThisSeason:20,lastGame:'2026-12-28',perMinute:{p2a:.3,p3a:.2,fta:.1,oreb:.02,dreb:.1,ast:.1},makes:{p2:.5,p3:.36,ft:.8},recent:[]}];
const files={'models/nba-opportunity':{params:{},players:Object.fromEntries(teams.map(([,a],i)=>person(String(i+1),'Player '+'ABC'[i],a)))},
  'models/nba-situations':{players:Object.fromEntries([1,2,3].map(i=>[i,[['2026-12-28',33,20,5,5,2,1,0]]]))},
  'nba-trends-games':teams.map(([,a,,h],i)=>['g'+i,2027,'2026-12-28',h,a,100,99]),'tracker/nba-stat-leans':{days:{}}};
const get=async url=>files[url.split('/data/')[1].replace('.json','')];
// Kalshi sits near 50% for each leg and Fanatics pays `price`.
const board=(price,now=wed)=>teams.map(([a,,h],i)=>{
  const at=new Date(now).toISOString(), row=(book,name,p)=>({name,description:'Player '+'ABC'[i],point:14.5,price:p,player_id:'p'+i,player_team:a,last_seen_at:at,...(book==='fanatics'?{book_outcome_id:'o'+i+name,book_market_id:'m'+i}:{})});
  const one=(book,over,under)=>({key:book,...(book==='fanatics'?{book_event_id:'e'+i}:{}),markets:[{key:'player_points',last_update:at,outcomes:[row(book,'Over',over),row(book,'Under',under)]}]});
  return {id:'e'+i,sport_key:'basketball_nba',away_team:a,home_team:h,commence_time:tip,bookmakers:[one('fanatics',price,-300),one('kalshi',-102,-102)]};
});
const matched=new Map(teams.map(([,a,,h],i)=>['e'+i,{id:'g'+i,a,h,iso:tip,status:'FUT'}])), slate=[...matched.values()];
const watcher=(extra={})=>{const out={sent:[],plans:[],saved:null,at:wed};out.check=jackpotWatcher({send:async m=>{(/Jackpot day/.test(m.content)?out.plans:out.sent).push(m);return true;},get,save:async s=>{out.saved=structuredClone(s);},now:()=>out.at,log:()=>{},...extra});return out;};

test('Jackpot alerts run on Wednesdays and Fridays, Eastern time',()=>{
  assert.equal(isJackpotDay(wed),true);
  assert.equal(isJackpotDay(Date.parse('2026-12-31T03:00:00Z')),true);   // still Wednesday night in New York
  assert.equal(isJackpotDay(Date.parse('2026-12-31T17:00:00Z')),false);
  assert.equal(isJackpotDay(Date.parse('2027-01-01T17:00:00Z')),true);
});
test('a slow Fanatics price makes a strong +2000 entry; a usual price does not',async()=>{
  const data=await readData(get), slow=readBoard(board(180),matched,data,{now:wed}).legs, usual=readBoard(board(105),matched,data,{now:wed}).legs;
  const t=strongEntry(slow);
  assert.equal(t.legs.length,3);assert.ok(t.decimal>=21);assert.ok(t.chance>=.055);assert.equal(t.who,'Regulars');
  assert.equal(strongEntry(usual),null);
  assert.equal(strongEntry(slow,['1']),null);
});
test('a hurt player is left out and a price must hold for two checks',async()=>{
  const data=await readData(get), hurt=readBoard(board(180),matched,data,{now:wed,injuries:{'Boston Celtics':[{name:'Player A',status:'Questionable'}]}}).legs;
  assert.equal(hurt.some(l=>l.player==='1'),false);
  const before=readBoard(board(150),matched,data,{now:wed}).seen, legs=readBoard(board(180),matched,data,{now:wed,before}).legs;
  assert.equal(legs.find(l=>l.side==='Over').price,150);
  assert.equal(readBoard(board(180),matched,data,{now:wed,before:new Map()}).legs.length,0);
});
test('an entry is sent once, on the second check, and never on other days',async()=>{
  const w=watcher();
  await w.check(board(180),matched,{},slate);assert.equal(w.sent.length,0);
  w.at+=60000;await w.check(board(180,w.at),matched,{},slate);assert.equal(w.sent.length,1);
  w.at+=60000;await w.check(board(180,w.at),matched,{},slate);assert.equal(w.sent.length,1);
  assert.equal(w.saved.sent.length,1);assert.equal(w.saved.used.length,3);assert.equal(w.saved.sent[0].legs[0].side,'Over');
  assert.match(w.sent[0].embeds[0].description,/When to bet: now[^]*Open this ticket at Fanatics/);
  assert.match(w.sent[0].embeds[0].fields[0].name,/🟢 \+EV · Player/);
  const later=watcher({load:async()=>w.saved});later.at=w.at+60000;
  await later.check(board(180,later.at),matched,{},slate);later.at+=60000;await later.check(board(180,later.at),matched,{},slate);
  assert.equal(later.sent.length,0);
  const off=watcher();off.at=Date.parse('2026-12-31T17:00:00Z');assert.equal(await off.check(board(180),matched,{},slate),null);
});
test('an entry that Discord did not take is tried again',async()=>{
  let n=0;const w=watcher({send:async m=>/BET NOW/.test(m.content)?++n>1:true});
  for(let i=0;i<3;i++){await w.check(board(180,w.at),matched,{},slate);w.at+=60000;}
  assert.equal(n,2);assert.equal(w.saved.sent.length,1);
});
test('the morning plan comes once, from 9 AM',async()=>{
  const w=watcher();w.at=Date.parse('2026-12-30T13:30:00Z');
  await w.check(board(105,w.at),matched,{},slate);assert.equal(w.plans.length,0);
  for(let i=0;i<3;i++){w.at+=31*60000;await w.check(board(105,w.at),matched,{},slate);}
  assert.equal(w.plans.length,1);assert.match(w.plans[0].text,/3 games tonight, the first at 7:00 PM ET/);
});
test('a slow price in the last hour still makes a BET NOW ticket, before the usual ones',async()=>{
  const w=watcher();w.at=Date.parse(tip)-70*60000;
  for(let i=0;i<4;i++){await w.check(board(180,w.at),matched,{},slate);w.at+=60000;}
  assert.equal(w.sent.length,1);assert.match(w.sent[0].content,/BET NOW/);assert.equal(w.saved.sent[0].kind,'strong');
});
// Prices good enough for +2000 but not for a BET NOW ticket: Kalshi says 36% each at +176.
const usualBoard=now=>{const b=board(176,now);for(const e of b)for(const o of e.bookmakers[1].markets[0].outcomes)o.price=o.name==='Over'?178:-182;return b;};
test('the usual tickets come about an hour before, one is held, and all come later if that hour was missed',async()=>{
  const w=watcher();w.at=Date.parse(tip)-70*60000;
  for(let i=0;i<4;i++){await w.check(usualBoard(w.at),matched,{},slate);w.at+=60000;}
  assert.equal(w.sent.length,2);assert.match(w.sent[0].text,/No BET NOW ticket came up today\. Here is one ticket[^]*One more is held for late injury news and comes about 6:25 PM ET/);
  assert.match(w.sent[1].content,/BET BEFORE 7:00 PM ET/);assert.equal(w.sent[1].silent,true);
  assert.equal(w.saved.sent[0].kind,'rest');assert.equal(w.saved.sent[0].who,'Regulars');assert.equal(strongSummary(w.saved.sent).sent,0);
  assert.ok(w.sent.every(m=>m.username==='Fanatics Jackpot'));
  const missed=watcher();missed.at=Date.parse(tip)-30*60000;
  for(let i=0;i<3;i++){await missed.check(usualBoard(missed.at),matched,{},slate);missed.at+=60000;}
  assert.equal(missed.sent.length,2);assert.match(missed.sent[0].text,/Here is the last ticket/);assert.match(missed.sent[1].text,/This one waited for late injury news/);assert.equal(missed.sent[1].silent,false);
});
test('the held ticket goes with the last tip that leaves five games',()=>{
  const at=s=>Date.parse('2027-01-01T'+s+':00Z'), clock=x=>new Date(x).toISOString().slice(11,16);
  assert.equal(clock(lateTip(['22:00','23:30','23:30','23:40','23:45','23:50'].map(at))),'23:30');
  assert.equal(clock(lateTip(['20:00','20:00','20:00'].map(at))),'20:00');
  assert.equal(clock(lateTip(['17:00','22:00','22:00','22:00','22:00','22:00'].map(at))),'17:00');
});
test('missing site data never stops the other alerts',async()=>{
  const w=watcher({get:async()=>{throw new Error('down');}});
  assert.equal(await w.check(board(180),matched,{},slate),null);
});
test('the sample says it is not a bet, and the record adds up',()=>{
  assert.match(entryMessage(sampleEntry(wed),1,{sample:true}).text,/^SAMPLE, not a bet/);
  const rows=mergeSent([{at:'1',date:'2026-12-30',won:true,goingChance:.06}],[{at:'1',date:'2026-12-30'},{at:'2',date:'2026-12-30',goingChance:.07}]);
  assert.deepEqual(strongSummary(rows),{sent:2,graded:1,won:1,expected:.06,since:'2026-12-30'});
});
test('every sample is marked, fits Discord and says when to bet',()=>{
  const list=jackpotSamples(wed);assert.equal(list.length,4);
  for(const m of list){assert.match(m.content,/SAMPLE/);assert.match(m.text,/^SAMPLE/);assert.ok(JSON.stringify(m.embeds).length<6000);assert.doesNotMatch(JSON.stringify(m),/undefined|NaN/);}
});

test('the Jackpot is given every game that has not started, until ten minutes before the last one',async()=>{
  const {combine,sportSource}=await import('../scripts/book-lag-alerts.mjs'), start=Date.parse(tip), seen=[];
  const event=([,a,,h],i)=>({id:'g'+i,date:tip,status:{type:{state:'pre',name:'STATUS_SCHEDULED'}},competitions:[{competitors:[{homeAway:'away',team:{abbreviation:a}},{homeAway:'home',team:{abbreviation:h}}]}]});
  const web=async u=>u.includes('scoreboard')?{events:u.includes('20261230')?teams.map(event):[]}:u.includes('injuries')?{injuries:[]}:null;
  const source=combine([sportSource('nba',async()=>board(150,start-35*60000),{get:web,jackpot:(e,games)=>seen.push(games.size)})]), at=async min=>{const now=start-min*60000, games=await source.slate(now);return source.open(games,now)?(await source.quotes(games,now),true):false;};
  assert.equal(await at(35),true);assert.deepEqual(seen,[3]);   // Book Lag itself stops at 60 minutes
  assert.equal(await at(9),false);
});

test('a failed refresh of GOING’s data keeps the last copy, and slow checks still count as two in a row',async()=>{
  let down=false;const w=watcher({get:async u=>{if(down)throw new Error('HTTP 503');return get(u);}}), step=async min=>{w.at=wed+min*60000;return w.check(board(190,w.at),matched,{},slate);};
  await step(0);down=true;await step(20);assert.equal(w.sent.length,0);
  await step(30);assert.equal(w.sent.length,1);
});

test('a strong ticket can come until the third-last start',()=>assert.equal(strongTip([5,1,4,2,3]),3));

test('a price far behind sends every ticket that is left, built around it, and no more after that',async()=>{
  const games=[...teams,['Chicago Bulls','CHI','Detroit Pistons','DET'],['Atlanta Hawks','ATL','Indiana Pacers','IND'],['Phoenix Suns','PHX','Houston Rockets','HOU'],['Toronto Raptors','TOR','Memphis Grizzlies','MEM'],['Milwaukee Bucks','MIL','Dallas Mavericks','DAL']];
  const own=games.flatMap(([,a],g)=>[0,1,2].map(j=>[String(g*3+j+1),'Player '+'ABCDEFGH'[g]+'abc'[j],a]));
  const big={'models/nba-opportunity':{params:{},players:Object.fromEntries(own.map(([id,n,a])=>person(id,n,a)))},'models/nba-situations':{players:Object.fromEntries(own.map(([id])=>[id,[['2026-12-28',33,20,5,5,2,1,0]]]))},
    'nba-trends-games':games.map(([,a,,h],i)=>['g'+i,2027,'2026-12-28',h,a,100,99]),'tracker/nba-stat-leans':{days:{}}};
  const events=now=>games.map(([a,,h],g)=>{const at=new Date(now).toISOString(), rows=(book,f)=>[0,1,2].flatMap(j=>['Over','Under'].map((name,s)=>({name,description:'Player '+'ABCDEFGH'[g]+'abc'[j],point:14.5,price:f(j)[s],player_id:'p'+g+j,player_team:a,last_seen_at:at,...(book==='fanatics'?{book_outcome_id:'o'+g+j+name,book_market_id:'m'+g+j}:{})})));
    const one=(book,f)=>({key:book,...(book==='fanatics'?{book_event_id:'e'+g}:{}),markets:[{key:'player_points',last_update:at,outcomes:rows(book,f)}]}), slow=j=>!g&&!j;
    return {id:'e'+g,sport_key:'basketball_nba',away_team:a,home_team:h,commence_time:tip,bookmakers:[one('fanatics',j=>slow(j)?[150,-200]:[-120,-110]),one('kalshi',j=>slow(j)?[-400,390]:[102,-106])]};});
  const list=new Map(games.map(([,a,,h],i)=>['e'+i,{id:'g'+i,a,h,iso:tip,status:'FUT'}]));
  const w=watcher({get:async url=>big[url.split('/data/')[1].replace('.json','')]}), step=async min=>{w.at=wed+min*60000;return w.check(events(w.at),list,{},[...list.values()]);};
  await step(0);assert.equal(w.sent.length,0,'a price must be there twice in a row');
  await step(1);assert.equal(w.sent.length,6);
  assert.match(w.sent[0].content,/BET NOW · Fanatics is far behind on Player Aa · 5 Jackpot tickets/);assert.match(w.sent[0].text,/needs only 40%/);
  assert.match(w.sent[1].content,/BET NOW · Ticket 1 of 5/);assert.match(w.sent[1].text,/built around Player Aa Over 14\.5 Points at \+150/);
  assert.deepEqual(w.saved.sent.map(s=>s.kind),Array(5).fill('together'));assert.ok(w.saved.sent.every(s=>s.decimal>=21-1e-6));
  await step(2);assert.equal(w.sent.length,6);
  assert.equal(strongSummary(w.saved.sent).sent,0,'these are not part of the strong ticket record');
});

test('last calls list the tickets to place, once before the first game and once before the later ones',async()=>{
  const start=Date.parse(tip), wide=[...slate,...[1,2,3,4,5].map(i=>({id:'z'+i,a:'X',h:'Y',iso:new Date(start+90*60000).toISOString(),status:'FUT'}))], usualAt=now=>board(150,now), w=watcher();
  for(const min of [70,69,68,40,31,30,29,28]){w.at=start-min*60000;await w.check(usualAt(w.at),matched,{},wide);}
  const calls=()=>w.sent.filter(m=>/LAST CALL/.test(m.content));
  assert.equal(calls().length,1);assert.match(calls()[0].content,/before 7:00 PM ET/);assert.equal(calls()[0].ping,true);
  const tickets=w.saved.sent.length;if(tickets)assert.equal(calls()[0].embeds[0].fields.length,tickets);else assert.match(calls()[0].text,/no ticket could be sent/);
  assert.match(calls()[0].text,/One more ticket comes about 7:55 PM ET/);
});
test('only messages that ask for it mention everyone, and never a silent one',async()=>{
  const {sender}=await import('../scripts/book-lag-alerts.mjs'), got=[], send=sender({DISCORD_WEBHOOK_URL:'https://discord.test/x'},async(u,o)=>{got.push(JSON.parse(o.body));return {ok:true};});
  await send({text:'a',ping:true});await send({text:'a',ping:true,silent:true});await send({text:'a'});
  assert.deepEqual(got.map(g=>[g.content,g.allowed_mentions.parse.length]),[['@everyone a',1],['a',0],['a',0]]);
});
