import test from 'node:test';
import assert from 'node:assert/strict';
import {assessFreshness,refreshDecision,easternDate,priceStatus} from '../scripts/freshness-policy.mjs';

const now=Date.parse('2026-12-14T23:00:00Z'), ago=m=>new Date(now-m*60000).toISOString();
const run=(minutesAgo,extra={})=>({status:'completed',conclusion:'success',display_title:'GOING freshness recovery',
  created_at:ago(minutesAgo),updated_at:ago(minutesAgo-4),...extra});

test('a fresh manifest cannot hide a feed whose source kept failing',()=>{
  const manifest={updated:ago(2),feeds:{
    'slate-nba-2026-12-14.json':{retrievedAt:ago(2),status:'fresh'},
    'injuries-nba.json':{retrievedAt:ago(95),status:'kept'},
    'nba-main-lines-2026-12-14.json':{retrievedAt:ago(2),status:'partial'}}};
  const f=assessFreshness(manifest,now);
  assert.equal(f.fresh,false);
  assert.deepEqual(f.stale.map(s=>[s.feed,s.reason]),[['injuries-nba.json','source failed; previous data kept']]);
  assert.deepEqual(f.warnings,['nba-main-lines-2026-12-14.json']);
});

test('missing, invalid and future timestamps are stale, never fresh',()=>{
  assert.equal(assessFreshness(null,now).stale[0].reason,'missing or invalid timestamp');
  assert.equal(assessFreshness({updated:'not a date'},now).fresh,false);
  assert.equal(assessFreshness({updated:new Date(now+10*60000).toISOString()},now).fresh,false);
  assert.equal(assessFreshness({updated:new Date(now+60000).toISOString()},now).fresh,true);   // 1 min clock skew
  const missing=assessFreshness({updated:ago(1),feeds:{'nhl-lineups-2026-12-14.json':{retrievedAt:null,status:'missing'}}},now);
  assert.equal(missing.stale[0].reason,'source failed and no earlier copy');
});

test('earlier slates are history and the Eastern date rolls over at midnight Eastern, including DST',()=>{
  const old={updated:ago(1),feeds:{'nhl-lineups-2026-12-13.json':{retrievedAt:ago(2000),status:'kept'}}};
  assert.equal(assessFreshness(old,now).fresh,true);
  assert.equal(easternDate(Date.parse('2026-12-15T04:59:00Z')),'2026-12-14');
  assert.equal(easternDate(Date.parse('2026-12-15T05:00:00Z')),'2026-12-15');
  assert.equal(easternDate(Date.parse('2026-07-01T03:59:00Z')),'2026-06-30');
  assert.equal(easternDate(Date.parse('2026-07-01T04:00:00Z')),'2026-07-01');
});

test('refresh decisions prevent overlap, loops and blind retries',()=>{
  const stale=assessFreshness({updated:ago(60)},now), fresh=assessFreshness({updated:ago(3)},now);
  assert.equal(refreshDecision(fresh,[],now).action,'fresh');
  assert.equal(refreshDecision(stale,[{status:'in_progress'}],now).action,'active');
  assert.equal(refreshDecision(stale,[run(10)],now).action,'cooldown');
  assert.equal(refreshDecision(stale,[run(20)],now).action,'recover');
  // Three successful recoveries in a row and the public data is older than all of them: stop and escalate.
  assert.equal(refreshDecision(stale,[run(20),run(40),run(55)],now).action,'escalate');
  // Failed recoveries are retried (a transient provider or Pages failure), not escalated.
  assert.equal(refreshDecision(stale,[run(20,{conclusion:'failure'}),run(40),run(55)],now).action,'recover');
  // If the data did update after the recoveries it is not an escalation.
  const recent=assessFreshness({updated:ago(26)},now);
  assert.equal(refreshDecision(recent,[run(30),run(40),run(55)],now).action,'recover');
});

test('a total price failure is reported as kept data, not a fresh retrieval',()=>{
  const q=m=>({capturedAt:ago(m)});
  assert.equal(priceStatus([q(1)],[],now),'fresh');
  assert.equal(priceStatus([q(1),q(90)],[{market:'Points'}],now),'partial');
  assert.equal(priceStatus([q(90)],[{market:'Points'},{market:'Rebounds'}],now),'kept');
  assert.equal(priceStatus([],[{market:'Points'}],now),'kept');   // empty successful-looking file after a failure
});

test('coverage report explains each scheduled game, including ones with no quotes',async()=>{
  const {gameCoverage}=await import('../scripts/coverage-report.mjs');
  const games=[{a:'BKN',h:'DET',status:'FUT'},{a:'PHI',h:'ORL',status:'FUT'},{a:'GS',h:'MEM',status:'STATUS_FINAL'}];
  const rows=gameCoverage(games,[{a:'BKN',h:'DET',market:'Points',capturedAt:new Date().toISOString()}]);
  assert.deepEqual(rows.map(r=>[r.game,r.quotes,r.reason]),[['BKN @ DET',1,null],['PHI @ ORL',0,'no quotes published for this game'],
    ['GS @ MEM',0,'game started or finished']]);
  assert.equal(rows[0].markets.Points,1);
});

test('an empty parlay pool caused only by old quotes says so instead of blaming filters',async()=>{
  const {staleQuoteNotice}=await import('../site/parlay-ui.mjs');
  const t=Date.parse('2026-12-14T18:30:00Z');
  const leg=(min,checks)=>({capturedAt:new Date(t-min*60000).toISOString(),checks});
  const old={screened:[leg(154,{'Quote freshness':'Quote expired'}),leg(160,{'Quote freshness':'Quote expired'})]};
  assert.match(staleQuoteNotice(old,t),/newest published prices are 2 h 34 min old.*your filters are not the cause/);
  assert.equal(staleQuoteNotice({screened:[leg(154,{'Quote freshness':'x'}),leg(5,{'Hit rate':'low'})]},t),null);
  assert.equal(staleQuoteNotice({screened:[]},t),null);
});

test('a later day whose prices were never posted is not stale, but today’s missing feed still is',()=>{
  const m=assessFreshness({updated:ago(1),feeds:{
    'odds-nba-2026-12-15.json':{retrievedAt:null,status:'missing'},      // tomorrow: not posted yet
    'odds-nhl-2026-12-14.json':{retrievedAt:null,status:'missing'}}},now); // today: a real failure
  assert.deepEqual(m.stale.map(s=>s.feed),['odds-nhl-2026-12-14.json']);
});
