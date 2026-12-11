import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {emptyState,updateState,teamMu,teamSkaters,skaterShots,splitByMoneyline,winChance,eloChance,gameMembers,goalieSaves,poissonAtLeast,nbAtLeast,blendChance,blendKey,kalshiMid,nhlFit} from '../site/nhl-model.mjs';
import {goalRecord,clustered,promoRecord,ensembleRecord} from '../site/goal-forward.mjs';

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
  assert.equal(st.goalies[3].sv,3);assert.equal(st.league.gf.length,2);assert.equal(st.players[1].sog,5);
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
  assert.equal(r.tests.betting.n,2); // 30% vs 25% ask, and 25% vs 20% ask; each pays a 2-cent Kalshi fee
  assert.ok(Math.abs(r.tests.betting.mean-((1/.27-1)-1)/2)<1e-12);
  assert.equal(r.tests.clv.n,2);
  assert.equal(r.tests.calibration,'Collecting');
  const c=clustered([{game:'a',v:1},{game:'a',v:1},{game:'b',v:-1}],x=>x.v);
  assert.ok(Math.abs(c.mean-1/3)<1e-12&&c.low<=c.mean&&c.high>=c.mean);
});

test('shots on goal: seed gives sensible expectations and season codes stay exact',()=>{
  const st=structuredClone(seed);
  const ids=Object.entries(st.players).filter(([,p])=>p.team==='EDM'&&p.n>40).sort((a,b)=>b[1].ewEv-a[1].ewEv).slice(0,18).map(([id])=>id);
  const shots=ids.map(id=>skaterShots(st,id,'EDM','CGY',true));
  assert.ok(shots.every(x=>x>.3&&x<5),shots.join());
  const total=shots.reduce((s,x)=>s+x,0);
  assert.ok(total>22&&total<40,String(total));
  assert.ok(Object.values(st.players).every(p=>p.season%10000===Math.floor(p.season/10000)+1),'season codes rounded');
  // Hat-trick curve: wider than Poisson.
  assert.ok(nbAtLeast(.5,3,nhlFit.hatNb)>poissonAtLeast(.5,3));
});

test('moneyline split keeps the game total and matches the win chance',()=>{
  const [a,b]=splitByMoneyline(3,3,.6);
  assert.ok(Math.abs(a+b-6)<1e-9);assert.ok(a>b);
  assert.ok(Math.abs(winChance(a,b)-.6)<1e-6);
  assert.ok(Math.abs(winChance(3,3)-.5)<1e-9);
  assert.deepEqual(splitByMoneyline(3,2.5,null),[3,2.5]);
});

test('promo record grades Icebreaker, Hat Trick and Crease from the day snapshot',()=>{
  const archive={opening:{g1:['2026-12-11','A','B',[['A',1,300],['B',2,900]]],g2:['2026-12-11','C','D',[['D',4,120]]]},
    logs:{1:[['g1','2026-12-11','A','B','away',1000,3,0,4,null,null,0,0]],2:[['g1','2026-12-11','B','A','home',1000,1,0,2,null,null,0,0]],
      4:[['g2','2026-12-11','D','C','home',1000,1,0,2,null,null,0,0]],9:[['g1','2026-12-11','A','B','away',3600,0,0,0,30,32,1,0]],
      8:[['g2','2026-12-11','C','D','away',3600,0,0,0,25,27,1,0]]}};
  const day={games:['g1','g2'],ice:{1:[.3,.4],2:[.2,.3],4:[.5,.3]},hat:{1:[.6,.02],2:[.4,.01],4:[.5,.015]},crease:{9:[28,.7],8:[24,.3]}};
  const r=promoRecord({days:{'2026-12-11':day,'2026-12-09':day}},archive,{start:'2026-12-10'});
  assert.equal(r.ice.days,1);assert.equal(r.ice.top10,1);
  assert.ok(Math.abs(r.ice.mean-(Math.log(.5)-Math.log(.3)))<1e-9);
  assert.equal(r.hat.n,3);assert.equal(r.hat.actual,1);assert.ok(Math.abs(r.hat.expected-.045)<1e-9);
  assert.equal(r.crease.days,1);assert.ok(Math.abs(r.crease.mean-(Math.log(.7)-Math.log(.5)))<1e-9);
  assert.equal(r.ice.status,'Collecting');
});

test('Elo updates from goalie decisions, with overtime results counting half',()=>{
  const day=(date,gid,hw,ot)=>({date,sum:[{playerId:1,gameId:gid,positionCode:'C',teamAbbrev:'AAA',opponentTeamAbbrev:'BBB',skaterFullName:'A',goals:hw?3:1,assists:0,ppGoals:0,ppPoints:0,shots:3,timeOnIcePerGame:1000},
      {playerId:2,gameId:gid,positionCode:'C',teamAbbrev:'BBB',opponentTeamAbbrev:'AAA',skaterFullName:'B',goals:hw?1:3,assists:0,ppGoals:0,ppPoints:0,shots:3,timeOnIcePerGame:1000}],toi:[],
    goal:[{playerId:8,gameId:gid,teamAbbrev:'AAA',homeRoad:'H',wins:hw?1:0,otLosses:!hw&&ot?1:0,gamesStarted:1,shotsAgainst:20,saves:19},
      {playerId:9,gameId:gid,teamAbbrev:'BBB',homeRoad:'R',wins:hw?0:1,otLosses:hw&&ot?1:0,gamesStarted:1,shotsAgainst:20,saves:19}]});
  const a=emptyState();updateState(a,day('2026-10-10',1,true,false),20262027);
  const b=emptyState();updateState(b,day('2026-10-10',1,true,true),20262027);
  assert.ok(a.elo.r.AAA>1500&&a.elo.r.BBB<1500);
  assert.ok(Math.abs((a.elo.r.AAA-1500)-2*(b.elo.r.AAA-1500))<1e-9);
  assert.equal(a.last.AAA,'2026-10-10');
  const m=gameMembers(a,'AAA','BBB','2026-10-12');
  assert.equal(m.restHome,2);assert.ok(m.elo>.5&&m.ensemble>0&&m.ensemble<1);
  assert.ok(Math.abs(eloChance(emptyState(),'X','Y')-1/(1+10**(-35/400)))<1e-12);
});

test('seed carries Elo for every team and sensible ensemble chances',()=>{
  const st=structuredClone(seed);
  assert.ok(Object.keys(st.elo.r).length>=32);
  const m=gameMembers(st,'TOR','MTL','2026-12-10');
  assert.ok(m.ensemble>.3&&m.ensemble<.75,String(m.ensemble));
});

test('ensemble record grades the last pregame capture against final scores',()=>{
  const archive={schedule:{AAA:[{id:'1',sa:2,sh:3,status:'OFF'},{id:'2',sa:4,sh:1,status:'OFF'}]}};
  const log={games:{1:{date:'2026-12-11',ensemble:.6,market:.55,am:'+120',hm:'-140'},2:{date:'2026-12-11',ensemble:.5,market:.52,am:'+130',hm:'-150'},
    3:{date:'2026-12-11',ensemble:.5,market:.5,am:'+100',hm:'-110'}}};
  const r=ensembleRecord(log,archive,{start:'2026-12-10'});
  assert.equal(r.games.n,2);assert.equal(r.games.actual,.5);
  // Game 2 only: away 50% against +130 (43.5%) is 3+ points over; the away team won, returning 1.3 units.
  assert.equal(r.tests.betting.n,1);assert.ok(Math.abs(r.tests.betting.mean-1.3)<1e-9);
  assert.equal(r.tests.accuracy,'Collecting');
});
