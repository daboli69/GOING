import test from 'node:test';
import assert from 'node:assert/strict';
import {trackerLink,screenNotes} from '../site/nba-parlays.mjs';
import {linkedQuote} from '../site/nba-parlay-tracker.mjs';
import {nbaLegEstimate} from '../site/nba-parlay-engine.mjs';
import {adjustedLegChance} from '../site/parlay-core.mjs';

const row={date:'2026-12-10',game:'401937113',player:'3133626',stat:'Points',side:'Over',line:7.5,
  provider:'DraftKings',price:'-102',odds:'-102',capturedAt:'2026-12-11T01:17:40.902Z',
  observedAt:'2026-12-11T01:18:00Z',tip:'2026-12-11T02:00Z',form:{season:{hits:15,n:23}}};
const query=new URL(trackerLink(row),'https://example.org').searchParams;
test('a tracker link refuses another offer or an observation outside the pregame window',()=>{
  for(const change of [{date:'2026-12-11'},{game:'other'},{player:'other'},{stat:'Assists'},{side:'Under'},
    {line:8.5},{provider:'Kalshi'},{odds:-103},{capturedAt:row.observedAt},{observedAt:row.tip},
    {observedAt:undefined},{observedAt:'2026-12-11T01:17:39Z'}]){
    const other={...row,...change};
    assert.equal(linkedQuote([other],query),null);
    assert.equal(linkedQuote([other,row],query),row);
  }
  assert.equal(linkedQuote([row],new URLSearchParams()),null);
});
test('the quote, smoothed season record and lineup reference remain distinct',()=>{
  const leg={...row,context:{lineup:{adjustment:.03}},reasons:['Teammate out · hit estimate +3.0 pp']};
  assert.equal(nbaLegEstimate(leg),nbaLegEstimate(row));
  assert.equal((nbaLegEstimate(leg)*100).toFixed(1),'49.2');
  assert.equal(adjustedLegChance(row),20/33);
  assert.match(screenNotes(leg)[0],/reference model only/);
  assert.match(leg.reasons[0],/hit estimate/);
});
