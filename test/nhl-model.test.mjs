import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyState,updateState,teamMu,teamSkaters,goalieSaves,poissonAtLeast,nbAtLeast,blendChance,blendKey,kalshiMid,nhlFit} from '../site/nhl-model.mjs';
import {goalRecord,clustered} from '../site/goal-forward.mjs';

const seed=JSON.parse(readFileSync(new URL('../scripts/data/nhl-model-seed.json',import.meta.url)));

test('tails: Poisson and negative binomial',()=>{
  assert.ok(Math.abs(poissonAtLeast(.2,1)-(1-Math.exp(-.2)))<1e-12);
  assert.ok(Math.abs(poissonAtLeast(2,3)-(1-Math.exp(-2)*(1+2+2)))<1e-12);
  assert.ok(Math.abs(nbAtLeast(25,26,1e7)-poissonAtLeast(25,26))<1e-4);
  // The negative binomial is wider: more mass far above the mean than Poisson.
  assert.ok(nbAtLeast(25,33)>poissonAtLeast(25,33));
  assert.equal(poissonAtLeast(1,0),1);
});

test('seed state gives sensible team and goalie expectations',()=>{
  const st=structuredClone(seed);
  for(const [a,h] of [['TOR','MTL'],['EDM','CGY'],['SJS','VGK']]){
    const mu=teamMu(st,h,a,true);
    assert.ok(mu>2&&mu<4.5,`${h} ${mu}`);
  }
  const goalie=Object.entries(st.goalies).find(([,g])=>g.n>20)[0];
  const sv=goalieSaves(st,goalie,'TOR','MTL',true);
  assert.ok(sv>18&&sv<32,String(sv));
});

test('skater goals are scaled to the team expectation',()=>{
  const st=structuredClone(seed);
  const ids=Object.entries(st.players).filter(([,p])=>p.team==='EDM').sort((a,b)=>b[1].ewEv-a[1].ewEv).slice(0,18).map(([id])=>id);
  const {mu,players}=teamSkaters(st,ids,'EDM','CGY',true);
  const sum=[...players.values()].reduce((s,p)=>s+p.goals,0);
  assert.ok(Math.abs(sum-mu)<1e-9);
  const top=[...players.values()].sort((a,b)=>b.goals-a.goals)[0];
  assert.ok(top.goals>.3&&top.goals<.9,String(top.goals));
  assert.ok([...players.values()].every(p=>p.assists>0));
});

test('state update counts games for players, teams and goalies',()=>{
  const st=emptyState();
  const day={date:'2026-10-10',
    sum:[{playerId:1,gameId:9,positionCode:'C',teamAbbrev:'AAA',opponentTeamAbbrev:'BBB',skaterFullName:'A',goals:2,assists:1,ppGoals:1,ppPoints:1,shots:5,timeOnIcePerGame:1200},
      {playerId:2,gameId:9,positionCode:'D',teamAbbrev:'BBB',opponentTeamAbbrev:'AAA',skaterFullName:'B',goals:1,assists:0,ppGoals:0,ppPoints:0,shots:3,timeOnIcePerGame:1300}],
    toi:[{playerId:1,gameId:9,evTimeOnIce:900,ppTimeOnIce:240},{playerId:2,gameId:9,evTimeOnIce:1100,ppTimeOnIce:0}],
    goal:[{playerId:3,gameId:9,teamAbbrev:'BBB',goalieFullName:'G',gamesStarted:1,shotsAgainst:5,saves:3}]};
  updateState(st,day,20262027);
  assert.equal(st.players[1].n,1);assert.equal(st.players[1].ewEv,15);assert.equal(st.players[1].ewPp,4);
  assert.equal(st.teams.AAA.gf,2);assert.equal(st.teams.AAA.ga,1);assert.equal(st.teams.BBB.sf,3);
  assert.equal(st.goalies[3].sv,3);assert.equal(st.league.gf.length,2);
  assert.equal(st.league.sa.length,0); // under 10 shots against: not a full start for the league level
});

test('market blend and Kalshi midpoint',()=>{
  assert.equal(blendKey('Anytime Goals',.5),'goal');assert.equal(blendKey('Points',1.5),'pts2');assert.equal(blendKey('Saves',25.5),'sv');
  assert.ok(Math.abs(kalshiMid(.2,.82)-.19)<1e-12);
  assert.ok(Math.abs(kalshiMid(.2,null)-.188)<1e-12);
  assert.equal(blendChance('goal',.3,null),.3);
  const p=blendChance('goal',.2,.2);
  assert.ok(p>.15&&p<.25);
  // The blend moves toward the model when the model and the price disagree.
  assert.ok(blendChance('goal',.3,.2)>blendChance('goal',.2,.2));
  assert.deepEqual(Object.keys(nhlFit.blend).sort(),['ast','first','goal','goal2','pts','pts2','sv']);
});

test('GOING GOAL forward tests grade only priced legs from the start date',()=>{
  const pick=(date,game,prob,odds,result,first)=>({sport:'nhl',kind:'prop',date,game,market:'Anytime Goals',side:'Over',provider:'Kalshi',
    odds,result,tools:{'nhl-goals':{prob}},first});
  const picks=[pick('2026-12-01','g0',.3,'+300','won'),pick('2026-12-11','g1',.3,'+300','won',{odds:'+350',prob:.3}),
    pick('2026-12-11','g1',.1,'+400','lost'),pick('2026-12-12','g2',.25,'+400','lost',{odds:'+400',prob:.25}),
    {...pick('2026-12-12','g2',.25,'+400','lost'),provider:'DraftKings'},{...pick('2026-12-12','g3',.25,'+400','void')}];
  const r=goalRecord(picks);
  assert.equal(r.legs.n,3);assert.equal(r.before.n,1);
  assert.equal(r.tests.betting.n,2); // 30% vs 25% ask, and 25% vs 20% ask
  assert.ok(Math.abs(r.tests.betting.mean-(3-1)/2)<1e-12);
  assert.equal(r.tests.clv.n,2);
  assert.equal(r.tests.calibration,'Collecting');
  const c=clustered([{game:'a',v:1},{game:'a',v:1},{game:'b',v:-1}],x=>x.v);
  assert.ok(Math.abs(c.mean-1/3)<1e-12&&c.low<=c.mean&&c.high>=c.mean);
});
