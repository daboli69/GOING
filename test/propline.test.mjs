import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {legOf,propOffers,proplineReader,teamOf} from '../scripts/propline.mjs';
import {at,finals,grade,replay} from '../scripts/propline-replay.mjs';
import {bookQuotes} from '../scripts/propline-quotes.mjs';
import {findPrices,hitRate,opening,pairs} from '../scripts/price-finder.mjs';
import {mergeBets,summary} from '../scripts/alert-record.mjs';
import {recordRows} from '../scripts/nfl-book-lag.mjs';
import {newFinals,propLineGame} from '../scripts/nba-winner-shadow-core.mjs';
import {nflBookLagPage} from '../site/book-lag-page.mjs';
import {priceFinderPage} from '../site/price-finder-page.mjs';
import {record} from '../scripts/book-lag.mjs';

const now=Date.parse('2026-12-27T15:00:00Z'), stamp=new Date(now-60000).toISOString(), kickoff='2026-12-27T21:00:00Z';
const o=(name,price,point=59.5,player='Runner One')=>({name,description:player,price,point,player_id:player,player_team:'Kansas City Chiefs',last_seen_at:stamp});
const event=(books,extra={})=>({id:9,away_team:'San Francisco 49ers',home_team:'Kansas City Chiefs',commence_time:kickoff,live:false,
  bookmakers:Object.entries(books).map(([key,outcomes])=>({key,markets:[{key:'player_rush_yds',last_update:stamp,outcomes}]})),...extra});

test('the key goes only to the provider, a busy answer is retried, and the daily reserve is kept',async()=>{
  const calls=[], reply=(status,left)=>new Response('[]',{status,headers:{'x-daily-limit':'5000','x-daily-used':String(5000-left),'x-daily-remaining':String(left),'x-daily-reset':String(Date.now()/1000+999|0),'retry-after':'1'}});
  const read=proplineReader('k',{reserve:100,sleep:async()=>{},fetchImpl:async(url,init)=>{calls.push([url.host,init.headers['X-API-Key'],init.redirect]);return calls.length===1?reply(429,500):reply(200,100);}});
  await read('sports');
  assert.deepEqual(calls,[['api.prop-line.com','k','error'],['api.prop-line.com','k','error']]);
  await assert.rejects(read('sports'),/daily limit/);
  assert.equal(calls.length,2);
  assert.throws(()=>proplineReader(''),/PROPLINE_API_KEY/);
});
test('the browser code never uses the odds key',async()=>{
  for(const f of await readdir(new URL('../site/',import.meta.url)))if(f.endsWith('.mjs'))
    assert.doesNotMatch(await readFile(new URL('../site/'+f,import.meta.url),'utf8'),/PROPLINE_API_KEY|X-API-Key/,f);
});
test('outcome names become exact sides and lines',()=>{
  assert.deepEqual(legOf({name:'15+ Points',description:'A'}),{player:'A',side:'Over',line:14.5,milestone:15,kind:'milestone'});
  assert.deepEqual(legOf({name:'No',description:'A'}).side,'Under');
  assert.equal(legOf({name:'A',point:null}).line,.5);
  assert.equal(teamOf('nba','Portland Trail Blazers'),'POR');assert.equal(teamOf('nfl','Los Angeles Rams'),'LA');
});
test('pulled, half-game and in-play prices are left out, and one player keeps one spelling',()=>{
  const e=event({draftkings:[o('Over',110)],fanatics:[{...o('Over',105),description:'Rúnner Óne'}]});
  assert.deepEqual([...new Set(propOffers('nfl',[e],now).map(x=>x.player))],['Runner One']);
  for(const bad of [{suspended_at:stamp},{period:'h1'},{description:'1st Half Rushing Yards'}]){const x=event({draftkings:[o('Over',110)]});Object.assign(x.bookmakers[0].markets[0],bad);assert.equal(propOffers('nfl',[x],now).length,0);}
  assert.equal(propOffers('nfl',[event({draftkings:[o('Over',110)]},{live:true})],now).length,0);
});
test('a player with lines for two weeks is compared with Kalshi in the same game only',()=>{
  const thisWeek=event({kalshi:[o('Over',-270),o('Under',257)]}), nextWeek=event({fanatics:[o('Over',420)]},{id:10,commence_time:'2027-01-03T18:00:00Z'});
  const [far]=bookQuotes('nfl',[thisWeek,nextWeek],{now,injuries:{}}).quotes;
  assert.deepEqual([far.game,far.fair,far.status],['10',null,'dropped']);
  assert.ok(far.why.includes('no market price to compare against'));
});
test('a book price is checked against Kalshi on the exact line',()=>{
  const e=event({draftkings:[o('Over',110),o('Under',-140)],kalshi:[o('Over',-108),o('Under',104)]});
  const {quotes}=bookQuotes('nfl',[e],{now,injuries:{}}), over=quotes.find(q=>q.side==='Over');
  assert.equal(over.status,'ok');assert.ok(over.gap>.02&&over.gap<.05);
  assert.deepEqual(over.source,{event:'9',market:'player_rush_yds'});
  const other=bookQuotes('nfl',[event({draftkings:[o('Over',110,60.5)],kalshi:[o('Over',-108),o('Under',104)]})],{now,injuries:{}});
  assert.notEqual(other.quotes[0].status,'ok');
});

