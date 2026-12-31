import test from 'node:test';
import assert from 'node:assert/strict';
import {TARGET,backedPicks,chanceToPass,isBacked,quarterOf,edge,gameClock,kalshiChance,liveProjection,targetOf,targetRecord} from '../site/nba-live-core.mjs';
import {delayNote,noteDelay,praRace,boxOf,closingLines,gradeTargets,idlePlayers,logTargets,pricesEvery,liveGame,pass,RULES,watch} from '../scripts/nba-live.mjs';
import {liveKey} from '../scripts/live-key.mjs';
import {handle} from '../workers/live-prices/index.mjs';
import {slot,bestGap,betterPrices,followed,standing,loadNbaLive,nbaLivePage,playerRows} from '../site/nba-live-page.mjs';
import {espnReader,freshen,gameOf as openGame,gamePanel,lately} from '../site/nba-live-game.mjs';
import {current as S} from '../site/ui.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' is not '+b);
test('game clock: played and left, overtime included',()=>{
  assert.deepEqual(gameClock(2,'0:00'),{played:1440,left:1440});assert.deepEqual(gameClock(3,'6:00'),{played:1800,left:1080});
  near(gameClock(4,'32.1').left,32.1);assert.deepEqual(gameClock(5,'5:00'),{played:2880,left:300});
});
test('the projection matches the replayed rule',()=>{
  // 15 points in 30 minutes; has 6 in 16 at halftime: share 16/30.
  const w=.3*16/30, rate=(1-w)*.5+w*6/16;
  near(liveProjection({pre:15,have:6,minutes:16,usual:30,left:1440}).final,6+rate*15);
  near(liveProjection({pre:15,have:6,minutes:16,usual:30,left:1440,lead:-20,fouls:4}).final,6+rate*15*.8*.85);
  assert.equal(liveProjection({pre:null,have:6,minutes:16,usual:30,left:1440}),null);
});
test('Kalshi’s chance needs two close prices',()=>{near(kalshiChance(100,-104),(.5+1-104/204)/2);assert.equal(kalshiChance(-150,-150),null);assert.equal(kalshiChance(100,null),null);near(edge(.6,100),.1);assert.equal(edge(null,100),null);});

const now=Date.parse('2026-12-29T02:05:00Z'), iso='2026-12-29T00:30:00Z', at='2026-12-29T02:04:40Z';
const o=(name,price,point,description='A Player',x={})=>({name,price,point:point??null,description,last_seen_at:at,player_id:description?'p':null,...x});
const market=(key,outcomes,x={})=>({key,description:'',last_update:at,line_type:'main',outcomes,...x});
const event=(live,books)=>({id:'9',live,home_team:'Toronto Raptors',away_team:'New Orleans Pelicans',commence_time:iso,bookmakers:books});
const liveEvent=event(true,[
  {key:'fanatics',markets:[market('player_points',[o('15+ Points',150)],{line_type:'milestone'}),market('player_points',[o('Over',-110,12.5),o('Under',-120,12.5)]),
    market('spreads',[o('Toronto Raptors',100,-4.5,''),o('New Orleans Pelicans',-130,4.5,'')]),market('h2h',[o('Toronto Raptors',-200,null,''),o('New Orleans Pelicans',170,null,'')],{suspended_at:at})]},
  {key:'kalshi',markets:[market('player_points',[o('Over',113,14.5),o('Under',-117,14.5)]),market('spreads',[o('Toronto Raptors',-120,-4.5,''),o('New Orleans Pelicans',117,4.5,'')])]}]);
const board=(state,extra={})=>({events:[{id:'e1',date:iso,status:{type:{state,completed:state==='post'}},competitions:[{competitors:[{homeAway:'away',team:{abbreviation:'NO'},score:'50'},{homeAway:'home',team:{abbreviation:'TOR'},score:'55'}]}],...extra}]});
const summary={header:{competitions:[{status:{type:{state:'in',shortDetail:'Halftime'},period:2,displayClock:'0:00'},competitors:[{homeAway:'away',score:'50'},{homeAway:'home',score:'55'}]}]},
  boxscore:{players:[{team:{abbreviation:'TOR'},statistics:[{keys:['minutes','points','threePointFieldGoalsMade-threePointFieldGoalsAttempted','rebounds','assists','fouls'],athletes:[{active:true,starter:true,athlete:{id:'1',displayName:'A Player'},stats:['16','6','1-4','3','2','2']}]}]}]}};
