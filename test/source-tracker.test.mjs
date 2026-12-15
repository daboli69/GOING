import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCsv,picksFromCsv,gradePick,nbaLegIndex,summarize,evaluatePattern,sourceReport} from '../site/source-tracker-core.mjs';

test('CSV parsing handles quotes, commas and blank lines',()=>{
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\n\n1,2\r\n'),[['a','b'],['x, y','he said "hi"'],['1','2']]);
});

const legs=[
  {date:'2026-12-13',name:'Julius Randle',stat:'Assists',side:'Over',line:4.5,provider:'DraftKings',tip:'2026-12-13T20:00Z',price:'+106',path:[[29952669,'+106'],[29953180,'+103'],[29953300,'+200']],value:4},
  {date:'2026-12-13',name:'Julius Randle',stat:'Assists',side:'Under',line:4.5,provider:'DraftKings',tip:'2026-12-13T20:00Z',price:'-140',path:[[29953180,'-136']],value:4}];
const sheet=`Date,Source,Sport,Market,Player,Side,Line,Price,Probability,Result,Close_Price,Close_Opp_Price
2026-12-13,@Desk,NBA,assists,Julius Randle,Over,4.5,+106,55%,,,
2026-12-13,@Desk,NBA,AST,Julius Randle,Under,4.5,-140,,,,
2026-12-14,Desk,NFL,Spread,,BUF,-3.5,-110,,W,-125,+105
2026-12-14,Desk,NFL,Spread,,BUF,-3.5,,,W,,`;

test('sheet rows become picks; rows without a price are skipped',()=>{
  const p=picksFromCsv(sheet);
  assert.equal(p.length,3);
  assert.equal(p[0].source,'Desk');assert.equal(p[0].nbaStat,'Assists');assert.equal(p[0].probability,.55);
  assert.equal(p[1].nbaStat,'Assists');assert.equal(p[2].market,'Spread');
});

test('NBA props grade from the tracker; the close is the last pregame price on both sides',()=>{
  const [over,under,nfl]=picksFromCsv(sheet).map(p=>gradePick(p,nbaLegIndex(legs)));
  assert.equal(over.result,'L');assert.equal(over.actual,4);assert.equal(over.pnl,-1);
  assert.equal(under.result,'W');assert.ok(Math.abs(under.pnl-100/140)<1e-12);
  // close +103 / -136 (the +200 after tip is ignored)
  const o=100/203,u=136/236;
  assert.ok(Math.abs(over.closeFair-o/(o+u))<1e-12);
  assert.ok(Math.abs(over.clv-(over.closeFair*2.06-1))<1e-12);
  assert.equal(nfl.result,'W');assert.equal(nfl.closeSource,'Sheet close');assert.ok(nfl.clv>0);
});

test('summaries count pushes as no stake, and patterns only judge later picks',()=>{
  const g=[{date:'2026-12-01',source:'A',sport:'NBA',market:'Points',side:'Over',result:'W',pnl:1,units:1,implied:.5,clv:.02,probability:null},
    {date:'2026-12-02',source:'A',sport:'NBA',market:'Points',side:'Over',result:'P',pnl:0,units:1,implied:.5,clv:null,probability:null},
    {date:'2026-12-03',source:'A',sport:'NBA',market:'Points',side:'Under',result:'L',pnl:-1,units:1,implied:.5,clv:-.03,probability:null}];
  const s=summarize(g);
  assert.deepEqual(s.record,{W:1,L:1,P:1});assert.equal(s.roi,0);assert.equal(s.clvPicks,2);
  const p=evaluatePattern({id:'x',registered:'2026-12-01',source:'a',filter:{side:'Over'},claim:'follow'},g);
  assert.equal(p.evidenceBefore.picks,1);assert.equal(p.after.picks,1);
  assert.match(p.status,/Collecting/);
});

test('the report groups by source with splits',()=>{
  const r=sourceReport(picksFromCsv(sheet),legs,[]);
  assert.equal(r.sources.length,1);assert.equal(r.sources[0].summary.picks,3);
  assert.ok(r.sources[0].splits.Market.some(x=>x.group==='NBA · Assists'));
});
