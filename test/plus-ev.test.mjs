import test from 'node:test';
import assert from 'node:assert/strict';
import {evSender,fairOver,listed,plusEv} from '../scripts/plus-ev.mjs';
import {collegeEv} from '../scripts/college-ev.mjs';
import {schoolIn} from '../scripts/propline.mjs';
import {evRecord,mergeEv} from '../scripts/ev-record.mjs';
import {evRows,plusEvPage,recordBox,support,trackedBets} from '../site/plus-ev-page.mjs';
import {menus,moved,routes} from '../site/config.mjs';
import {handle} from '../workers/live-prices/index.mjs';

const now=Date.parse('2026-12-29T20:00:00Z'), at=new Date(now-60000).toISOString(), iso='2026-12-30T00:30:00Z';
const market=(over,under,line=20.5,seen=at)=>({key:'player_points',description:'Points',last_update:seen,period:null,suspended_at:null,outcomes:[['Over',over],['Under',under]].filter(x=>x[1]!=null).map(([name,price])=>({name,description:'A Player',price,point:line,last_seen_at:seen}))});
const event=books=>[{id:'1',home_team:'Toronto Raptors',away_team:'New York Knicks',commence_time:iso,live:false,is_outright:false,bookmakers:Object.entries(books).map(([key,m])=>({key,markets:[].concat(m)}))}];

