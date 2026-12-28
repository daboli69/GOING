import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {current as S,table} from '../site/ui.mjs';
import {alertLoopProblems,confirmedBacklog,healthProblems,nflScheduleProblem} from '../scripts/health.mjs';
import {carry} from '../scripts/best-estimate.mjs';
import {keep,shadowDue,startShadow} from '../scripts/keeper.mjs';
import {lateVoid} from '../site/nfl-parlay-tracking.mjs';
import {record} from '../scripts/auto-tickets.mjs';
import {evidenceBadge,evidenceLevel} from '../site/evidence.mjs';
import {siteFor} from '../scripts/weather.mjs';

const at=s=>Date.parse(s);
test('a date column sorts by date, newest first when descending',()=>{
  S.sort={table:'dates',col:0,desc:true};S.f={};S.route={sport:'nba'};
  const html=table(['Date'],[['2026-11-02'],['2026-12-27'],['2026-12-25'],['2026-12-01']],{sort:'dates'});
  assert.deepEqual([...html.matchAll(/2026-\d\d-\d\d/g)].map(m=>m[0]),['2026-12-27','2026-12-25','2026-12-01','2026-11-02']);
  S.sort=null;
});
test('NBA legs wait 30 hours before they count as ungraded; other trackers still wait 8',()=>{
  const rows=[{game:'a',tip:'2026-12-28T00:00:00Z'}], now=at('2026-12-28T14:00:00Z');
  assert.equal(confirmedBacklog(rows,()=>true,now,30).count,0);assert.equal(confirmedBacklog(rows,()=>true,now).count,1);
  assert.equal(confirmedBacklog(rows,()=>true,now+17*3600000,30).count,1);
});
test('the NFL schedule check runs through the Super Bowl',()=>{
  const old=[{date:'2027-01-31',time:'18:30'}];
  assert.equal(nflScheduleProblem(old,at('2027-02-12T17:00:00Z')).length,1);
  assert.equal(nflScheduleProblem([...old,{date:'2027-02-14',time:'18:30'}],at('2027-02-12T17:00:00Z')).length,0);
  assert.equal(nflScheduleProblem(old,at('2027-03-01T17:00:00Z')).length,0);
});
test('a stopped or failed alert loop is reported only while games are ahead',()=>{
  const now=at('2026-12-28T20:00:00Z'), slate=[{iso:'2026-12-29T00:30:00Z'}], done=(conclusion='success')=>({status:'completed',conclusion,updated_at:'2026-12-28T19:00:00Z'});
  const keys=(runs,games=slate,t=now)=>alertLoopProblems(runs,games,t).map(p=>p.key);
  assert.deepEqual(keys([{status:'in_progress'},done()]),[]);
  assert.deepEqual(keys([done()]),['alerts:loop']);
  assert.deepEqual(keys([{status:'in_progress'},{status:'completed',conclusion:'cancelled'},done('failure')]),['alerts:failed']);
  assert.deepEqual(keys([done()],[]),[]);
  assert.deepEqual(keys([done()],slate,at('2026-12-28T13:30:00Z')),[]);
  assert.deepEqual(keys(undefined),[]);
});
test('missing NHL lineups count only in the three hours before the first puck drop',()=>{
  const live=first=>({updated:'2026-12-28T07:00:00Z',missing:['nhl lineups 2026-12-28'],nhl:{firstStart:first}}), now=at('2026-12-28T07:05:00Z');
  const has=first=>healthProblems({live:live(first)},now).some(p=>p.key.startsWith('live:nhl lineups'));
  assert.equal(has('2026-12-29T00:00:00Z'),false);assert.equal(has('2026-12-28T09:00:00Z'),true);
});
test('a rematch does not drop the game that already started',()=>{
  const now=at('2026-12-28T02:00:00Z'), started={a:'BOS',h:'NY',iso:'2026-12-28T00:30:00Z',checked:'2026-12-28T00:00:00Z'};
  assert.equal(carry([{a:'BOS',h:'NY',iso:'2026-12-30T00:30:00Z'}],[started],now).length,2);
  assert.equal(carry([{a:'BOS',h:'NY',iso:'2026-12-28T00:45:00Z'}],[started],now).length,1);
});
test('the keeper starts the shadow trial 60 to 150 minutes before a tip, at most every 15 minutes',async()=>{
  const now=at('2026-12-28T23:00:00Z'), g=m=>[{status:'FUT',iso:new Date(now+m*60000).toISOString()}];
  assert.deepEqual([30,60,120,150,200].map(m=>shadowDue(g(m),now)),[false,true,true,true,false]);
  const calls=[], read=async(url,init)=>{calls.push([url,init?.method]);return url.includes('github')?{status:204}:{ok:true,json:async()=>g(90)};};
  assert.equal(await startShadow('x',now,read),true);
  assert.match(calls[1][0],/nba-winner-shadow\.yml\/dispatches$/);
  let t=0,starts=0;
  await keep({token:'x',minutes:40,now:()=>t,sleep:async ms=>{t+=ms;},log:()=>{},run:async()=>({}),shadow:async()=>{starts++;return true;}});
  assert.equal(starts,3);
});
test('a price taken after kickoff voids the row',()=>{
  const game={date:'2026-11-22',time:'13:00'};
  assert.equal(lateVoid('2026-11-22T21:07:00Z',game)?.result,'void');
  assert.equal(lateVoid('2026-11-22T17:50:00Z',game),null);assert.equal(lateVoid('2026-11-22T21:07:00Z',undefined),null);
});
test('the data check record also counts each leg once a night',()=>{
  const leg={label:'A Over 9.5 points',fair:.6,verdict:'Supports',result:true}, t={date:'2026-12-22',status:'won',preset:'steady',return:3,chance:.3};
  const v=record([{...t,legs:[leg]},{...t,legs:[leg]},{...t,date:'2026-12-23',legs:[{...leg,result:false}]}]).legsByVerdict.Supports;
  assert.deepEqual([v.n,v.legs,v.legHit],[3,2,.5]);
});
test('a tool behind its price shows no lit evidence bars',()=>{
  const e=evidenceLevel({graded:500,priced:500,games:100,edge:-.02,t:-4});
  const html=evidenceBadge({sport:'nba',id:'nba-props'},{routes:{'nba:nba-props':e}});
  assert.match(html,/Evidence: Behind the price/);assert.doesNotMatch(html,/class="on"/);
});
test('the Super Bowl stadium is indoors',()=>assert.equal(siteFor({venue:'SoFi Stadium',h:'KC',roof:''}).roof,'dome'));
test('Week 18 adds a rest warning to NFL Book Lag, other weeks do not',async()=>{
  const {nflBookLagPage}=await import('../site/book-lag-page.mjs');
  const none={mean:null,t:null,games:0}, d={updated:'2027-01-08T17:00:00Z',since:'2026-12-28',backtest:{from:'2026-11-27',through:'2026-12-26',games:63,clv:.02,t:6.8,outcome:.05,outcomeT:2.6,random:-.03},record:{takeable:0,clv:none,outcome:none},open:[],recent:[],sent:null};
  assert.match(nflBookLagPage({...d,week:18}),/check who is resting/);
  for(const week of [17,19,undefined])assert.doesNotMatch(nflBookLagPage({...d,week}),/check who is resting/);
});
