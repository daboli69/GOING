import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {current as S} from '../site/ui.mjs';
import {tested,winnerCell,winnerMetric,winnerOf,winnerPanel,winnerParts,winnerRecord,winnerSide} from '../site/nba-winners-view.mjs';

S.route={sport:'nba'};
const g={h:'DET',a:'NO',p:.7978,margin:10.2,parts:{teams:.81,players:.8,market:.78}}, file={games:{1:g}};
const text=html=>JSON.stringify(html).replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
test('a forecast is shown only for the same two teams',()=>{
  assert.equal(winnerOf(file,{id:1,h:'DET',a:'NO'}),g);
  assert.equal(winnerOf(file,{id:1,h:'NO',a:'DET'}),null);
  assert.equal(winnerOf(null,{id:1}),null);
  assert.deepEqual(winnerSide({...g,p:.25}),['NO',.75]);
});
test('the pick, its parts and the record read plainly, with and without results',()=>{
  assert.match(text(winnerCell(g)),/DET (79\.8|80)%/);assert.match(text(winnerCell(null)),/—/);
  assert.match(text(winnerMetric(g)),/By 10\.2/);assert.deepEqual(winnerMetric(null),[]);
  assert.match(text(winnerParts(g)),/Teams.*Players.*Market Memory/);assert.equal(winnerParts(null),'');
  assert.match(text(winnerRecord(null)),/First results Dec 31/);
  const all={won:4,games:6,logLoss:.6}, live=winnerPanel({record:{all,teams:all,players:all,market:all,favorite:{won:5,games:6}}});
  assert.match(text(live),/4 \(66\.7%\)/);assert.match(text(winnerPanel(null)),/live record starts/);
  for(const html of [live,winnerPanel(null)])assert.doesNotMatch(html,/undefined|NaN/);
});
test('the test numbers on the page are the ones in the research notes',async()=>{
  const notes=await readFile(new URL('../research/nba-winner/judged.txt',import.meta.url),'utf8');
  const held=notes.slice(notes.indexOf('HELD BACK'),notes.indexOf('\n2025:')), same=notes.slice(notes.indexOf('SIX-MODEL GAMES'));
  const pick=(part,n)=>{const m=part.match(new RegExp(`\\n  ${n} +picked ([\\d.]+)%  LL ([\\d.]+)`));return [+m[1],+m[2]];};
  const same3=(list,name,[won,loss])=>{const [,w,l]=list.find(r=>r[0]===name);assert.ok(Math.abs(w*100-won)<.06&&Math.abs(l-loss)<.0006,name);};
  for(const [name,n] of [['GOING pick','AVG'],['Players alone','B'],['Market Memory alone','C'],['Teams alone','A']])same3(tested.rows,name,pick(held,n));
  for(const [name,n] of [['Betting favorite','fav'],['GOING pick','AVG'],['Six models','SIX']])same3(tested.same.rows,name,pick(same,n));
});