test('the fair chance: middle of an exchange’s narrow price, Pinnacle without its margin',()=>{
  assert.ok(Math.abs(fairOver('kalshi',-122,117)-.5444)<.001);
  assert.equal(fairOver('novig',-150,110),null,'too wide to be a price');
  assert.equal(fairOver('pinnacle',-110,-110),.5);assert.equal(fairOver('pinnacle',-200,-110),null);assert.equal(fairOver('kalshi',null,110),null);
});
test('a price is listed against the sharp markets, and strong only when two or more are well above it',()=>{
  const [r,...rest]=plusEv('nba',event({fanatics:market(110,-140),draftkings:market(100,-125),kalshi:market(-105,102),novig:market(-104,102)}),{now});
  assert.equal(rest.length,0);assert.deepEqual([r.book,r.american,r.side,r.agree,r.stat,Object.keys(r.by)],['Fanatics',110,'Over',true,'Points',['kalshi','novig']]);
  assert.ok(Math.abs(r.ev-(r.fair*2.1-1))<.001);assert.equal(support(r)[0],'Strong');
  const one=plusEv('nba',event({fanatics:market(110,-140),pinnacle:market(-110,-110)}),{now})[0];
  assert.equal(one.agree,false);assert.equal(support(one)[0],'Pinnacle Only');
});
test('old prices, players out, sharp markets far apart and gaps too good to be true are left out',()=>{
  const list=(books,o={})=>plusEv('nba',event(books),{now,...o}).length, k=market(-105,102);
  assert.equal(list({fanatics:market(110,-140),kalshi:k}),1);
  assert.equal(list({fanatics:market(110,-140,20.5,new Date(now-20*60000).toISOString()),kalshi:k}),0);
  assert.equal(list({fanatics:market(110,-140),kalshi:k},{injuries:{'Toronto Raptors':[{name:'A Player',status:'Out'}]}}),0);
  assert.equal(list({fanatics:market(110,-140),kalshi:k,novig:market(-160,157)}),0);
  assert.equal(list({fanatics:market(200,-260),kalshi:k}),0);
  assert.equal(list({fanatics:market(110,-140,21.5),kalshi:k}),0,'another line is another bet');
  assert.equal(list({fanatics:[market(110,-140),market(140,-180,21.5)],kalshi:[k,market(120,-122,21.5)]}),1,'one step of a ladder');
});
test('the list goes to the Worker, which only takes it with the key',async()=>{
  const files={}, env={WRITE_KEY:'k',BOARD:{idFromName:n=>n,get:n=>({read:async w=>files[n+w]??null,write:async(b,w)=>{files[n+w]=b;}})}};
  const ask=(path,o)=>handle(new Request('https://live.goingplaybook.com'+path,o),env);
  assert.deepEqual(await (await ask('/ev/nba')).json(),{updated:null,rows:[]});
  const put=(key,body)=>ask('/ev/nba',{method:'PUT',headers:{authorization:'Bearer '+key},body});
  assert.equal((await put('no','{"rows":[]}')).status,401);assert.equal((await put('k','{"games":[]}')).status,400);
  assert.equal((await put('k','{"updated":"x","rows":[]}')).status,200);
  assert.equal((await (await ask('/ev/nba')).json()).updated,'x');assert.equal((await (await ask('/ev/nfl')).json()).updated,null);assert.equal((await ask('/ev/mlb')).status,404);
  const sent=[], bets=[], old={ref:'goingev-old',tip:at}, books=event({fanatics:market(110,-140),kalshi:market(-105,102),novig:market(-104,102)});
  const post=async(u,i)=>{if(i.method!=='PUT')return new Response(JSON.stringify({tracked:[old]}));sent.push([u,JSON.parse(i.body)]);return new Response('{}');};
  const send=evSender({token:'x',now:()=>now,log(){},post,read:async(p,_,b)=>{bets.push(...b);return {bets:b.map(x=>({ref:x.ref,status:'open'}))};}});
  assert.equal(await send('nba',books),1);assert.equal(bets.length,0,'the first look is not enough');
  await send('nba',books);await send('nba',books);
  assert.equal(bets.length,1,'tracked once');assert.deepEqual([bets[0].event_id,bets[0].market,bets[0].selection,bets[0].side,bets[0].point,bets[0].price],[1,'player_points','A Player','Over',20.5,110]);
  assert.match(sent[0][0],/\/ev\/nba$/);assert.deepEqual(sent[2][1].tracked.map(x=>x.ref),['goingev-old',bets[0].ref],'a new run keeps the bets of the last one');assert.equal(JSON.stringify(sent).includes('source'),false);
  const lost=[];assert.equal(await evSender({token:'x',log(){},post:async(u,i)=>{if(i.method==='PUT')lost.push(1);return new Response('',{status:500});}})('nba',books),null,'a failure never reaches the alerts');assert.equal(lost.length,0);
});
test('the page puts the best backed bets first, filters, and says when prices are old',()=>{
  const row=o=>({player:'A Player',stat:'Points',side:'Over',line:20.5,game:'NY@TOR',tip:iso,book:'Fanatics',american:110,fair:.51,ev:.07,by:{kalshi:.51},agree:false,...o});
  const feed=(sport,rows,late=false)=>({sport,updated:at,late,rows}), d={feeds:[feed('nba',[row({ev:.2,by:{kalshi:.7,novig:.4}}),row({player:'B Player'}),row({player:'C Player',agree:true,ev:.05,by:{kalshi:.5,novig:.5}}),row({player:'TOR',stat:'Spread',line:4.5,book:'DraftKings'}),row({player:'Gone',tip:at})]),feed('nfl',[])]};
  assert.deepEqual(evRows(d,{},now).map(r=>r.back[0]),['Strong','One Market','One Market','Split']);
  assert.deepEqual([evRows(d,{evBook:'DraftKings'},now).length,evRows(d,{evType:'Game lines'},now).length,evRows(d,{evSupport:'Two'},now).length],[1,1,1]);
  const html=plusEvPage(d,now);assert.match(html,/TOR -4\.5/);assert.match(html,/not proven/);assert.doesNotMatch(html,/undefined|NaN|\p{Extended_Pictographic}/u);
  const old={feeds:[feed('nba',d.feeds[0].rows,true),feed('nfl',[row({player:'Nfl Player',stat:'Receptions'})])]};
  assert.deepEqual(evRows(old,{},now).map(r=>r.sport),['nfl']);assert.equal(evRows(old,{evSport:'NBA'},now).length,0);
  assert.match(plusEvPage(old,now),/No fresh NBA prices/);assert.match(plusEvPage({feeds:[feed('nba',[]),feed('nfl',[])]},now),/fills in by itself/);
});

