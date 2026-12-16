import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveNbaProps} from '../scripts/archive-fanatics-nba.mjs';

const q=(odds,checked,extra={})=>({game:1,iso:'2026-12-16T00:00Z',a:'A',h:'H',team:'A',player:'P One',market:'points',line:20,kind:'milestone',prices:{Yes:odds},checked,...extra});
test('the Fanatics NBA archive keeps one row per offer with each price change by minute',()=>{
  let rows=archiveNbaProps([],[q(150,'2026-12-15T12:00:30Z')]);
  rows=archiveNbaProps(rows,[q(150,'2026-12-15T12:15:00Z')]);
  rows=archiveNbaProps(rows,[q(140,'2026-12-15T12:30:00Z'),q(-110,'2026-12-15T12:30:00Z',{kind:'over_under',line:19.5,prices:{Over:-110,Under:-120}})]);
  assert.equal(rows.length,2);
  assert.deepEqual(rows[0].path.map(p=>p.slice(1)),[[150,null],[140,null]]);
  assert.deepEqual(rows[1].path[0].slice(1),[-110,-120]);
  assert.equal(archiveNbaProps([],[q(150,'2026-12-15T12:00Z',{market:'field_goals_made'})]).length,0);
});
