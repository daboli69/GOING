import test from 'node:test';
import assert from 'node:assert/strict';
import {evidenceLevel,ROUTE_TOOLS,OWN_RECORD,evidenceBadge} from '../site/evidence.mjs';
import {routeRecord,evidenceFor} from '../scripts/evidence.mjs';
import {routes} from '../site/config.mjs';

test('evidence levels follow the four-step scale', ()=>{
  assert.equal(evidenceLevel({graded:0}),null);
  assert.equal(evidenceLevel({graded:200,priced:0}).level,1,'graded but unpriced: win rate only');
  assert.equal(evidenceLevel({graded:200,priced:200,games:100,edge:.01,t:1.2}).level,2);
  assert.match(evidenceLevel({graded:200,priced:200,games:100,edge:-.03,t:-5}).detail,/behind the price/);
  assert.equal(evidenceLevel({graded:400,priced:400,games:200,edge:.03,t:3.4}).level,3);
  assert.equal(evidenceLevel({graded:400,priced:400,games:200,edge:.03,t:3.4,clv:{mean:.01,low:.002},forward:true}).level,4);
  assert.equal(evidenceLevel({graded:400,priced:400,games:200,edge:.03,t:3.4,clv:{mean:.01,low:-.002},forward:true}).level,3,'closing value must be clearly positive');
});

test('every mapped route is a real page; only recommended picks count', ()=>{
  const keys=new Set(routes.map(r=>r.sport+':'+r.id));
  for(const k of [...Object.keys(ROUTE_TOOLS),...OWN_RECORD])assert.ok(keys.has(k),'no page '+k);
  const picks=[...Array(60)].map((_,i)=>({k:'p'+i,game:'g'+i,result:i%5===4?'lost':'won',odds:'+100',provider:'DraftKings',tools:{'nba-props':{prob:.6,lean:i<40}}}));
  const r=routeRecord(picks,['nba-props']);
  assert.equal(r.priced,40,'leaned-against lines are left out');
  assert.equal(evidenceFor(picks)['nba:nba-props'].level,3,'32 of 40 even-money picks won, one per game: t well above 3');
  assert.match(evidenceBadge({sport:'nba',id:'nba-props'},{routes:evidenceFor(picks)}),/Evidence 3 of 4/);
  assert.match(evidenceBadge({sport:'nba',id:'nba-jackpot'},{}),/not on the scale yet/);
  assert.equal(evidenceBadge({sport:'nba',id:'league'},{}),'','stats pages make no picks');
});