const projections={players:{1:{name:'A Player',team:'TOR',minutes:32,perMinute:{p2a:.3,p3a:.1,fta:.1,oreb:.02,dreb:.1,ast:.1},makes:{p2:.5,p3:.35,ft:.8}}}};
const getter=(state='in')=>async url=>url.includes('scoreboard')?board(state):url.includes('summary')?summary:projections;
const closing={bookmakers:[{key:'fanatics',markets:[{key:'player_points',line_type:'main',period:null,outcomes:[{name:'Over',description:'A Player',point:14.5,price:-110},{name:'Under',description:'A Player',point:14.5,price:-110}]}]}]};
const reader=async path=>path.includes('closing')?closing:[liveEvent];

test('one pass: box score, pregame line, live prices and Kalshi side by side',async()=>{
  const {file}=await pass({read:reader,get:getter(),memory:{},now}), [g]=file.games, p=g.players.find(x=>x.stat==='Points');
  assert.deepEqual([g.a,g.h,g.sa,g.sh,g.left],['NO','TOR',50,55,1440]);
  assert.deepEqual([p.have,p.pre,p.min,p.pf,p.usual],[6,14.5,16,2,32]);assert.equal(p.at.over.prices.Fanatics,150);near(p.at.over.chance,+kalshiChance(113,-117).toFixed(3));near(p.at.under.chance,1-p.at.over.chance);assert.equal(p.at.over.age,20);assert.deepEqual(p.at.over.apart,[]);
  assert.deepEqual(p.now.map(x=>[x.line,x.over.prices.Fanatics,x.under.prices.Fanatics]),[[12.5,-110,-120]]);
  assert.deepEqual(g.lines.map(l=>[l.market,l.team,l.line,l.prices.Fanatics]),[['Spread','NO',4.5,-130],['Spread','TOR',-4.5,100]],'the locked moneyline is left out');
  assert.ok(g.lines[1].chance>.5&&g.lines[1].chance<.56);assert.deepEqual(file.problems,[]);
});
test('a pregame board is remembered, so the closing prices are not asked for',async()=>{
  const memory={}, early=Date.parse(iso)-5*60000, seen=new Date(early-20000).toISOString();
  const pre=JSON.parse(JSON.stringify(event(false,[{key:'fanatics',markets:[market('player_points',[o('Over',-110,14.5),o('Under',-110,14.5)])]}])).replaceAll(at,seen));
  assert.deepEqual((await pass({read:async()=>[pre],get:getter('pre'),memory,now:early})).file.games,[]);assert.deepEqual(memory.pre.e1,{'a player|Points':{line:14.5,book:'Fanatics'}});
  let asked=0;await pass({read:async p=>{if(p.includes('closing'))asked++;return [liveEvent];},get:getter(),memory,now});assert.equal(asked,0);
});
test('a price nobody has confirmed for three minutes is left out',async()=>{
  const {file}=await pass({read:reader,get:getter(),memory:{},now:now+4*60000});assert.deepEqual(file.games[0].lines,[]);assert.equal(file.games[0].players[0].have,6);
});
test('the odds provider failing still sends scores, and says what is missing',async()=>{
  const {file}=await pass({read:async()=>{throw new Error('down');},get:getter(),memory:{pre:{e1:{'a player|Points':{line:14.5}}}},now});
  assert.equal(file.games[0].players[0].have,6);assert.deepEqual(file.games[0].players[0].at.over.prices,{});assert.deepEqual(file.problems,['down']);
});
const bare={game:{id:'e1',event:'9',a:'NO',h:'TOR',iso},box:{status:'LIVE',period:3,clock:'6:00',sa:50,sh:55,players:[]},pre:{},projections:{},now};
const offer=(book,market,player,side,line,american,checked=at,kind='over_under')=>({game:{id:'9'},book,market,player,side,line,american,checked,kind});
test('without Kalshi the lines nearest even at the book are shown, the same for both sides, and the newest price wins',()=>{
  const total=(l,over,under)=>[offer('draftkings','totals','Total','Over',l,over),offer('draftkings','totals','Total','Under',l,under)];
  const g=liveGame({...bare,offers:[...total(208.5,-475,340),...total(209.5,-450,320),...total(221.5,-120,-105),...total(222.5,-112,-112),...total(223.5,-105,-120),offer('draftkings','totals','Total','Over',222.5,150,new Date(now-150000).toISOString())]});
  assert.deepEqual(g.lines.map(l=>[l.side,l.line]),[['Under',221.5],['Under',222.5],['Under',223.5],['Over',221.5],['Over',222.5],['Over',223.5]]);
  assert.equal(g.lines[4].prices.DraftKings,-112);assert.equal(g.lines[4].chance,null);
});
test('two prices seen more than 90 seconds apart are not compared',()=>{
  const late=new Date(now-150000).toISOString(), k=['Over','Under'].map((s,i)=>offer('kalshi','totals','Total',s,222.5,[-104,100][i]));
  const early=new Date(now-60000).toISOString(), books=c=>[offer('fanatics','totals','Total','Over',222.5,140,late),offer('draftkings','totals','Total','Over',222.5,120,c)], held=new Map();
  const first=liveGame({...bare,held,offers:[...k.map(o=>({...o,checked:early})),...books(early)],now:now-20000}).lines.find(l=>l.side==='Over');
  assert.equal(first.held,undefined);assert.equal(bestGap(first),null,'a better price counts from its second check');
  const g=liveGame({...bare,held,offers:[...k,...books(at)]}), over=g.lines.find(l=>l.side==='Over');
  assert.deepEqual(over.apart,['Fanatics']);assert.equal(over.age,150);assert.equal(bestGap(over).book,'DraftKings');
});
test('a player who played and has not been back for ten game minutes is idle; one who never came in is not',()=>{
  const seen={}, box=(clock,min)=>({period:3,clock,players:[{id:'1',min},{id:'2',min:0}]});
  assert.equal(idlePlayers(seen,'g',box('12:00',16)).size,0);assert.equal(idlePlayers(seen,'g',box('3:00',16)).size,0);assert.deepEqual([...idlePlayers(seen,'g',box('1:00',16))],['1']);assert.equal(idlePlayers(seen,'g',box('0:30',17)).size,0);
});
test('no player stats: the score, clock and last stats stay up',async()=>{
  const memory={}, noBox=async u=>{if(u.includes('summary'))throw new Error('down');return u.includes('scoreboard')?board('in',{}):projections;};
  const withClock=async u=>{const j=await noBox(u);if(j.events)Object.assign(j.events[0].status,{period:3,displayClock:'6:00'});return j;};
  let {file}=await pass({read:reader,get:withClock,memory,now});assert.equal(file.games.length,1);assert.deepEqual([file.games[0].sh,file.games[0].left,file.games[0].players.length],[55,1080,0]);assert.match(file.problems[0],/player stats/);
  await pass({read:reader,get:getter(),memory,now});({file}=await pass({read:reader,get:withClock,memory,now}));assert.equal(file.games[0].players[0].have,6);assert.equal(file.games[0].left,1080);
});
test('a postponed game is not starting soon, and a file left by an earlier run is cleared',async()=>{
  const off=async()=>{const b=board('post');b.events[0].status.type.completed=false;return b;};
  assert.equal((await pass({read:reader,get:off,memory:{},now:Date.parse(iso)+36e5})).file,null);
  const puts=[];await watch({read:reader,get:async()=>board('post'),put:async f=>puts.push(f),load:async()=>({updated:new Date(now-9e6).toISOString(),games:[{id:'e1'}],pre:{}}),minutes:5,now:()=>now,sleep:async()=>{},log:()=>{}});
  assert.deepEqual(puts.map(f=>f.games),[[]]);
});
test('the loop sends each pass, clears the page after the last game, then stops',async()=>{
  let t=now, n=0;const puts=[];
  await watch({read:reader,get:async u=>u.includes('scoreboard')?board(n<2?'in':'post'):getter()(u),put:async f=>{puts.push(f);n++;},minutes:60,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{}});
  assert.deepEqual(puts.map(f=>f.games.length),[1,1,0]);assert.ok(t-now<=4*RULES.everySec*1000);
});
test('closing prices and box score survive missing parts',()=>{assert.deepEqual(closingLines(null),{});assert.deepEqual(boxOf({}).players,[]);});