// History: Kalshi moves to 52% at 14:00; DraftKings stays at +110 until 14:10.
const snaps=list=>list.map(([t,price,point=59.5])=>({recorded_at:'2026-12-27T'+t+':00Z',price,point}));
const history=event({}, {bookmakers:[
  {key:'kalshi',markets:[{key:'player_rush_yds',outcomes:[{name:'Over',description:'Runner One',snapshots:snaps([['12:00',108],['14:00',-108]])},{name:'Under',description:'Runner One',snapshots:snaps([['12:00',-112],['14:00',104]])}]}]},
  {key:'draftkings',markets:[{key:'player_rush_yds',outcomes:[{name:'Over',description:'Runner One',snapshots:snaps([['12:00',110],['14:10',-120]])}]}]}]});
const graded=(value,period)=>({bookmakers:[{key:'draftkings',markets:[{key:'player_rush_yds',period,outcomes:[{name:'Over',description:'Runner One',point:70.5,resolution:'lost',actual_value:value}]}]}]});
test('the replay finds the gap, how long it lasted, its closing value and its result',()=>{
  const [play,...rest]=replay(history,graded(64));
  assert.equal(rest.length,0);
  assert.deepEqual([play.side,play.line,play.book,play.flaggedAt.slice(11,16),play.american,play.openMin,play.result],['Over',59.5,'DraftKings','14:00',110,9,'won']);
  assert.ok(play.clv>.02);
  assert.equal(replay(history,graded(31))[0].result,'lost','graded from the stat, not from another line’s grade');
  assert.equal(replay(history,graded(64,'h1'))[0].result,null,'a first-half number never grades a full-game line');
  assert.equal(at([[1,100],[5,null]],6),null);assert.equal(at([[1,100]],0),null);
});
test('grades: pushes, voids and conflicting numbers',()=>{
  assert.deepEqual([grade(60,'Over',60),grade('void','Over',60),grade(null,'Over',60),grade(2,'Under',2.5)],['push','void',null,'won']);
  const two=graded(64);two.bookmakers.push({key:'kalshi',markets:[{key:'player_rush_yds',outcomes:[{name:'Over',description:'Runner One',point:59.5,resolution:'won',actual_value:66}]}]});
  assert.equal([...finals(two).values()][0],null);
});
test('the forward record counts plays open a minute or more and drops voids',()=>{
  const p=(over={})=>({game:'1',price:.5,clv:.02,openMin:3,result:'won',...over}), r=record(recordRows([p(),p({openMin:0}),p({result:'void'}),p({game:'2',result:'lost',clv:0})]));
  assert.equal(r.takeable,2);assert.equal(r.clv.games,2);assert.ok(Math.abs(r.outcome.mean)<1e-9);
});

const board=()=>event({draftkings:[o('Over',120),o('Under',-150)],fanduel:[o('Over',-110),o('Under',-110)],betmgm:[o('Over',-112),o('Under',-108)],bovada:[o('Over',-108),o('Under',-112)],
  hardrock:[o('Over',125)]});
