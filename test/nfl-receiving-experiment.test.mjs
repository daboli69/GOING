import test from 'node:test';
import assert from 'node:assert/strict';
import {frozenReceiving,receivingHistory,pregameReceiving,fitReceiving,predictReceiving,
  contextFlags,verifiedReceivingResult} from '../scripts/nfl-receiving-experiment.mjs';
import {evidence} from '../scripts/audit-nfl-receiving.mjs';

const matchup={id:'2026_12_CAR_TB',date:'2026-11-30',time:'20:15',a:'CAR',h:'TB',week:12};
const leg={date:matchup.date,game:matchup.id,tip:'2026-12-01T01:15:00.000Z',player:'one',name:'Alex Able',pos:'WR',
  team:'TB',provider:'Kalshi',alternate:false,stat:'Receiving',side:'Over',line:24.5,chance:.55,
  capturedAt:'2026-11-30T23:42:00Z',observedAt:'2026-11-30T23:44:00Z',decision:'Rejected',k:'one'};

test('freeze is pre-kickoff, insensitive to results, one line per player-game, with an eligible side preferred on ties',()=>{
  const later={...leg,k:'new-over',line:26.5};
  const preferred={...later,k:'new-under',side:'Under',decision:'Eligible'};
  const old={...leg,k:'old',observedAt:'2026-11-30T23:43:00Z',decision:'Selected',result:'won'};
  const wrongTime={...preferred,observedAt:leg.tip,k:'after'};
  const nextGameTime={...preferred,tip:'2026-12-01T01:16:00.000Z',k:'wrong-fixture'};
  const stale={...preferred,capturedAt:'2026-11-29T20:00:00Z',k:'old-quote'};
  const bad=[wrongTime,nextGameTime,stale,{...preferred,alternate:true,k:'alternate'}];
  const pool=frozenReceiving([preferred,...bad,later,old],[matchup]);
  assert.equal(pool.length,1);
  assert.equal(pool[0].k,'new-under');
  assert.equal(pool[0].line,26.5);
});

test('prior target and air-yard windows count missed passes and verified zero-target appearances, excluding sacks and later games',()=>{
  const games=Array.from({length:7},(_,i)=>({...matchup,id:'2026_0'+i+'_CAR_TB',date:'2026-11-'+String(15+i).padStart(2,'0'),
    sa:14,sh:20}));
  const recent={...matchup,id:'2026_11_CAR_TB',date:'2026-11-29',sa:14,sh:20};
  const play=(player,air,{sack=0,complete=0}={})=>{
    const p=Array(29).fill(null);
    Object.assign(p,{0:'TB',1:'pass',11:player,13:air,15:complete,28:sack});
    return p;
  };
  const data={events:Object.fromEntries([...games,recent].map((g,i)=>[g.id,[
    play('other',5),play('one',100,{sack:1}),
    ...(i===0?[]:i<4?[play('one',-3)]:[play('one',12),play('one',9,{complete:1})])
  ]]))};
  const extra={snaps:Object.fromEntries([...games,recent].map(g=>[g.id,{TB:[['Alex Able','WR',.8]]}]))};
  const fit=pregameReceiving(leg,receivingHistory([...games,recent],data,extra));
  assert.deepEqual(fit.recentGames,games.slice(-3).map(g=>g.id));
  assert.deepEqual(fit.earlierGames,games.slice(0,-3).map(g=>g.id));
  assert.equal(fit.recent.share,2/3);
  assert.equal(fit.earlier.share,3/7);
  assert.equal(fit.recent.air,21);
  assert.equal(fit.earlier.air,-2.25);
  assert.equal(pregameReceiving({...leg,side:'Under'},receivingHistory(games,data,extra)).air,-fit.air);
  data.events[games[1].id][2][13]=null;
  assert.equal(pregameReceiving(leg,receivingHistory(games,data,extra)),null);
});

test('regularization can reject an unsupported signal exactly and fit a positive signal independently',()=>{
  const observations=Array.from({length:12},(_,i)=>({...leg,chance:.5,result:i%2?'won':'lost',
    signals:{targets:i%2?1:-1,air:i%2?-1:1}}));
  const beta={targets:fitReceiving(observations,'targets'),air:fitReceiving(observations,'air')};
  assert.ok(beta.targets>0&&beta.targets<=.25);
  assert.equal(beta.air,0);
  const probabilities=predictReceiving(observations[1],beta);
  assert.ok(probabilities.targets>.5);
  assert.equal(probabilities.air,.5);
});

test('grades require matching official values and role-change groups use frozen pregame evidence',()=>{
  const scored={...leg,result:'won',value:27,graded:'2026-12-01T05:00:00Z',resultSource:'ESPN final box score'};
  assert.equal(verifiedReceivingResult(scored),true);
  assert.equal(verifiedReceivingResult({...scored,graded:leg.observedAt}),false);
  assert.equal(verifiedReceivingResult({...scored,value:3}),false);
  assert.deepEqual(contextFlags({...leg,context:{qbOut:'QB One',absences:[{name:'QB One'}]}}),{quarterback:true,teammate:false});
  assert.deepEqual(contextFlags({...leg,context:{workload:{absences:['Another receiver']}}}),{quarterback:false,teammate:true});
  assert.equal(evidence([{...scored,week:12,prediction:{base:.55,targets:.56,air:.55}}]).paired.targets.date.interval,null);
});
