import test from 'node:test';
import assert from 'node:assert/strict';
import {dayFromBoxscores,setShares} from '../scripts/nhl-model-data.mjs';

const box={awayTeam:{abbrev:'BOS',score:2},homeTeam:{abbrev:'NJD',score:3},gameOutcome:{lastPeriodType:'OT'},
  playerByGameStats:{awayTeam:{forwards:[{playerId:1,name:{default:'J. Peterka'},position:'R',goals:1,assists:0,powerPlayGoals:1,sog:3,toi:'17:37'}],defense:[],
    goalies:[{playerId:10,name:{default:'J. Swayman'},toi:'59:00',starter:true,shotsAgainst:30,saves:27},{playerId:11,name:{default:'Backup'},toi:'00:00',starter:false,shotsAgainst:0,saves:0}]},
  homeTeam:{forwards:[{playerId:2,name:{default:'J. Hughes'},position:'C',goals:2,assists:1,powerPlayGoals:0,sog:5,toi:'20:00'}],defense:[],
    goalies:[{playerId:20,name:{default:'J. Markstrom'},toi:'60:00',starter:true,shotsAgainst:28,saves:26}]}}};
const fetchJson=async url=>url.includes('/score/')?{games:[{id:99,gameType:2,gameState:'OFF'},{id:100,gameType:2,gameState:'FUT'}]}:box;

test('NHL web API box scores become the stats-API rows the GOAL model reads',async()=>{
  setShares({players:{1:{ewEv:900,ewPp:100}}});
  const day=await dayFromBoxscores('2026-12-19',fetchJson);
  assert.equal(day.sum.length,2);assert.equal(day.goal.length,3-1);                // the unused backup goalie is dropped; the unplayed game is skipped
  const p=day.sum.find(r=>r.playerId===1);
  assert.equal(p.teamAbbrev,'BOS');assert.equal(p.opponentTeamAbbrev,'NJD');assert.equal(p.goals,1);assert.equal(p.shots,3);assert.equal(p.timeOnIcePerGame,17*60+37);
  const t=day.toi.find(r=>r.playerId===1);
  assert.ok(Math.abs(t.ppTimeOnIce-(17*60+37)*.1)<1e-9&&Math.abs(t.evTimeOnIce+t.ppTimeOnIce-(17*60+37))<1e-9);   // split by his own power-play share
  assert.equal(day.toi.find(r=>r.playerId===2).ppTimeOnIce,(20*60)*.1);                                              // unknown player: 10%
  // NJD won in overtime: its goalie has the win, BOS's goalie the overtime loss
  const home=day.goal.find(r=>r.playerId===20),away=day.goal.find(r=>r.playerId===10);
  assert.equal(home.wins,1);assert.equal(home.homeRoad,'H');assert.equal(away.wins,0);assert.equal(away.otLosses,1);assert.equal(away.gamesStarted,1);
});
