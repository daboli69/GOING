import test from 'node:test';
import assert from 'node:assert/strict';
import {dateAdd} from '../site/ui.mjs';
import {evaluateWhenReady,frozenForecast,marketPairs,newTrial,noVig,protocol,trialProgress,updateTrial} from '../scripts/nba-winner-shadow-core.mjs';

const tip='2026-12-02T23:00:00Z',early='2026-12-02T21:55:00Z',due='2026-12-02T22:00:00Z';
const playoff={id:'42',day:protocol.firstSlate,tip,home:'NY',away:'WAS',status:'pre',seasonType:2};
const listed={...playoff,id:'77',home:'NYK',status:'scheduled',season:2026};
const quote={game_id:77,id:100,vendor:'draftkings',updated_at:'2026-12-02T21:48:00Z',moneyline_home_odds:-150,moneyline_away_odds:130};
const archived={data:{generated_at:'2026-12-02T21:52:00Z',games:{42:{tipoff_utc:tip,away:'WSH',home:'NYK',
  has_forecast:true,headline:{saved_at:'2026-12-02T15:00:00Z',p_home:.66,model_version:'version',
    p_label:'six-model combined forecast, frozen settings'},
  models:protocol.members.map((name,i)=>({name,p_home:.60+i*.01}))}}},
  commit:'aabb',committedAt:'2026-12-02T21:54:00Z',observedAt:early};
const older={id:'older',away:'WSH',home:'NYK',hs:105,as:92,season:2025,tip:'2026-03-02T20:00:00Z',
  status:'final',seed:true,observedAt:'2026-12-01T22:00:00Z'};
const capture=(changes={})=>({espn:[playoff],bdl:[listed],forecast:archived,quotes:[{record:quote,observedAt:early}],
  history:[older],feedStatus:{odds:'ok',forecast:'ok'},observedAt:early,...changes});

test('only a timestamped original stack and a paired fresh quote enter a cutoff',()=>{
  assert.equal(frozenForecast(archived,playoff,due).equal,.625);
  assert.equal(frozenForecast({...archived,observedAt:'2026-12-02T22:00:01Z'},playoff,due),null);
  assert.equal(frozenForecast({...archived,committedAt:'2026-12-02T21:51:00Z'},playoff,due),null);
  const pair=(record=quote,observedAt=early)=>({record,observedAt});
  assert.equal(marketPairs([pair()],listed,due)[0].pHome,noVig(-150,130));
  assert.deepEqual(marketPairs([pair({...quote,moneyline_home_odds:null}),
    pair({...quote,moneyline_away_odds:null,vendor:'fanatics'})],listed,due),[]);
  assert.deepEqual(marketPairs([pair({...quote,updated_at:'2026-12-02T20:25:00Z'})],listed,due),[]);
  assert.deepEqual(marketPairs([pair(quote,'2026-12-02T22:00:01Z')],listed,due),[]);
  assert.deepEqual(marketPairs([pair(),pair({...quote,moneyline_home_odds:-161})],listed,due),[]);
});

test('seals the pregame snapshot before looking at finals and requires both settlement feeds to agree',()=>{
  const state=newTrial();
  updateTrial(state,capture());
  assert.equal(state.frozen['42'],undefined);
  const after='2026-12-02T22:04:00Z';
  updateTrial(state,capture({observedAt:after,forecast:{...archived,observedAt:after},
    quotes:[{record:{...quote,moneyline_home_odds:-200},observedAt:after}]}));
  const original=structuredClone(state.frozen['42']);
  assert.deepEqual(original.missing,[]);
  assert.equal(original.forecast.savedAt,'2026-12-02T15:00:00Z');
  assert.equal(original.quotes[0].home,-150);
  assert.ok(original.elo.pHome>.50);
  assert.equal(state.settlements['42'],undefined);
  const now='2026-12-03T02:00:00Z';
  const final={...playoff,as:99,hs:103,status:'final',observedAt:now};
  const independent={...listed,as:100,hs:103,status:'final',observedAt:now};
  updateTrial(state,capture({observedAt:now,espn:[final],bdl:[independent]}));
  assert.equal(state.settlements['42'],undefined);
  updateTrial(state,capture({observedAt:now,espn:[final],bdl:[{...independent,as:99}]}));
  assert.equal(state.settlements['42'].status,'agreed_final');
  assert.equal(state.settlements['42'].homeWin,1);
  assert.deepEqual(state.frozen['42'],original);
});

test('a late first observation and a lost price feed leave a frozen coverage record',()=>{
  const state=newTrial();
  updateTrial(state,capture({observedAt:'2026-12-02T22:10:00Z',
    feedStatus:{odds:'unavailable',forecast:'ok'}}));
  const first=structuredClone(state.frozen['42']);
  assert.ok(first.missing.includes('schedule_first_seen_after_cutoff'));
  assert.ok(first.missing.includes('market_feed_unavailable'));
  updateTrial(state,capture({observedAt:'2026-12-02T22:15:00Z'}));
  assert.deepEqual(state.frozen['42'],first);
  assert.equal(trialProgress(state).matched,0);
});

test('rescheduling invalidates a sealed game without rewriting its original cutoff',()=>{
  const state=newTrial();
  updateTrial(state,capture());
  updateTrial(state,capture({observedAt:'2026-12-02T22:10:00Z'}));
  const moved={...playoff,tip:'2026-12-03T00:00:00Z'};
  updateTrial(state,capture({observedAt:'2026-12-02T22:15:00Z',espn:[moved]}));
  assert.equal(state.schedules['42'].length,2);
  assert.equal(state.frozen['42'].schedule.tip,tip);
  assert.equal(state.settlements['42'].status,'excluded_schedule_changed');
});

test('the score stays locked until 200 games across 30 fully observed slates',()=>{
  const state=newTrial(), days=[];
  for(let i=0;i<31;i++){
    const day=dateAdd(protocol.firstSlate,i);
    days.push(day);
    for(let j=0;j<7;j++){
      const id=i+'-'+j;
      state.schedules[id]=[{day,id,tip:day+'T23:00:00Z'}];
      state.frozen[id]={missing:[],forecast:{stack:.75,equal:.60},quotes:[{pHome:.53}],elo:{pHome:.55}};
      state.settlements[id]={homeWin:(i+j)%2,status:'agreed_final'};
    }
  }
  state.polls=[{confirmedSlates:days.slice(0,29)}];
  assert.equal(evaluateWhenReady(state,early),null);
  state.polls[0].confirmedSlates=days;
  const last='29-6', settlement=state.settlements[last];
  delete state.settlements[last];
  assert.equal(evaluateWhenReady(state,early),null);
  state.settlements[last]=settlement;
  const report=evaluateWhenReady(state,early);
  assert.equal(report.slates,30);
  assert.equal(report.games,210);
  assert.equal(report.rowIds.at(-1),last);
  assert.ok(report.metrics.equal.brier.delta<0);
  state.report=report;
  assert.equal(evaluateWhenReady(state,'2027-02-02T00:00:00Z'),report);
});