test('+EV is a section of its own: one page, in no sport’s menu, and the first addresses still lead there',()=>{
  assert.equal(routes.find(r=>r.id==='plus-ev').path,'plus-ev.html');assert.doesNotMatch(JSON.stringify(menus),/plus-ev/);
  assert.deepEqual([moved['up/plus-ev.html'],moved['long/plus-ev.html']],['plus-ev.html','plus-ev.html']);
});

test('the record counts results against what the prices needed, and shows waiting bets at once',()=>{
  const b=(ref,o={})=>({ref,at,sport:'nba',player:'A Player',stat:'Points',side:'Over',line:20.5,game:'NY@TOR',tip:iso,book:'Fanatics',american:100,...o});
  const rows=mergeEv([b('goingev-1',{status:'open'})],[b('goingev-2',{game:'BOS@CHI',american:-150,book:'DraftKings'}),b('goingev-3'),b('goingev-4',{refused:true})],
    [{ref:'goingev-1',status:'settled',result:'won',profit:1},{ref:'goingev-2',status:'settled',result:'lost',profit:-1},{ref:'goingev-3',status:'open',result:'pending'},{ref:'goingev-9',status:'open'},{ref:'going-1',result:'won'}]);
  assert.deepEqual(rows.map(r=>r.result),['won','lost',null]);
  const r=evRecord(rows,now);assert.deepEqual([r.all.tracked,r.all.won,r.all.lost,r.all.needed,r.all.units,r.fanatics.won,r.nfl.tracked],[3,1,1,1.1,0,1,0]);assert.ok(Math.abs(r.all.extra+.05)<1e-9);
  const d={feeds:[{sport:'nba',updated:at,late:false,rows:[],tracked:[b('goingev-1'),b('goingev-3'),b('goingev-4',{refused:true})]}],record:r};
  assert.deepEqual(trackedBets(d,now).waiting.map(x=>x.ref),['goingev-3']);
  const html=recordBox(d,now);assert.match(html,/1-1/);assert.match(html,/too early to tell/);assert.match(html,/Waiting for a Result: 1/);assert.doesNotMatch(html,/undefined|NaN/);
  assert.match(recordBox({feeds:[],record:null},now),/No Strong bet has been tracked yet/);
});

