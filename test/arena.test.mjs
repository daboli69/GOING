import {test} from 'node:test';
import assert from 'node:assert/strict';
import {arena,slateRows} from '../site/arena.mjs';
const day='2026-12-13',g={id:'101',iso:'2026-12-14T01:00:00Z',a:'BOS',h:'NY'};
test('homepage uses Eastern schedules with distinct league ids and no duplicate games',()=>{
  const feeds={nbaGames:[g,g,{...g,id:'tomorrow',iso:'2026-12-14T05:00Z'}],nhlGames:[g],
    nflGames:[{id:'2026_14_TB_BAL',date:day,time:'13:00',a:'TB',h:'BAL'}]};
  const rows=slateRows(feeds,day);
  assert.deepEqual(rows.map(x=>x.key),['nfl-2026_14_TB_BAL','nba-101','nhl-101']);
  assert.equal(new Date(rows[0].start).toISOString(),'2026-12-13T18:00:00.000Z');
});
test('missing or malformed schedule data leaves the other leagues usable',()=>{
  assert.equal(arena({nbaGames:[null,{...g,h:g.a},{...g,iso:'invalid'}]},day),'');
  const html=arena({nflGames:{},nbaGames:[{...g,venue:'A & B'}]},day);
  assert.match(html,/matchup-keys.html\?game=101/);
  assert.match(html,/A &amp; B/);
  assert.match(html,/aria-label="Next game" disabled/);
});
import {startLabel} from '../site/arena.mjs';
test('home countdown reports scheduled time after kickoff and links to the matching map',()=>{
  assert.equal(startLabel(3660000,0),'Starts in 1h 1m');
  assert.equal(startLabel(5000,0),'Starts in 1m');
  assert.equal(startLabel(0,0),'Scheduled start · ET');
  const html=arena({nflGames:[{id:'2026_14_TB_BAL',date:day,time:'13:00',a:'TB',h:'BAL'}]},day);
  assert.match(html,/long\/game-previews.html\?game=2026_14_TB_BAL&amp;view=map/);
});
