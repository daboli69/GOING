import test from 'node:test';
import assert from 'node:assert/strict';
import {edge,gameClock,kalshiChance,liveProjection} from '../site/nba-live-core.mjs';
import {boxOf,closingLines,pass,RULES,watch} from '../scripts/nba-live.mjs';
import {liveKey} from '../scripts/live-key.mjs';
import {handle} from '../workers/live-prices/index.mjs';
import {bestGap,loadNbaLive,nbaLivePage,playerRows} from '../site/nba-live-page.mjs';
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
  assert.deepEqual([p.have,p.pre,p.min,p.pf,p.usual],[6,14.5,16,2,32]);assert.equal(p.at.prices.Fanatics,150);near(p.at.chance,+kalshiChance(113,-117).toFixed(3));
  assert.deepEqual(p.now.map(x=>[x.line,x.prices.Fanatics,x.under.Fanatics]),[[12.5,-110,-120]]);
  assert.deepEqual(g.lines.map(l=>[l.market,l.team,l.line,l.prices.Fanatics]),[['Spread','NO',4.5,-130],['Spread','TOR',-4.5,100]],'the locked moneyline is left out');
  assert.ok(g.lines[1].chance>.5&&g.lines[1].chance<.56);assert.deepEqual(file.problems,[]);
});
test('a pregame board is remembered, so the closing prices are not asked for',async()=>{
  const memory={}, early=Date.parse(iso)-5*60000, seen=new Date(early-20000).toISOString();
  const pre=JSON.parse(JSON.stringify(event(false,[{key:'fanatics',markets:[market('player_points',[o('Over',-110,14.5),o('Under',-110,14.5)])]}])).replaceAll(at,seen));
  assert.deepEqual((await pass({read:async()=>[pre],get:getter('pre'),memory,now:early})).file.games,[]);assert.deepEqual(memory.pre.e1,{'a player|Points':{line:14.5,book:'Fanatics'}});
  let asked=0;await pass({read:async p=>{if(p.includes('closing'))asked++;return [liveEvent];},get:getter(),memory,now});assert.equal(asked,0);
});
test('a price nobody has confirmed for 15 minutes is left out',async()=>{
  const {file}=await pass({read:reader,get:getter(),memory:{},now:now+16*60000});assert.deepEqual(file.games[0].lines,[]);assert.equal(file.games[0].players[0].have,6);
});
test('the odds provider failing still sends scores, and says what is missing',async()=>{
  const {file}=await pass({read:async()=>{throw new Error('down');},get:getter(),memory:{pre:{e1:{'a player|Points':{line:14.5}}}},now});
  assert.equal(file.games[0].players[0].have,6);assert.deepEqual(file.games[0].players[0].at.prices,{});assert.deepEqual(file.problems,['down']);
});
test('the loop sends each pass, clears the page after the last game, then stops',async()=>{
  let t=now, n=0;const puts=[];
  await watch({read:reader,get:async u=>u.includes('scoreboard')?board(n<2?'in':'post'):getter()(u),put:async f=>{puts.push(f);n++;},minutes:60,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{}});
  assert.deepEqual(puts.map(f=>f.games.length),[1,1,0]);assert.ok(t-now<=3*RULES.everySec*1000);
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
test('the page: live rows, filters, an old file and no game',async()=>{
  S.f={};S.route={sport:'nba',id:'nba-live'};const {file}=await pass({read:reader,get:getter(),memory:{},now}), d={...file,updated:new Date(now).toISOString()}, html=nbaLivePage(d,now);
  assert.match(html,/A Player/);assert.match(html,/\+150/);assert.match(html,/Halftime/);assert.doesNotMatch(html,/undefined|NaN|null/);assert.doesNotMatch(html,/numbers are old/);
  assert.match(nbaLivePage(d,now+4*60000),/numbers are old/);
  assert.equal(bestGap(d.games[0].players[0].at).book,'Fanatics');assert.equal(playerRows(d,{liveStat:'Points',liveShow:'Behind their line'}).length,1);assert.equal(playerRows(d,{liveStat:'Threes'}).length,0);
  assert.match(nbaLivePage({games:[],soon:[],updated:null}),/No NBA game is being played/);
  S.nbaLive=null;assert.match(nbaLivePage(await loadNbaLive(async()=>{throw 0;})),/not connected/);
  assert.equal((await loadNbaLive(async()=>d,now+4*60000)).late,true);
});
