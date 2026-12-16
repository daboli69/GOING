import test from 'node:test';
import assert from 'node:assert/strict';
import {adjustedMean,blend,criteria,estimatedFanaticsDecimal,modeledLeg,schedule,studIds,teamGameDates,teamOuts} from '../site/nba-jackpot-players.mjs';
import {opportunityMeans} from '../site/nba-opportunity.mjs';
import {playersRecord} from '../site/jackpot-players-record.mjs';

const pl=(name,team,minutes,{p2a=.3,p3a=.2,fta=.15,oreb=.05,dreb=.2,ast=.15,games=20}={})=>({name,team,minutes,gamesThisSeason:games,
  perMinute:{p2a,p3a,fta,oreb,dreb,ast},makes:{p2:.52,p3:.36,ft:.8}});
const state={params:{nbSizeByMean:{pts:{c0:2,c1:0},reb:{c0:2,c1:0},ast:{c0:2,c1:0},tpm:{c0:2,c1:0}}},players:{
  1:pl('Star One','AAA',36,{p2a:.45,p3a:.25,fta:.25,ast:.2}),2:pl('Wing Two','AAA',30),3:pl('Big Three','AAA',28,{dreb:.35,oreb:.1}),
  4:pl('Bench Four','AAA',12),5:pl('Other Star','BBB',34,{p2a:.4,p3a:.2,fta:.2})}};

test('teammates listed out shift a player up by the measured effect; schedule comes from team game dates',()=>{
  const outs=teamOuts(state,'AAA',[{name:'Wing Two'}]);
  assert.equal(outs.minutes,30);assert.deepEqual(outs.players,['Wing Two']);
  assert.equal(teamOuts(state,'AAA',[{name:'Bench Four'}]).minutes,0,'only regulars (24+ projected minutes) count');
  const dates=teamGameDates({1:[['g1','2026-12-14','AAA'],['g2','2026-12-15','AAA']]});
  assert.deepEqual(schedule('AAA','2026-12-16',true,dates),{home:true,rest:1,b2b:true,rest3:false});
  const none={minutes:0,pts:0,reb:0,ast:0},sched={home:false,b2b:false,rest3:false};
  const base=adjustedMean(state.players[1],'pts',sched,none), more=adjustedMean(state.players[1],'pts',sched,outs);
  assert.ok(Math.abs(more/base-1.1364**(30/48)*.9979**(outs.pts/10))<1e-9);
});

test('studs are each team’s top two by usage plus anyone projected for 24+; criteria use role and opportunity',()=>{
  const ids=studIds(state);
  assert.ok(ids.has('1')&&ids.has('5'));assert.ok(!ids.has('4'));
  const c=criteria(state.players[1],'pts');assert.equal(c.met,true);assert.match(c.text,/shots in 36 min/);
  assert.equal(criteria(state.players[4],'pts').met,false);
});

test('the blend leans on the price and nudges toward the model; Kalshi legs count at an estimated Fanatics price',()=>{
  assert.ok(blend(.4,.6)>.4&&blend(.4,.6)<.45);
  assert.ok(Math.abs(blend(.5,.5)-.5)<.01);
  assert.ok(estimatedFanaticsDecimal(.35)<1/.35,'Fanatics pays less than fair');
  const leg={player:'1',stat:'Points',side:'Over',line:24.5,team:'AAA',date:'2026-12-16',context:{absences:[]}};
  const m=modeledLeg(leg,state,{teamDates:new Map(),homeTeam:'AAA'});
  assert.ok(m.chance>0&&m.chance<1);assert.equal(m.sched.home,true);
  assert.equal(modeledLeg({...leg,side:'Under'},state,{}),null);
});

test('the running record groups graded legs into studs, criteria and others with model and book log loss',()=>{
  const legs=[{date:'2026-12-17',player:'1',stat:'Points',side:'Over',line:20.5,price:'-150',provider:'Kalshi',result:'won'},
    {date:'2026-12-17',player:'4',stat:'Points',side:'Over',line:5.5,price:'-120',provider:'Kalshi',result:'lost'},
    {date:'2026-12-18',player:'1',stat:'Points',side:'Over',line:20.5,price:'-150',provider:'Kalshi',result:'won'}];
  const r=playersRecord(legs,new Map([['2026-12-17',state]]));
  assert.equal(r.studs.n,1);assert.equal(r.others.n,1);assert.equal(r.days,1);
  assert.ok(r.studs.model.logLoss>0&&r.studs.book.logLoss>0);
});