test('the Worker: anyone reads, only the key writes',async()=>{
  let kept=null;const env={WRITE_KEY:liveKey('token'),BOARD:{idFromName:x=>x,get:()=>({read:async()=>kept,write:async b=>{kept=b;}})}}, url='https://live.goingplaybook.com/nba';
  const put=(body,key)=>handle(new Request(url,{method:'PUT',body,headers:key?{authorization:'Bearer '+key}:{}}),env);
  assert.deepEqual((await (await handle(new Request(url),env)).json()).games,[]);
  assert.equal((await put('{"games":[]}')).status,401);assert.equal((await put('{"games":[]}','token')).status,401);assert.equal((await put('nope',liveKey('token'))).status,400);
  assert.equal((await put('{"games":[1]}',liveKey(' token\n'))).status,200);
  const r=await handle(new Request(url,{headers:{origin:'https://goingplaybook.com'}}),env);assert.equal(r.headers.get('access-control-allow-origin'),'https://goingplaybook.com');assert.deepEqual((await r.json()).games,[1]);
  assert.equal((await handle(new Request(url,{headers:{origin:'https://other.example'}}),env)).headers.get('access-control-allow-origin'),null);
  assert.equal((await handle(new Request(url+'x'),env)).status,404);assert.equal((await handle(new Request(url,{method:'DELETE'}),env)).status,405);
  assert.equal((await handle(new Request(url,{method:'PUT',body:'{"games":[]}',headers:{authorization:'Bearer '}}),{...env,WRITE_KEY:undefined})).status,401);assert.equal(liveKey(''),null);
});
test('the page: scores, players, filters, an old file, a failed feed and no game',async()=>{
  S.f={};S.route={sport:'nba',id:'nba-live'};const {file}=await pass({read:reader,get:getter(),memory:{},now}), over=file.games[0].players[0].at.over;assert.deepEqual(betterPrices(file),[]);over.held=['Fanatics'];const d={...file,updated:new Date(now-40000).toISOString()}, html=nbaLivePage(d,now);
  assert.match(html,/A Player/);assert.match(html,/\+150/);assert.match(html,/NO 50–55 TOR/);assert.match(html,/40 sec ago/);assert.doesNotMatch(html,/undefined|NaN|null/);assert.doesNotMatch(html,/numbers are old/);
  assert.match(nbaLivePage(d,now+4*60000),/numbers are old/);
  assert.equal(bestGap(d.games[0].players[0].at.over).book,'Fanatics');assert.match(betterPrices(d)[0].bet,/A Player Over 14.5 points/);
  assert.equal(playerRows(d,{liveStat:'Points',liveShow:'At half their line or less'}).length,1);assert.equal(playerRows(d,{liveStat:'Threes'}).length,0);
  S.f={liveGame:'LAL at BOS'};assert.match(nbaLivePage(d,now),/A Player/,'a filter on a finished game falls back to all games');S.f={};
  assert.match(nbaLivePage({games:[],soon:[],updated:null}),/No NBA game is being played/);
  S.nbaLive=null;const down=nbaLivePage(await loadNbaLive(async()=>{throw 0;}));assert.match(down,/can’t be loaded/);assert.doesNotMatch(down,/No NBA game/);
  assert.equal((await loadNbaLive(async()=>d,now+4*60000)).late,true);
});

