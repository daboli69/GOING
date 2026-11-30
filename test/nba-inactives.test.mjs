import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNbaFinal} from '../scripts/nba-finals.mjs';
import {gradeNbaInactive,loadNbaInactives} from '../scripts/nba-inactives.mjs';

const game='401910037',nbaId='0022600288',tip='2026-11-24T00:00:00Z',now=Date.parse('2026-11-30T14:08:05Z');
const leg={game,provider:'DraftKings',team:'PHI',player:'3059318',name:'Joel Embiid',stat:'Points',side:'Over',line:20.5};
const schedule={gameId:nbaId,gameStatus:3,gameDateTimeUTC:tip,awayTeam:{teamTricode:'POR'},homeTeam:{teamTricode:'PHI'}};
const inactive={personId:203954,firstName:'Joel',familyName:'Embiid'};
const summary={gameId:nbaId,gameStatus:3,gameTimeUTC:tip,
  awayTeam:{teamTricode:'POR',score:128,players:[{name:'Damian Lillard'}],inactives:[]},
  homeTeam:{teamTricode:'PHI',score:111,players:[{name:'Tyrese Maxey'}],inactives:[inactive]}};
const espn={header:{id:game,competitions:[{id:game,date:tip,status:{type:{name:'STATUS_FINAL',completed:true}},competitors:[
  {homeAway:'away',team:{abbreviation:'POR'},score:'128'},{homeAway:'home',team:{abbreviation:'PHI'},score:'111'}]}]},
  boxscore:{players:[{statistics:[{labels:['PTS'],athletes:[{athlete:{id:'4395725'},stats:['14']}]}]}]}};
const box=parseNbaFinal(espn,game), finals=new Map([[game,box]]);
const source=(games,final)=>async url=>Response.json(url.endsWith('.json')?
  {leagueSchedule:{gameDates:[{games}]}}:{boxScoreSummary:final});

test('one verified official NBA fixture supplies the inactive grade for both sides of a missing player',async()=>{
  const calls=[], read=source([schedule],summary);
  const other={...leg,side:'Under'};
  const inactives=await loadNbaInactives([leg,other],finals,async url=>{calls.push(url);return read(url);});
  assert.equal(calls.length,2);
  assert.equal(box.tip,tip);
  for(const l of [leg,other]){
    assert.deepEqual(gradeNbaInactive(l,box,inactives,now),{...l,value:null,result:'void',
      graded:new Date(now).toISOString(),resultSource:'NBA official final · Inactive'});
  }
  for(const l of [{...leg,team:'POR'},{...leg,name:'Different Player'},{...leg,result:'won'},{...leg,provider:'Kalshi'},
    {...leg,player:'4395725'}]){
    assert.strictEqual(gradeNbaInactive(l,box,inactives,now),l);
  }
});

test('the inactive fallback leaves uncertain, conflicting, mismatched and unavailable results pending',async()=>{
  const cases=[
    source([schedule,schedule],summary),
    source([{...schedule,gameDateTimeUTC:'2026-11-25T00:00:00Z'}],summary),
    source([schedule],{...summary,gameId:'0022600999'}),
    source([schedule],{...summary,gameStatus:2}),
    source([schedule],{...summary,gameTimeUTC:'2026-11-24T01:00:00Z'}),
    source([schedule],{...summary,homeTeam:{...summary.homeTeam,score:112}}),
    source([schedule],{...summary,homeTeam:{...summary.homeTeam,players:[{name:'Joel Embiid'}]}}),
    source([schedule],{...summary,homeTeam:{...summary.homeTeam,inactives:[inactive,{...inactive,personId:123}]}}),
    async()=>new Response('',{status:503})
  ];
  for(const read of cases){
    const inactives=await loadNbaInactives([leg],finals,read);
    assert.strictEqual(gradeNbaInactive(leg,box,inactives,now),leg);
  }
  let requests=0;
  await loadNbaInactives([{...leg,provider:'Kalshi'}],finals,async()=>{requests++;return Response.json({});});
  assert.equal(requests,0);
});
