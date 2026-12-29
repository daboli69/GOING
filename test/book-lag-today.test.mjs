import test from 'node:test';
import assert from 'node:assert/strict';
import {slateDay,todayFlags} from '../scripts/book-lag.mjs';
import {addGames,mergeBets,mergeLog,todayAlerts} from '../scripts/alert-record.mjs';
import {todayBox,todayPlays} from '../site/book-lag-page.mjs';

const now=Date.parse('2026-12-28T20:00:00Z'), tip='2026-12-29T00:30:00Z', H='going-'+'a'.repeat(20);
const bet=(ref,leg,x={})=>({ref,created_at:'2026-12-28T19:00:00Z',status:'open',result:'pending',price:-110,profit:null,...x,legs:[{sport_key:'basketball_nba',event_id:7,...leg}]});
const events={basketball_nba:[{id:7,away_team:'New Orleans Pelicans',home_team:'Toronto Raptors',commence_time:tip}],football_nfl:[]};
const read=async path=>events[path.split('/')[1]];

test('the day turns over at 6 AM Eastern, and flags stay listed after tip',()=>{
  assert.equal(slateDay(Date.parse('2026-12-29T05:30:00Z')),'2026-12-28');assert.equal(slateDay(Date.parse('2026-12-29T11:30:00Z')),'2026-12-29');
  const f=(date,t)=>({date,tip:t,name:'A'});
  assert.equal(todayFlags([f('2026-12-28',tip),f('2026-12-28','2026-12-28T18:00:00Z'),f('2026-12-27','2026-12-28T01:00:00Z')],now).length,2);
});
test('an alert is listed before the alert log is saved: bet, game and book come from the provider and the reference',async()=>{
  const rows=mergeBets([],[bet(H+'-f',{selection:'A Player',market:'player_rebounds',side:'Over',point:3.5}),bet(H.replace('a','b')+'-d',{selection:'NO Pelicans',market:'spreads',side:null,point:4.5}),
    bet(H.replace('a','c')+'-f',{selection:'A Player',market:'player_double_double',side:'Yes',point:null})]);
  await addGames(rows,read);
  const list=todayAlerts(rows,'nba',now);
  assert.deepEqual(list.map(x=>[x.name,x.stat,x.side,x.line,x.book,x.tip,x.result]),[['A Player','Rebounds','Over',3.5,'Fanatics',tip,null],['A Player','Double-double','Over',.5,'Fanatics',tip,null],['TOR','Spread','Under',4.5,'DraftKings',tip,null]]);
  const html=todayBox({alerts:list});
  assert.match(html,/3 picks<\/strong>: 3 waiting/);assert.match(html,/NO \+4\.5/);assert.match(html,/to get a double-double/);assert.doesNotMatch(html,/undefined|null|NaN/);
  // The next refresh keeps the game and adds the result.
  const settled=mergeBets(rows,[bet(H+'-f',{selection:'A Player',market:'player_rebounds',side:'Over',point:3.5},{status:'settled',result:'won',profit:.9})]);
  assert.equal(todayAlerts(settled,'nba',now).find(x=>x.stat==='Rebounds').result,'won');
  assert.equal(todayAlerts(settled,'nba',now+864e5).length,0,'yesterday’s alerts leave the list');
});
test('a play that is both logged and sent is one row, with the result from whichever has it',()=>{
  const flag={name:'A. Player',stat:'Rebounds',side:'Over',line:3.5,book:'Fanatics',american:-110,gap:.03,tip,result:null};
  const [row,...rest]=todayPlays({today:[flag,{...flag,line:4.5,result:0}],alerts:[{...flag,name:'A Player',gap:null,result:'won'}]});
  assert.equal(rest.length,1);assert.equal(row.sent,true);assert.equal(row.gap,.03);assert.equal(row.result,'won');assert.equal(rest[0].result,'lost');
  const [one,...none]=todayPlays({today:[flag],alerts:[{...flag,name:'A Player',book:null}]});
  assert.equal(none.length,0);assert.equal(one.book,'Fanatics');assert.equal(one.sent,true);
  assert.match(todayBox({}),/No picks yet/);
  const [first]=todayPlays({today:[flag,{...flag,name:'Z Player',tip:'2026-12-29T03:00:00Z'}],open:[{...flag,name:'Z Player'}]});assert.equal(first.name,'Z Player','a play still open leads');assert.match(todayBox({today:[flag],open:[flag]}),/Open now/);
});
test('each label keeps its own record, from the reference until the alert log is saved',async()=>{
  const {labelRecord}=await import('../scripts/alert-record.mjs'),{labelBox}=await import('../site/book-lag-page.mjs'),{alertRef,logAlerts,messages}=await import('../scripts/book-lag-alerts.mjs');
  const q={sport:'NBA',player:'A Player',market:'Points',line:19.5,side:'Over',book:'Fanatics',american:105,fair:.52,gap:.032,tip,matchup:'NO@TOR'};
  const checks=new Map([['nba|a player|Points|19.5|Over',{season:[20,30],recent:.7,recentN:10,rank:29,of:30,opp:'TOR'}]]);
  const [sent]=messages([q],checks)[0].plays;
  assert.match(alertRef(sent),/-fp$/);assert.equal(logAlerts([],[sent],[],checks,now)[0].ref,alertRef(sent),'the log and the bet share a reference');
  const r=(ref,x)=>({ref,sport:'nba',at:'2026-12-28T19:00:00Z',price:100,status:'settled',result:'won',profit:1,...x});
  const l=labelRecord([r(H+'-fp'),r(H+'-dp',{result:'lost',profit:-1}),r(H+'-fc',{result:'pending',status:'open',profit:null}),r(H,{said:{grade:'good'}}),r(H+'1'),r(H+'-fp',{sport:'nfl'})],'nba');
  const by=Object.fromEntries(l.rows.map(x=>[x.label,x]));
  assert.deepEqual([by.perfect.sent,by.perfect.won,by.perfect.lost,by.perfect.needed,by.perfect.units],[2,1,1,1,0]);
  assert.equal(by.good.won,1);assert.deepEqual([by.conflict.sent,by.conflict.won+by.conflict.lost],[1,0]);assert.equal(by.perfect.test.n,117);
  const html=labelBox(l);assert.match(html,/match-perfect">Perfect match</);assert.match(html,/2 Perfect Matches graded/);assert.doesNotMatch(html,/undefined|NaN/);assert.equal(labelBox(null),'');
});
test('one bet logged under two spellings counts once, at the price it was first found',async()=>{
  const {onePerBet}=await import('../scripts/book-lag.mjs'), {todayPlays}=await import('../site/book-lag-page.mjs');
  const f=o=>({id:'a',name:'Bobby Portis',flaggedAt:'2026-12-29T10:34:00.000Z',price:.84,live:false,now:null,...o});
  const out=onePerBet([f({name:'Bobby Portis Jr.'}),f({price:.8333}),f({flaggedAt:'2026-12-29T12:00:00.000Z',price:.8,live:true,now:{price:.8}}),f({id:'b'})]);
  assert.deepEqual(out.map(x=>[x.id,x.price,x.live]),[['a',.8333,true],['b',.84,false]]);
  const play={stat:'Rebounds',side:'Over',line:1.5,book:'Fanatics',american:-500,tip:'2026-12-30T01:00Z',result:null};
  assert.equal(todayPlays({today:[{...play,name:'Bobby Portis Jr.'}],alerts:[{...play,name:'Bobby Portis'}]}).length,1);
});