test('prices are read every 20 seconds, and once a minute when the day’s requests would run short',async()=>{
  const usage=remaining=>({remaining,reset:now+10*36e5});
  assert.equal(pricesEvery(null,now),20);assert.equal(pricesEvery(usage(4000),now),20);assert.equal(pricesEvery(usage(1000),now),60);
  let asked=0;const memory={}, read=async p=>{if(p.includes('closing'))return closing;asked++;return [liveEvent];}, run=t=>pass({read,get:getter(),memory,now:t});
  await run(now);await run(now+10000);assert.equal(asked,1);const {file}=await run(now+20000);assert.equal(asked,2);assert.equal(file.games[0].players[0].at.over.prices.Fanatics,150);
});
test('the chance to pass a line comes from the projection',()=>{
  assert.equal(chanceToPass({add:5,have:16,line:15.5,stat:'Points'}),1);assert.equal(chanceToPass({add:0,have:3,line:15.5,stat:'Points'}),0);assert.equal(chanceToPass({add:5,have:3,line:5.5,stat:'Steals'}),null);
  // 1 or more of an average of 2 with spread 1.25: 1 - 1.25^(-8).
  near(chanceToPass({add:2,have:3,line:3.5,stat:'Assists'}),1-1.25**-8);
});
const row=(x={})=>({name:'A Player',team:'TOR',stat:'Points',have:10,heading:20,usual:32,pf:2,now:[],at:{line:15.5,over:{line:15.5,chance:.6,prices:{Fanatics:110,DraftKings:-105},held:['Fanatics','DraftKings']},under:{line:15.5,chance:.4,prices:{Fanatics:-140}}},...x}), clock={lead:5,played:1500,left:1300};
test('a target needs GOING, Kalshi and a confirmed price',()=>{
  const t=targetOf(row(),clock);assert.deepEqual([t.side,t.line,t.book,t.american],['Over',15.5,'Fanatics',110]);assert.ok(t.going-t.need>=TARGET.going);
  for(const x of [{heading:15},{pf:4},{usual:12},{idle:true},{stat:'Steals'}])assert.equal(targetOf(row(x),clock),null);
  for(const c of [{lead:-18},{left:300},{played:200}])assert.equal(targetOf(row(),{...clock,...c}),null);
  const no=row();no.at.over.held=undefined;assert.equal(targetOf(no,clock),null);const kalshi=row();kalshi.at.over.chance=.45;assert.equal(targetOf(kalshi,clock),null);
});
test('the mark for targets Kalshi strongly agrees with: Fanatics, 3 or more per 100, before the fourth quarter',()=>{
  const t={book:'Fanatics',need:.476,kalshi:.506};
  assert.equal(isBacked(t,3),true);assert.equal(isBacked(t,4),false);assert.equal(isBacked(t,null),false);assert.equal(isBacked(null,1),false);
  assert.equal(isBacked({...t,book:'DraftKings'},1),false);assert.equal(isBacked({...t,kalshi:.505},1),false);
  assert.deepEqual(['6:49 - 4th','43.5 - 2nd','End of 1st','Halftime','Q3 5:00','2:00 - OT','2:00 - 2OT','',null].map(quarterOf),[4,2,1,2,3,5,5,null,null]);
  const p={...t,when:'5:00 - 1st',day:'2026-12-31'};
  assert.equal(backedPicks([p,{...p,day:'2026-12-30'},{...p,when:'5:00 - 4th'}]).length,1);
});
test('each target is logged once, graded from the final box score, and never wiped by a failed read',async()=>{
  const g={id:'e1',a:'NO',h:'TOR',iso,detail:'Q3',players:[row({target:targetOf(row(),clock)})]}, picks=logTargets([],[g],now);
  assert.equal(picks.length,1);assert.equal(logTargets(picks,[g],now).length,0);
  const end=JSON.parse(JSON.stringify(summary));end.header.competitions[0].status.type={state:'post',completed:true};end.boxscore.players[0].statistics[0].athletes[0].stats[1]='16';
  assert.equal(await gradeTargets(picks,new Set(),async()=>end,now),false,'the game is still on');
  assert.equal(await gradeTargets(picks,new Set(['e1']),async()=>end,now),true);assert.deepEqual([picks[0].won,picks[0].final],[1,16]);
  const r=targetRecord(picks);assert.deepEqual([r.n,r.won,r.games,r.units],[1,1,1,1.1]);
  // A stat corrected after the final whistle: read once more, hours later, and only once.
  end.boxscore.players[0].statistics[0].athletes[0].stats[1]='3';assert.equal(await gradeTargets(picks,new Set(),async()=>end,now+36e5),false);
  assert.equal(await gradeTargets(picks,new Set(),async()=>end,now+9*36e5),true);assert.deepEqual([picks[0].won,picks[0].final,picks[0].checked],[0,3,true]);assert.equal(await gradeTargets(picks,new Set(),async()=>end,now+10*36e5),false);
  const saved=[];await watch({read:reader,get:async()=>board('post'),put:async()=>{},targets:{load:async()=>{throw new Error('down');},save:async x=>saved.push(x)},minutes:5,now:()=>now,sleep:async()=>{},log:()=>{}});assert.deepEqual(saved,[]);
});
test('Tonight’s picks: where each bet stands',()=>{
  const p=row(), d={updated:at,games:[{id:'e1',a:'NO',h:'TOR',players:[p]}]};
  const rows=followed([{name:'A. Player',stat:'Points',side:'Over',line:15.5},{name:'A Player',stat:'Points',side:'Under',line:9.5}],[{sport:'nba',date:'2026-12-28',title:'A Player · Points',market:'Points',side:'Over',line:'22.5',odds:'+200'}],d);
  assert.deepEqual(rows.map(x=>[x.side,x.line,standing(x,x.p)]),[['Over',22.5,'behind'],['Over',15.5,'ahead'],['Under',9.5,'lost']]);assert.equal(standing({side:'Over',line:15.5},p,true),'lost');
  S.f={};S.route={sport:'nba',id:'nba-live'};
  const html=nbaLivePage({...d,record:targetRecord([]),targets:[],games:[{...d.games[0],iso,status:'LIVE',sa:1,sh:2,lines:[],players:[{...p,min:20,target:targetOf(p,clock)}]}],picks:[{name:'A Player',stat:'Points',side:'Over',line:15.5,american:127}]},now);
  assert.match(html,/live-player gold/);assert.match(html,/★ Target/);assert.match(html,/Book Lag pick: Over 15\.5 at \+127/);assert.match(html,/Not proven/);assert.doesNotMatch(html,/undefined|NaN/);assert.doesNotMatch(html,/live-target strong/);
  const third=nbaLivePage({...d,record:{...targetRecord([]),backed:{...targetRecord([]),n:4,won:3,needed:2}},targets:[],games:[{...d.games[0],iso,status:'LIVE',period:3,sa:1,sh:2,lines:[],players:[{...p,min:20,target:targetOf(p,clock)}]}],picks:[]},now);
  assert.match(third,/live-target strong/);assert.match(third,/Since December 31: 3-1/);assert.doesNotMatch(third,/undefined|NaN/);
});
test('the live socket is for GOING’s own pages, and the targets have their own record',async()=>{
  const files={};const env={WRITE_KEY:'k',BOARD:{idFromName:x=>x,get:()=>({read:async(w='nba')=>files[w]??null,write:async(b,w='nba')=>{files[w]=b;},fetch:async()=>new Response('open')})}}, base='https://live.goingplaybook.com';
  const ask=(path,headers={},init={})=>handle(new Request(base+path,{headers,...init}),env);
  assert.equal((await ask('/nba/live')).status,426);assert.equal((await ask('/nba/live',{upgrade:'websocket',origin:'https://other.example'})).status,403);
  assert.equal(await (await ask('/nba/live',{upgrade:'websocket',origin:'https://goingplaybook.com'})).text(),'open');
  assert.deepEqual(await (await ask('/targets')).json(),{picks:[]});
  assert.equal((await ask('/targets',{},{method:'PUT',body:'{"picks":[]}'})).status,401);
  assert.equal((await ask('/targets',{},{method:'PUT',body:'{"games":[]}',headers:{authorization:'Bearer k'}})).status,400);
  assert.equal((await ask('/targets',{},{method:'PUT',body:'{"picks":[1]}',headers:{authorization:'Bearer k'}})).status,200);assert.deepEqual((await (await ask('/targets')).json()).picks,[1]);assert.equal(files.nba,undefined);
});