test('college football: every spelling of a school, game lines only, and a record apart from the frozen test',()=>{
  const g={a:'Miami',h:'Miami (OH)'};
  assert.deepEqual(['Miami (OH) RedHawks','Miami Hurricanes','Ohio'].map(n=>schoolIn(g,n)),['Miami (OH)','Miami',null]);
  assert.equal(schoolIn({a:'Iowa',h:'Iowa State'},'Iowa St.'),'Iowa State');assert.equal(schoolIn({a:'USC',h:'Ole Miss'},'Mississippi'),'Ole Miss');assert.equal(schoolIn({a:'Mississippi State',h:'Ole Miss'},'Mississippi St. Bulldogs'),'Mississippi State');
  const spread=(a,h,x,y)=>({key:'spreads',last_update:at,period:null,suspended_at:null,outcomes:[[a,x,3.5],[h,y,-3.5]].map(([name,price,point])=>({name,price,point,last_seen_at:at}))});
  const events=[{id:'7',home_team:'Iowa State',away_team:'LSU',commence_time:iso,live:false,bookmakers:[{key:'fanatics',markets:[spread('LSU Tigers','Iowa State Cyclones',110,-140)]},{key:'kalshi',markets:[spread('LSU','Iowa St.',-105,102)]},{key:'novig',markets:[spread('LSU Tigers','Iowa State Cyclones',-104,102)]}]}];
  const [r]=plusEv('fbs',events,{now});assert.deepEqual([r.game,r.player,r.stat,r.side,r.line,r.book,r.agree],['LSU@Iowa State','Iowa State','Spread','Under',3.5,'Fanatics',true]);
  assert.match(plusEvPage({feeds:[{sport:'fbs',updated:at,late:false,rows:[r]}]},now),/LSU \+3\.5/);
  assert.equal(r.ids,undefined);assert.doesNotMatch(plusEvPage({feeds:[{sport:'fbs',updated:at,late:false,rows:[r]}]},now),/<a class="bet-chip/,'without bet numbers the price is plain');
  const book=(key,ids)=>({...events[0].bookmakers[0],key,book_event_id:'77',markets:[{...events[0].bookmakers[0].markets[0],outcomes:events[0].bookmakers[0].markets[0].outcomes.map((o,i)=>({...o,...ids(i)}))}]});
  for(const [key,ids,url] of [['draftkings',i=>({book_outcome_id:'0HC1#2_'+i}),/href="https:\/\/sportsbook\.draftkings\.com\/\?outcomes=0HC1%232_0"/],['fanatics',i=>({book_outcome_id:'o'+i,book_market_id:'m'+i}),/href="https:\/\/fanatics\.onelink\.me[^"]+o0/]]){
    const [x]=plusEv('fbs',[{...events[0],bookmakers:[book(key,ids),...events[0].bookmakers.slice(1)]}],{now}), sent=JSON.parse(JSON.stringify(listed(x)));
    assert.equal(sent.source,undefined);assert.match(plusEvPage({feeds:[{sport:'fbs',updated:at,late:false,rows:[sent]}]},now),url);
  }
  const done=sport=>({ref:'goingev-'+sport,sport,player:'X',stat:'Spread',side:'Over',line:1,game:'A@B',tip:iso,book:'Fanatics',american:100,result:'won',profit:1});
  const rec=evRecord([done('nba'),done('fbs')],now);assert.deepEqual([rec.all.won,rec.fanatics.won,rec.fbs.won,rec.recent.length],[1,1,1,2]);
  assert.match(recordBox({feeds:[],record:rec},now),/College Football, Apart/);
  assert.doesNotMatch(plusEvPage({feeds:['nba','nfl'].map(sport=>({sport,updated:at,late:false,rows:[]})).concat({sport:'fbs',updated:null,late:true,rows:[]})},now),/No fresh FBS/);
});
test('college prices are read every five minutes, and not at all when the alerts need the requests',async()=>{
  let t=Date.parse('2026-12-29T20:00:00Z'), reads=0, sent=[];
  const read=async()=>{reads++;return [{id:'7',home_team:'A',away_team:'B',commence_time:new Date(t+36e5).toISOString(),bookmakers:[]}];};
  const tick=collegeEv(read,async(s,e)=>{sent.push([s,e.length]);return 0;},{now:()=>t,log(){}});
  await tick();t+=60000;await tick();assert.equal(reads,1);t+=4*60000;await tick();assert.equal(reads,2);assert.deepEqual(sent[0],['fbs',1]);
  read.usage={remaining:100,reset:t+4*36e5};t+=6*60000;await tick();assert.equal(reads,2);
  assert.equal(await collegeEv(async()=>{throw new Error('down');},async()=>1,{log(){}})(),null,'a failure never reaches the alerts');
});

test('a bet that has a result is never listed as waiting, however many came after it',()=>{
  const rows=Array.from({length:70},(_,i)=>({ref:'goingev-'+i,at,sport:'nba',player:'P'+i,stat:'Points',side:'Over',line:1.5,game:'NY@TOR',tip:new Date(now-i*60000).toISOString(),book:'Fanatics',american:100,result:'won',profit:1}));
  const record=evRecord(rows,now);assert.equal(record.graded.length,10);
  assert.equal(trackedBets({feeds:[{sport:'nba',tracked:rows.map(({result,profit,...r})=>r)}],record},now).waiting.length,0);
});