test('Price Finder needs three other books on the line and names the best price',()=>{
  const [row,...rest]=findPrices('nfl',[board()],{now});
  assert.equal(rest.length,0);
  assert.deepEqual([row.player,row.side,row.book,row.american,row.books,row.best],['Runner One','Over','DraftKings',120,3,{book:'Hard Rock',american:125}]);
  assert.ok(Math.abs(row.fair-.5)<.002&&Math.abs(row.ev-.1)<.005);
  const two=board();two.bookmakers=two.bookmakers.filter(b=>b.key!=='bovada');
  assert.equal(findPrices('nfl',[two],{now}).length,0);
  assert.equal(findPrices('nfl',[board()],{now,injuries:{'Kansas City Chiefs':[{name:'Runner One',status:'Out'}]}}).length,0,'a player ruled out is never listed');
});
test('Price Finder details: opening price, hit rate and pairs of different players',()=>{
  const row=findPrices('nfl',[board()],{now})[0];
  const open=opening(row,{bookmakers:[{key:'draftkings',markets:[{key:'player_rush_yds',outcomes:[{name:'Over',description:'Runner One',point:59.5,opening_price:-105,opening_point:55.5,opening_at:stamp}]}]}]});
  assert.deepEqual(open,{american:-105,line:55.5,at:stamp});
  assert.deepEqual(hitRate(row,{markets:[{market:'player_rush_yds',avg_actual:50,recent_line:59.5,last_10:{games:9,over:4}}]}),{over:4,games:9,average:50,line:59.5});
  assert.equal(pairs([row,{...row,line:49.5}]).length,0);
  assert.equal(pairs([row,{...row,player:'Other'}]).length,1);
});
test('sent alerts keep their result after the provider forgets them',()=>{
  const bet=(ref,result,profit)=>({ref,created_at:stamp,price:110,status:result?'settled':'open',result,profit,legs:[{sport_key:'football_nfl',market:'player_rush_yds',selection:'A',side:'Over',point:1.5}]});
  const rows=mergeBets(mergeBets([],[bet('going-1','won',1.1),bet('going-2'),bet('mine','won',5)]),[bet('going-2','lost',-1)]);
  assert.deepEqual(summary(rows).nfl,{sent:2,needed:1,since:stamp,nights:1,won:1,lost:1,units:.1});
});
test('the winner trial takes finals from the new provider without counting a game twice',()=>{
  const espn=[{away:'SA',home:'GS',tip:'2026-12-26T01:00:00Z'}], raw={id:5,away_team:'San Antonio Spurs',home_team:'Golden State Warriors',commence_time:'2026-12-26T01:12:00Z',status:'final',home_score:101,away_score:99};
  const g=propLineGame(raw,espn,stamp);
  assert.deepEqual([g.id,g.tip,g.day,g.season,g.status],['propline:5','2026-12-26T01:00:00Z','2026-12-25',2026,'final']);
  assert.equal(newFinals({x:{day:'2026-12-25',away:'SAS',home:'GSW'}},[g]).length,0);
  assert.equal(newFinals({},[g]).length,1);
});
test('the new pages draw with data, with none, and escape names',()=>{
  const none={n:0,games:0,mean:null,t:null}, open=[{name:'<b>A</b>',team:'KC',game:'SF@KC',stat:'Anytime TD',side:'Over',line:.5,book:'Fanatics',american:200,gap:.03,kalshiMid:.36,tip:kickoff,flags:[]}];
  const d={updated:stamp,since:'2026-12-28',backtest:{from:'2026-11-27',through:'2026-12-26',games:63,clv:.0223,t:6.8,outcome:.0584,outcomeT:2.6,random:-.0319},open,recent:[],record:{takeable:0,clv:none,outcome:none},sent:{sent:3,won:1,lost:1,units:.2,handle:'"><x'}};
  const html=nflBookLagPage(d);
  assert.match(html,/&lt;b&gt;A&lt;\/b&gt; anytime TD/);assert.match(html,/1-1/);assert.doesNotMatch(html,/badge\.svg|<b>A/);
  assert.match(nflBookLagPage({...d,open:[]}),/Nothing was open/);
  assert.match(priceFinderPage(null,'nba'),/not available/);
  const row={...findPrices('nfl',[board()],{now})[0],tip:new Date(Date.now()+36e5).toISOString(),open:null,trend:null};
  assert.match(priceFinderPage({nfl:{updated:stamp,rows:[row],pairs:[]}},'nfl'),/alt="DraftKings"[^>]*>\+120/);
  assert.match(priceFinderPage({nfl:{updated:stamp,rows:[{...row,tip:stamp}],pairs:[]}},'nfl'),/No DraftKings or Fanatics price/,'a started game is not listed');
});