test('one game from ESPN: plays, quarters, the last minutes, and the newer of two answers wins',()=>{
  const j=JSON.parse(JSON.stringify(summary)), comp=j.header.competitions[0];
  comp.competitors.forEach((c,i)=>{c.team={id:String(i+1),abbreviation:i?'TOR':'NO'};c.linescores=[{displayValue:'25'},{displayValue:i?'30':'25'}];});
  j.plays=[['4:00',48,50,'2',2],['2:00',50,50,'1',2],['0:30',50,55,'2',3]].map(([clock,sa,sh,id,n],i)=>({id:String(i),period:{number:2},clock:{displayValue:clock},text:'Shot '+i,awayScore:sa,homeScore:sh,scoringPlay:true,scoreValue:n,team:{id}}));
  const g=openGame(j,'e1');assert.deepEqual([g.a,g.h,g.sa,g.sh,g.quarters[1][1]],['NO','TOR',50,55,'30']);assert.deepEqual(lately(g),{a:2,h:3});
  const html=gamePanel(g);assert.match(html,/A Player/);assert.match(html,/Shot 2/);assert.doesNotMatch(html,/undefined|NaN/);assert.match(gamePanel(null),/Loading/);
  const mine={id:'e1',a:'NO',h:'TOR',status:'LIVE',period:2,clock:'3:00',sa:48,sh:50,lines:[],players:[{name:'A Player',team:'TOR',stat:'Points',have:4,heading:5,at:{line:5.5},now:[{line:8.5}],target:{line:5.5}}]};
  const [now]=freshen([mine],{open:g});assert.deepEqual([now.sh,now.players[0].have,now.players[0].heading,now.players[0].at,now.players[0].now.length,now.players[0].target],[55,6,6,null,1,undefined]);
  assert.equal(freshen([{...mine,period:3,clock:'9:00',sh:60}],{open:g})[0].sh,60,'an older answer changes nothing');
  assert.equal(freshen([],{scores:[{id:'e2',a:'GSW',h:'PHX',status:'LIVE',period:1,clock:'9:00',sa:2,sh:4}]}).length,1,'a live game the file does not have yet');
});
test('King of the Court race: finished and live games together, by where they are heading',()=>{
  const p=(name,pra)=>({name,team:'TOR',min:20,pf:1,have:{Points:pra,Rebounds:0,Assists:0,'Pts+Reb+Ast':pra}});
  const slate=[{id:'1',a:'NO',h:'TOR',status:'FINAL'},{id:'2',a:'GSW',h:'TOR',status:'LIVE',period:3,clock:'12:00',sa:50,sh:50,detail:'Q3'},{id:'3',a:'A',h:'B',status:'FUT'}];
  const r=praRace({slate,boxes:{1:{players:[p('Done',40)]},2:{players:[p('On',25)]}},games:[],projections:{'on|TOR':{pts:40,reb:0,ast:0,minutes:36}}});
  assert.equal(r.left,1);assert.deepEqual(r.rows.map(x=>[x.name,x.pra]),[['On',25],['Done',40]]);assert.equal(r.rows[1].heading,40);assert.ok(r.rows[0].heading>40);
});

