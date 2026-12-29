import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {combine,openPlays,newPlays,remember,logAlerts,messages,active,sender,tracker,watch,grade,matchup,record,samples,season,GRADES,RULES,checkEvery,sportSource,checksOf,said} from '../scripts/book-lag-alerts.mjs';
import {judged,mergeBets,mergeLog} from '../scripts/alert-record.mjs';
import {lookahead,checks,matchups,nflRow} from '../scripts/alert-checks.mjs';

const now=Date.parse('2026-12-23T22:00:00Z'), minute=60000;
const q=(o={})=>({status:'ok',player:'A Player',market:'Points',line:19.5,side:'Over',book:'Fanatics',american:105,fair:.56,gap:.045,tip:'2026-12-24T00:30:00Z',flags:[],...o});

test('a play passes the gates, is 2 to 10 points below Kalshi and tips in an hour or more',()=>{
  assert.equal(openPlays([q()],now).length,1);
  for(const bad of [{status:'dropped'},{gap:.015},{gap:.12},{tip:'2026-12-23T22:50:00Z'},{tip:null}])assert.equal(openPlays([q(bad)],now).length,0,JSON.stringify(bad));
  assert.deepEqual(openPlays([q({gap:.03}),q({gap:.06,player:'B'})],now).map(x=>x.gap),[.06,.03]);
  assert.equal(RULES.minLeadMin,60,'the lead time Book Lag was tested with');
});
test('one alert covers a player, stat and side for the game; other lines are listed under it and later ones stay quiet',()=>{
  const open=[q({gap:.06}),q({line:17.5,gap:.05,american:-140}),q({book:'DraftKings',gap:.03}),q({side:'Under',line:22.5,gap:.03}),q({player:'B',gap:.02})];
  const fresh=newPlays(open,{},now);
  assert.deepEqual(fresh.map(x=>[x.player,x.side,x.also.length,x.opposite]),[['A Player','Over',2,true],['A Player','Under',0,true],['B','Over',0,false]]);
  const [m]=messages(fresh);
  assert.match(m.text,/Also open: Over 17.5 Fanatics -140 \(5 extra wins per 100\), Over 19.5 DraftKings \+105 \(3 extra wins per 100\)/);
  assert.match(m.text,/other side of this prop also qualified/);
  const state=remember({},open,[fresh[0]],now);
  assert.deepEqual(newPlays(open,state,now+5*36e5).map(x=>x.player+x.side),['A PlayerUnder','BOver'],'a new line hours later is the same idea');
  assert.equal(newPlays([q({side:'Under'})],state,now)[0].opposite,true);
  assert.equal(newPlays([q({tip:'2026-12-26T00:30:00Z'})],state,now).length,1,'the next game is a new idea');
  assert.deepEqual(remember(state,[],[],now+6*864e5),{},'old plays are forgotten');
});
test('a longshot needs a 10% price, and a gap wider than Kalshi’s spread',()=>{
  assert.equal(openPlays([q({american:950,gap:.03})],now).length,0);
  assert.equal(openPlays([q({american:850,gap:.03})],now).length,1);
  assert.equal(openPlays([q({gap:.03,spread:.04})],now).length,0);
  assert.equal(openPlays([q({gap:.04,spread:.04})],now).length,1);
});
test('what an alert said is kept with it, with the last Kalshi chance before the game, and joins its result',()=>{
  const sent=newPlays([q({ageMin:2})],{},now), checks=new Map([[key,check()]]);
  let log=logAlerts([],sent,[q()],checks,now);
  assert.deepEqual([log[0].grade,log[0].matchupLean,log[0].season,log[0].gap,log[0].ageMin],['perfect','for','agrees',.045,2]);
  log=logAlerts(log,[],[q({fair:.58,status:'dropped'})],checks,now+36e5);
  assert.equal(log[0].last,.58);
  assert.equal(logAlerts(log,[],[q({fair:.9})],checks,Date.parse(q().tip)+minute)[0].last,.58,'nothing counts after the game starts');
  assert.equal(logAlerts(log,[],[],checks,now+11*864e5).length,0);
  const bet={ref:log[0].ref,created_at:'2026-12-23T22:00:01Z',price:105,status:'settled',result:'won',profit:1.05,legs:[{sport_key:'basketball_nba',selection:'A Player',market:'m',side:'Over',point:19.5}]};
  let rows=mergeLog(mergeBets([],[bet]),log);
  assert.equal(rows.length,1);assert.equal(rows[0].said.grade,'perfect');assert.equal(rows[0].result,'won');
  rows=mergeBets(rows,[bet]);assert.equal(rows[0].said.last,.58,'a later refresh keeps it');
  assert.deepEqual(judged(rows),{logged:1,gapSent:.045,gapLast:.065,withLast:1,grades:{perfect:{n:1,won:1,needed:.52}}});
  assert.equal(mergeLog([],log)[0].status,'untracked');
});
const key='nba|a player|Points|19.5|Over', check=(o={})=>({season:[20,30],recent:.7,recentN:10,opp:'BBB',position:'SG',rank:28,of:30,...o});
test('the message carries price, fair chance, gap, season data and a questionable tag',()=>{
  const [m]=messages([q({flags:['questionable']})],new Map([[key,check()]])), [field]=m.embeds[0].fields, card=field.name+' '+field.value+' '+m.embeds[0].footer.text;
  for(const text of [card,m.text])for(const part of [/Fanatics \+105/,/A Player Over 19.5 points/,/chance (is )?56\.0%/,/price needs 48\.8%/,/about \**5 extra wins per 100 bets/i,/GOOD MATCH/,/20 of 30 \(67%\), the price needs 49%/,/leans TOWARD the Over/,/questionable/i,/Check the line and price/])assert.match(text,part);
  assert.match(m.content,/GOOD MATCH · A Player Over 19.5 points · Fanatics \+105/,'the phone notification names the play');
});
test('the matchup leads the label: no good match without a matchup that leans the same way',()=>{
  const g=(o,play={})=>grade(q(play),check(o)), at={for:28,even:15,against:3}; // +105 needs 48.8%
  assert.deepEqual(Object.fromEntries(Object.entries(at).map(([way,rank])=>[way,[20,13,9].map(hits=>g({rank,season:[hits,30]}))])),
    {for:['perfect','good','mixed'],even:['mixed','mixed','conflict'],against:['mixed','conflict','conflict']});
  assert.equal(g({recent:.4}),'good');assert.equal(g({recent:null}),'good');assert.equal(g({},{flags:['questionable']}),'good');assert.equal(g({rank:null}),'mixed');
  assert.equal(g({rank:3},{side:'Under'}),'perfect','a stingy defense leans toward the Under');assert.equal(g({},{side:'Under'}),'mixed');
  assert.equal(grade(q()),'none');
});
test('the season record is judged against the price, not a flat hit rate',()=>{
  const says=(american,hits)=>record(q({american}),check({season:[hits,30]}));
  assert.equal(says(300,9),'agrees','a longshot that hits 30% beats a 25% price');assert.equal(says(300,6),'close');assert.equal(says(300,4),'disagrees');
  assert.equal(says(-300,18),'disagrees','a favorite that hits 60% falls short of a 75% price');assert.equal(says(-300,24),'agrees');
  assert.equal(season(q(),check()),'🟢 Season beats the price: hit in 20 of 30 (67%), the price needs 49%. Last 10: 70%');
});
test('every play says which way the matchup leans, before the season record',()=>{
  assert.equal(matchup(q(),check({rank:29})),'🟢 Matchup leans TOWARD the Over: BBB allows the 2nd most points to SG (of 30 teams)');
  assert.equal(matchup(q(),check({rank:1})),'🔴 Matchup leans AGAINST the Over: BBB allows the fewest points to SG (of 30 teams)');
  assert.match(matchup(q({side:'Under'}),check({rank:3})),/TOWARD the Under: BBB allows the 3rd fewest/);
  assert.match(matchup(q(),check({rank:15})),/Matchup is even/);assert.match(matchup(q()),/no rank/);
  const [m]=messages([q({player:'B'}),q({player:'C'}),q()],new Map([[key,check()],['nba|c|Points|19.5|Over',check({season:[9,30],rank:2})],['nba|b|Points',{opp:'DDD',rank:30,of:30}]]));
  assert.deepEqual(m.embeds[0].fields.map(f=>f.name.split(' · ')[0]),['⭐ PERFECT MATCH','⚠️ CONFLICT','❔ NO SEASON DATA']);
  assert.match(m.embeds[0].fields[2].value,/TOWARD the Over: DDD allows the most points/,'a new line still shows its matchup');
  for(const f of m.embeds[0].fields)assert.ok(f.value.indexOf('Matchup')<f.value.indexOf('Season'));
  assert.match(m.content,/3 new NBA plays: ⭐ 1 perfect match · ⚠️ 1 conflict · ❔ 1 no season data/);
  for(const m of samples(now))assert.deepEqual(m.embeds[0].fields.map(f=>f.name.split(' · ')[0]),Object.values(GRADES).map(g=>g.icon+' '+g.label));
});
test('season data covers both sports, only for today’s opponents',()=>{
  const row=(o={})=>({date:'2026-12-23',name:'A Player',stat:'Points',side:'Over',line:19.5,avg:22,opp:'BBB',capturedAt:'x',form:{season:{hits:20,n:30,rate:.667},last10:{n:10,rate:.7}},context:{position:'SG',posRank:{rank:28,total:30}},...o});
  assert.deepEqual(checks('nba',[row(),row({date:'2026-12-22',line:9.5})],'2026-12-23'),{'a player|Points|19.5|Over':check()});
  assert.deepEqual(matchups('nba',[row({form:{}}),row({date:'2026-12-22',name:'Old'})],'2026-12-23'),{'a player|Points':{opp:'BBB',position:'SG',rank:28,of:30}});
  const nfl=row({date:'2026-12-27',stat:'Receiving',form:{season:{hits:9,n:14,rate:.643},last8:{n:8,rate:.625}},context:{role:'WRs',defense:{rank:{rank:3,total:32},perGame:{rank:30,total:32}}}});
  assert.deepEqual(checks('nfl',[nfl,{...nfl,stat:'First TD'}],'2026-12-23'),{'a player|Receiving yards|19.5|Over':check({season:[9,14],recent:.625,recentN:8,position:'WRs',rank:30,of:32})});
});
test('each sport gets its own card, with its own color and icon',()=>{
  const plays=[q({sport:'NFL',player:'F'}),q({sport:'NBA',player:'B'}),q({sport:'NFL',player:'G'})], [nba,nfl]=messages(plays);
  assert.deepEqual([nba.plays.map(p=>p.player),nfl.plays.map(p=>p.player)],[['B'],['F','G']]);
  assert.match(nba.embeds[0].title,/🏀 NBA/);assert.match(nfl.embeds[0].title,/🏈 NFL/);
  assert.notEqual(nba.embeds[0].color,nfl.embeds[0].color);
});
test('a busy pass stays inside Discord’s card limits without losing a play',()=>{
  const plays=Array.from({length:23},(_,i)=>q({player:'Quite A Long Player Name '+i,matchup:'SF@KC'})), out=messages(plays);
  assert.deepEqual(out.flatMap(m=>m.plays),plays.map(p=>({...p,grade:'none'})));
  for(const m of out){assert.ok(m.content.length<=2000&&m.embeds[0].fields.length<=25&&JSON.stringify(m.embeds).length<6000);}
});
test('it checks around the clock: every minute by day, every two from 6 AM, every five overnight',()=>{
  const games=[{iso:'2026-12-24T00:30:00Z'}], at=(t,list=games)=>checkEvery(list,Date.parse(t));
  assert.equal(active(games,now),true);assert.equal(active(games,Date.parse('2026-12-23T08:00:00Z')),true);
  assert.equal(active(games,Date.parse('2026-12-23T23:45:00Z')),false,'less than an hour to the last tip');assert.equal(active([],now),false);
  assert.deepEqual(['2026-12-23T07:00:00Z','2026-12-23T11:00:00Z','2026-12-23T14:00:00Z','2026-12-23T22:00:00Z'].map(t=>at(t)),[5,2,1,1]);
  assert.equal(at('2026-12-24T02:30:00Z',[{iso:'2026-12-24T03:40:00Z'}]),1,'a late game tonight');assert.equal(at('2026-12-24T02:30:00Z',[{iso:'2026-12-25T00:30:00Z'}]),5,'only tomorrow is left');
});
test('overnight messages are silent, and a play that needs a second look gets it in a minute',async()=>{
  let t=Date.parse('2026-12-23T07:00:00Z');const sent=[],naps=[];
  await watch({source:{slate:async()=>[{iso:'2026-12-24T00:30:00Z'}],quotes:async()=>({quotes:[q({more:true,gap:.05})],unread:[]}),checks:()=>new Map()},send:async m=>{sent.push(m);return true;},load:async()=>({}),save:async()=>{},minutes:9,now:()=>t,sleep:async ms=>{naps.push(ms/minute);t+=ms;},log:()=>{}});
  assert.deepEqual([sent.length,sent[0].silent,naps],[1,true,[1,5,5]]);
  const posts=[], say=sender({DISCORD_WEBHOOK_URL:'https://x.test'},async(u,i)=>{posts.push(JSON.parse(i.body));return {ok:true};});await say({text:'a',silent:true});await say('b');assert.deepEqual(posts.map(p=>p.flags),[4096,undefined]);
});
test('a line on tomorrow’s game gets tomorrow’s opponent, not tonight’s',()=>{
  const rows=[{name:'A Player',team:'GS',opp:'BOS',stat:'Points',capturedAt:'2',context:{position:'SG',posRank:{rank:2,total:30}}},{name:'Someone',team:'BOS',opp:'MIA',stat:'Points',capturedAt:'1',context:{position:'SG',posRank:{rank:28,total:30}}}];
  const by=checksOf({day:'2026-12-23',nbaNext:lookahead(rows),nbaMatchups:{'a player|Points':{opp:'BOS',position:'SG',rank:2,of:30}},nbaSeason:{'a player|Points':Array.from({length:20},(_,i)=>i%4?25:10)}},'nba');
  const tonight=said(q({matchup:'GSW@BOS'}),by), next=said(q({matchup:'MIA@GSW',tip:'2026-12-25T00:30:00Z'}),by);
  assert.deepEqual([tonight.opp,tonight.rank,next.opp,next.rank,next.season],['BOS',2,'MIA',28,[15,20]]);
  assert.equal(said(q({player:'New Name',matchup:'MIA@GSW',tip:'2026-12-25T00:30:00Z'}),by),undefined);
});
test('no secret means no sender; a message cannot ping anyone; a rate limit is retried; a refusal is reported',async()=>{
  assert.equal(sender({}),null);
  const calls=[], post=async(url,init)=>{calls.push(init);return calls.length===1?new Response('',{status:429,headers:{'retry-after':'0.01'}}):new Response(null,{status:204});};
  assert.equal(await sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook'},post)('@everyone hi'),true);
  assert.equal(calls.length,2);
  assert.deepEqual(JSON.parse(calls[1].body).allowed_mentions,{parse:[]});
  assert.equal(await sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook'},async()=>new Response('',{status:404}))('x'),false);
});

async function run({quotes,unread=()=>[],sendOk=()=>true,minutes=20,track}){
  let t=now, saved={}, passes=0;const sent=[];
  await watch({source:{slate:async()=>[{iso:'2026-12-24T00:30:00Z'}],quotes:async()=>{const i=passes++;return {quotes:quotes(i),unread:unread(i)};},checks:()=>new Map()},
    send:async m=>{const ok=sendOk(sent.length);sent.push(m.text??m);return ok;},load:async()=>saved,save:async s=>{saved=s;},
    minutes,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{},track});
  return {sent,saved,passes};
}
test('the loop checks every minute and sends a new play once',async()=>{
  const r=await run({quotes:i=>i<3?[]:[q()]});
  assert.equal(r.passes,20);assert.equal(r.sent.length,1);assert.equal(Object.keys(r.saved).length,2);assert.equal(r.saved._log.length,1);
});
test('a message that was refused is tried again on the next pass',async()=>{
  const r=await run({quotes:()=>[q()],sendOk:i=>i>0});
  assert.equal(r.sent.length,2);
});
test('ten failed passes send one warning, and recovery sends one note',async()=>{
  const r=await run({quotes:i=>{if(i<12)throw new Error('down');return [];}});
  assert.equal(r.sent.length,2);assert.match(r.sent[0],/missing plays/);assert.match(r.sent[1],/working again/);
});
test('the workflow is read-only and the deploy does not send a second copy',async()=>{
  const read=f=>readFile(new URL('../.github/workflows/'+f,import.meta.url),'utf8').then(s=>s.replaceAll('\r\n','\n'));
  const [alerts,deploy]=await Promise.all([read('book-lag-alerts.yml'),read('deploy.yml')]);
  assert.match(alerts,/permissions:\n  contents: read\n\n/);
  assert.match(alerts,/cancel-in-progress: false/);
  assert.doesNotMatch(deploy,/notify-book-lag|scripts\/book-lag-alerts/);
});
test('an NFL play is sent once two checks in a row have seen it, an NBA play at once',async()=>{
  const nfl=q({sport:'NFL',player:'B'}), blink=await run({quotes:i=>i%2?[]:[nfl]});
  assert.equal(blink.sent.length,0);
  const held=await run({quotes:()=>[nfl],minutes:1.5}), first=await run({quotes:()=>[nfl],minutes:1});
  assert.deepEqual([first.sent.length,held.sent.length],[0,1]);
  assert.match(held.sent[0],/NFL Book Lag: 1 new play/);
});
test('"20+" and "Over 19.5" at one book are one play, at the better price',()=>{
  assert.deepEqual(openPlays([q({gap:.03}),q({gap:.05,american:110})],now).map(x=>x.american),[110]);
});
test('one sport failing does not hold back the other; both failing is a failed pass',async()=>{
  const games=[{iso:'2026-12-24T00:30:00Z'}], ok={sport:'nba',slate:async()=>games,quotes:async()=>({quotes:[q()],unread:[]}),checks:()=>new Map()};
  const down={sport:'nfl',slate:async()=>games,quotes:async()=>{throw new Error('down');},checks:()=>new Map()};
  const both=combine([ok,down]);await both.slate(now);
  const r=await both.quotes(games,now);
  assert.equal(r.quotes.length,1);assert.deepEqual(r.unread,['NFL: down']);
  const none=combine([down]);await none.slate(now);
  await assert.rejects(none.quotes(games,now),/NFL: down/);
});
test('only delivered alerts are tracked, one unit each, and a tracking failure never stops the loop',async()=>{
  const calls=[], play=q({sport:'NFL',source:{event:'12',market:'player_rush_yds'}});
  await tracker(async(path,_,body)=>{calls.push([path,body]);return {bets:[]};},{handle:''})([play,q({sport:'NBA'})]);
  assert.equal(calls.length,1);
  const [[path,[bet,...rest]]]=calls;
  assert.equal(path,'bets');assert.equal(rest.length,0);
  assert.match(bet.ref,/^going-[0-9a-f]{20}-[fdx][pgmcnt]?$/);
  assert.deepEqual({...bet,ref:0},{ref:0,stake:1,sport_key:'football_nfl',event_id:12,market:'player_rush_yds',selection:'A Player',side:'Over',point:19.5,price:105});
  await tracker(async()=>{throw new Error('down');},{handle:'',log:()=>{}})([play]);
  const tracked=[];await run({quotes:()=>[q()],sendOk:i=>i>0,track:async p=>{tracked.push(...p);}});
  assert.equal(tracked.length,1);
});
test('with one stat unreadable the other plays are still sent, then one warning names it',async()=>{
  const r=await run({quotes:()=>[q()],unread:()=>['Threes']});
  assert.equal(r.sent.length,2);assert.match(r.sent[0],/A Player/);assert.match(r.sent[1],/Threes/);
});

test('an alert that was refused, or left for the next pass, is still sent later',()=>{
  const plays=Array.from({length:12},(_,i)=>q({player:'P'+i})), first=newPlays(plays,{},now);
  assert.equal(first.length,10);
  assert.deepEqual(newPlays(plays,remember({},plays,first.slice(1),now),now+minute).map(p=>p.player),['P0','P10','P11']);
});
test('phone success cannot mask Discord rejection',async()=>{
  const send=sender({DISCORD_WEBHOOK_URL:'https://discord.test/hook',NTFY_TOPIC:'test'},async url=>new Response(null,{status:url.includes('discord.test')?403:204}));
  assert.equal(await send('test'),false);
});

test('a runner handoff preserves the warning and recovery state',async()=>{
  let saved={},t=now;const messages=[];
  for(const down of [true,true,false]){
    await watch({source:{slate:async()=>[{iso:'2026-12-24T00:30:00Z'}],quotes:async()=>{if(down)throw Error('down');return {quotes:[],unread:[]};},checks:()=>new Map()},
      send:async text=>{messages.push(text);return true;},load:async()=>saved,save:async s=>{saved=s;},minutes:12,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{}});
  }
  assert.equal(messages.length,2);
  assert.match(messages[1],/working again/);
});
test('a Discord that refuses every message counts as failing',async()=>{
  const r=await run({quotes:()=>[q()],sendOk:()=>false});
  assert.equal(r.saved._health.failures,20);assert.equal(r.saved._health.warned,false);assert.equal(r.saved._log,undefined);
});
test('an old Kalshi price is named in the alert and kept in the log',async()=>{
  const [m]=messages([q({fairAgeMin:7,ageMin:1})]);
  assert.match(m.text,/Kalshi price 7 min old/);assert.doesNotMatch(messages([q({fairAgeMin:1})])[0].text,/Kalshi price/);
  const r=await run({quotes:()=>[q({fairAgeMin:7})]});assert.equal(r.saved._log[0].fairAgeMin,7);
});
test('NFL yards alerts use what the defense allows per game, not its efficiency rank',()=>{
  const row=defense=>nflRow({stat:'Receiving',context:{role:'slot WRs',defense}}).context.posRank;
  assert.deepEqual(row({rank:{rank:25,total:32},perGame:{rank:4,total:32}}),{rank:4,total:32});
  assert.equal(row({rank:{rank:25,total:32}}),null);
  assert.deepEqual(nflRow({stat:'Receptions',context:{defense:{rank:{rank:9,total:32}}}}).context.posRank,{rank:9,total:32});
});

test('the NBA list holds today and tomorrow, one ESPN request a day, and no lines yet is not a failure at night',async()=>{
  const asked=[], night=Date.parse('2026-12-23T07:00:00Z'), event=(id,date)=>({id,date,status:{type:{state:'pre'}},competitions:[{competitors:[{homeAway:'away',team:{abbreviation:'NO'}},{homeAway:'home',team:{abbreviation:'TOR'}}]}]});
  const get=async u=>{asked.push(u);return u.includes('scoreboard')?{events:u.includes('20261223')?[event('1','2026-12-24T00:30Z')]:[event('2','2026-12-25T00:30Z')]}:u.includes('injuries')?{injuries:[]}:null;};
  const s=sportSource('nba',async()=>[],{get}), games=await s.slate(night);
  assert.deepEqual(games.map(g=>g.date),['2026-12-23','2026-12-24']);assert.deepEqual(asked.filter(u=>u.includes('scoreboard')).map(u=>u.split('dates=')[1]),['20261223','20261224']);
  assert.deepEqual(await s.quotes(games,night),{quotes:[],unread:[]});await assert.rejects(s.quotes(games,Date.parse('2026-12-23T20:00:00Z')),/matched none/);
});
