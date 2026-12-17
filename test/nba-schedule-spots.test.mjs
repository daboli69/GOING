import test from 'node:test';
import assert from 'node:assert/strict';
import {km,scheduleSpot,spotMultiplier,spotText,teamSchedules,travelEffects,ARENAS} from '../site/nba-schedule-spots.mjs';

const logs={1:[['g1','2026-12-13','BOS','MIA','home'],['g2','2026-12-15','BOS','DEN','away']],2:[['g2','2026-12-15','BOS','DEN','away']]};
test('schedule spot: back-to-back order, distance, time zones, altitude and 3 in 4 from the team’s logs',()=>{
  const sch=teamSchedules(logs);
  assert.equal(sch.get('BOS').length,2,'games de-duplicated across players');
  // Played at Denver last night, tonight at Phoenix: away then away, one zone west... Denver -7 to Phoenix -7: none.
  const s=scheduleSpot('BOS','2026-12-16',false,'PHX',sch);
  assert.equal(s.order,'AA');assert.equal(s.rest,1);assert.equal(s.east,0);assert.equal(s.west,0);
  assert.ok(s.km>800&&s.km<1000);assert.equal(s.threeInFour,true);assert.equal(s.altitude,false);
  const home=scheduleSpot('BOS','2026-12-16',true,'NY',sch);
  assert.equal(home.order,'AH');assert.equal(home.east,2);
  const atDen=scheduleSpot('BOS','2026-12-17',false,'DEN',sch);
  assert.equal(atDen.order,null);assert.equal(atDen.altitude,true);
  assert.match(spotText(s),/back-to-back, away then away · \d{3} km since last game · 3 games in 4 nights/);
});
test('travel multipliers apply to points and assists only',()=>{
  const s={order:'AA',km:0,east:0,west:0,altitude:false,threeInFour:false};
  assert.ok(Math.abs(spotMultiplier('ast',s)-travelEffects.ast.c*travelEffects.ast.AA)<1e-12);
  assert.equal(spotMultiplier('reb',s),1);assert.equal(spotMultiplier('tpm',s),1);
  assert.ok(Math.abs(km(ARENAS.BOS,ARENAS.LAL)-4170)<60);
});