test('ESPN is read again just after its copy runs out, and a slow or failed read backs off',async()=>{
  let left='max-age=7', ok=true;const r=espnReader(async()=>({ok,status:ok?200:503,headers:new Headers(left?{'cache-control':left}:{}),json:async()=>({a:1})}));
  assert.deepEqual(await r.read('x'),{a:1});assert.equal(r.wait(),7300);
  left='max-age=0';await r.read('x');assert.equal(r.wait(),1300);left='max-age=900';await r.read('x');assert.equal(r.wait(),15000);left='';await r.read('x');assert.equal(r.wait(),4000);
  ok=false;assert.equal(await r.read('x'),null);const one=r.wait();await r.read('x');assert.ok(one>=1000&&r.wait()>one,'waits longer each time');
});
test('each source has its own clock: one read at a time, a failure keeps the last answer',async()=>{
  let n=0,fail=false;const s=slot(async()=>{n++;if(fail)throw 0;return n;},()=>5000), t=Date.now();
  const a=s.pull(t);assert.equal(s.pull(t),a);await a;assert.equal(s.value,1);assert.equal(s.pull(t+1000),null);
  fail=true;await s.pull(t+6000);assert.deepEqual([n,s.value],[2,1]);await s.pull(t,true);assert.equal(n,3,'news does not wait');
});
test('at the same clock the higher score wins',()=>{
  const g={id:'e9',status:'LIVE',period:4,clock:'1:00',sa:100,sh:99,players:[]};
  assert.equal(freshen([g],{scores:[{...g,sh:101}]})[0].sh,101);assert.equal(freshen([{...g,sh:101}],{scores:[g]})[0].sh,101);
});
test('a slow odds provider does not hold up the scores, and the delay of new plays is measured',async()=>{
  const memory={}, slow=Object.assign(async path=>{if(!memory.stuck)return reader(path);return new Promise(r=>{memory.answer=()=>r([liveEvent]);});},{usage:null}), rules={...RULES,patienceSec:.05};
  await pass({read:slow,get:getter(),memory,now,rules});memory.stuck=true;
  const began=Date.now(), {file}=await pass({read:slow,get:getter(),memory,now:now+30000,rules});assert.ok(Date.now()-began<2000);assert.equal(file.games.length,1);assert.equal(memory.board.at,now);
  memory.answer();await new Promise(r=>setTimeout(r,5));assert.equal(memory.board.at,now+30000,'the late answer is kept for the next pass');
  const m={}, at=Date.now(), p=(id,s)=>({id,wallclock:new Date(at-s*1000).toISOString()});
  noteDelay(m,1,{plays:[p(1,500)]},at);noteDelay(m,1,{plays:[p(1,500),p(2,12),p(3,20)]},at);assert.deepEqual(m.delays,[12,20]);assert.match(delayNote(m,2),/20s old/);assert.equal(delayNote(m,2),'');
});
