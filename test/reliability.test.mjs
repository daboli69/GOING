import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assessFreshness,refreshDecision} from '../scripts/freshness-policy.mjs';
import {archivePlan,normalizeArchive,oldest} from '../scripts/archive-plan.mjs';
import {budgetDelay,publicQuotes} from '../scripts/market-data.mjs';
import {healthProblems,withStart} from '../scripts/health.mjs';
import {healthReport} from '../scripts/report-health.mjs';
import {keepLast} from '../scripts/keep-last.mjs';

const now=Date.parse('2026-12-14T23:00:00Z'), ago=m=>new Date(now-m*60000).toISOString();
const recovery=m=>({status:'completed',conclusion:'success',display_title:'GOING freshness recovery',created_at:ago(m),updated_at:ago(m-4)});

test('prices tomorrow that nobody has posted, and lineups before game day starts, do not start recoveries',()=>{
  const at=(feeds,firstStart)=>assessFreshness({updated:ago(1),nhl:{firstStart},feeds},now);
  assert.equal(at({'odds-nhl-2026-12-15.json':{retrievedAt:null,status:'kept'}}).fresh,true);
  assert.equal(at({'odds-nhl-2026-12-15.json':{retrievedAt:ago(95),status:'kept'}}).fresh,false);   // had prices, then failed
  const lineups={'nhl-lineups-2026-12-14.json':{retrievedAt:null,status:'missing'}};
  assert.equal(at(lineups,new Date(now+4*3600000).toISOString()).fresh,true);
  assert.equal(at(lineups,new Date(now+2*3600000).toISOString()).fresh,false);
  assert.equal(at(lineups).fresh,false);
});

test('three recoveries that leave the same feed stale stop the loop even though each one renews the manifest',()=>{
  const stuck=age=>assessFreshness({updated:ago(1),feeds:{'injuries-nba.json':{retrievedAt:age==null?null:ago(age),status:'kept'}}},now);
  const runs=[recovery(20),recovery(40),recovery(55)];
  assert.equal(refreshDecision(stuck(95),runs,now).action,'escalate');
  assert.equal(refreshDecision(stuck(null),runs,now).action,'escalate');
  assert.equal(refreshDecision(stuck(30),runs,now).action,'recover');   // refreshed since the first recovery
});

test('one failed archive group is retried hourly and does not rebuild the other',()=>{
  const due=now-3*3600000, old=ago(600);
  assert.deepEqual(archivePlan(null,[due],now),['main','nhl']);
  assert.deepEqual(archivePlan({updated:old},[due],now),['main','nhl']);
  assert.deepEqual(archivePlan({updated:ago(10)},[due],now),[]);
  const half=tried=>({updated:old,groups:{main:{updated:ago(100),tried:ago(100)},nhl:{updated:old,tried:ago(tried)}}});
  assert.deepEqual(archivePlan(half(20),[due],now),[]);
  assert.deepEqual(archivePlan(half(70),[due],now),['nhl']);
  assert.deepEqual(archivePlan(half(70),[now+1000],now),[]);
  assert.equal(oldest(normalizeArchive(half(20))),old);
});

test('Kalshi requests wait for the budget in the response headers and survive a limit',async()=>{
  const limits=(remaining,reset)=>new Headers({'x-ratelimit-cost':'100','x-ratelimit-remaining':String(remaining),'x-ratelimit-reset':String(reset)});
  assert.equal(budgetDelay(limits(200,3)),0);
  assert.equal(budgetDelay(limits(11,2.5)),2600);
  assert.equal(budgetDelay(new Headers()),0);
  let calls=0,failed=[];
  await publicQuotes('nhl',[{a:'BOS',h:'NYR',date:'2026-12-15'}],{onFailure:x=>{failed=x;},read:async()=>
    ++calls<=2?new Response(null,{status:429,headers:limits(0,.02)}):Response.json({markets:[],cursor:''})});
  assert.deepEqual(failed,[]);
  assert.equal(calls,5);   // three listings and two repeats
});

test('an alert needs a lasting problem, says when it clears, and stays quiet in between',()=>{
  const item=(key,hours)=>({key,text:key+' text',since:new Date(now-hours*3600000).toISOString()});
  const first=healthReport({items:[item('Season archives',1),item('live:prices nhl',3)]},null,now);
  assert.equal(first.open,false);
  const second=healthReport({items:[item('Season archives',3),item('live:prices nhl',3)]},first.body,now);
  assert.match(second.comment,/Season archives text/);
  assert.doesNotMatch(second.comment,/prices nhl/);
  const third=healthReport({items:[item('Season archives',4),item('live:prices nfl',1)]},second.body,now);
  assert.equal(third.comment,null);
  assert.equal(third.open,true);
  const last=healthReport({items:[]},third.body,now);
  assert.deepEqual([last.open,last.cleared],[false,['Season archives']]);
  assert.equal(healthReport({items:[item('tracker:save',0)]},null,now).open,true);
});

test('health keeps start times, watches boards in season, and reports an unsaved pick record',()=>{
  const all={live:{updated:ago(1),missing:['prices nhl (Saves)']},archive:{updated:ago(1)},college:Object.fromEntries(['cbb','cwb','fbs'].map(k=>[k,{updated:ago(1)}])),
    tracker:{updated:ago(1)},parlays:{updated:ago(1)}};
  const keys=healthProblems({...all,feeds:{'best-bets.json':{updated:ago(600)}},saved:'failure'},now).map(p=>p.key);
  assert.ok(keys.includes('Best Bets')&&keys.includes('tracker:save')&&keys.includes('live:prices nhl'));
  assert.ok(!keys.includes('GOING YARD board'));   // December
  const [p]=withStart([{key:'a',text:'x'}],{items:[{key:'a',since:ago(300)}]},now);
  assert.equal(p.since,ago(300));
});

test('a board that failed to build keeps the published copy, and a missing page is not mistaken for one',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-keep-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await writeFile(join(dir,'a.json'),'{"new":1}');
  const r=await keepLast(dir,{files:['a.json','sub/b.json','c.json'],read:async u=>u.endsWith('b.json')?new Response('{"old":1}'):new Response('<!doctype html>')});
  assert.deepEqual(r,{kept:['sub/b.json'],lost:['c.json']});
  assert.equal(await readFile(join(dir,'a.json'),'utf8'),'{"new":1}');
  assert.equal(await readFile(join(dir,'sub/b.json'),'utf8'),'{"old":1}');
});

test('page code has no inline event handlers, which the content policy would block',async()=>{
  for(const f of (await readdir('site')).filter(f=>f.endsWith('.mjs')))
    assert.doesNotMatch(await readFile(join('site',f),'utf8'),/\bon(error|load|click|change|input)=\\?["']/,f);
});
