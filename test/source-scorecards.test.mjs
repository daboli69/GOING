import test from 'node:test';
import assert from 'node:assert/strict';
import {scorecardsSection,marketRows} from '../site/source-scorecards-view.mjs';

const sc={generated:'2026-12-16T12:00:00Z',method:'https://example.org/m',not_graded:{'no usable quote at the post':3},
  totals:{sources:2,posts:5,picks:6,on_kalshi:5,graded:3,settled:2,hits:1,hit_rate:.5,market_chance:.4,follow_5:.01,follow_5_n:3},
  markets:[{market:'NFL anytime TD',captured:3,on_kalshi:true,graded:2,settled:2,hits:1,hit_rate:.5,market_chance:.4,follow_5:.012,follow_5_n:2},
           {market:'NHL shots on goal',captured:1,on_kalshi:false,graded:0,settled:0,hits:0,hit_rate:null,market_chance:null,follow_5:null,follow_5_n:0}],
  sources:[{name:'Source A',kind:'model site',label:'not decidable yet (3 graded posts; about 200 needed)',captured:4,graded:3,settled:2,
    follow_1:{mean:.01,cs:null,n:3},follow_5:{mean:.02,cs:[.001,.04],n:60},follow_15:{mean:null,cs:null,n:0},fade_5:{mean:-.03,cs:null,n:3},
    placebo_follow_5:{mean:-.01,p95:.005},calibration:null,markets:[]},
    {name:'Source B',kind:'picks site',label:'worth fading',captured:2,graded:0,settled:0,markets:[]}]};

test('scorecards name sources by letter, never show picks, and show market rows', ()=>{
  const html=scorecardsSection(sc);
  assert.match(html,/2 outside sources, here called Source A to B/);
  assert.match(html,/NFL anytime TD/); assert.match(html,/no Kalshi market/);
  assert.match(html,/\+2\.0¢<br><small>\+0\.1¢ to \+4\.0¢/); assert.match(html,/good heat/);
  assert.match(html,/50% hit<br><small>1 of 2 · market said 40%/);
  assert.match(html,/badge bad/);
});
test('a chosen source shows its own markets; missing file shows a waiting note', ()=>{
  assert.equal(marketRows(sc.markets)[1][2],'<small>no Kalshi market</small>');
  assert.match(scorecardsSection(null),/next daily grading run/);
  assert.doesNotThrow(()=>scorecardsSection(sc,'Source B'));
});
