import test from 'node:test';
import assert from 'node:assert/strict';
import {implied,kalshiState,firstFlag,bookLagFlags,record} from '../scripts/book-lag.mjs';

const tip='2026-12-20T00:00:00Z', T=Date.parse(tip)/60000;
const leg=(o)=>({date:'2026-12-19',game:'g1',tip,player:'p1',name:'A Player',stat:'Points',line:19.5,observedAt:new Date((T-20)*60000).toISOString(),result:'won',...o});
// Kalshi: Over ask 52c (-108), Under ask 50c (+100): mid 51%, spread 2c.
const kOver=leg({provider:'Kalshi',side:'Over',path:[[T-300,'-108']]}), kUnder=leg({provider:'Kalshi',side:'Under',path:[[T-300,'+100']],result:'lost'});

test('book lag: a book 2+ points below the Kalshi midpoint with a tight spread is flagged', ()=>{
  const s=kalshiState({Over:kOver,Under:kUnder},'Over',T-200);
  assert.ok(Math.abs(s.mid-.51)<.002&&Math.abs(s.spread-.0192)<.002);
  // DraftKings Over at +110 (47.6%): 3.4 points below 51%.
  const dk=leg({provider:'DraftKings',side:'Over',path:[[T-250,'+110']]});
  const flags=bookLagFlags([kOver,kUnder,dk],[],{});
  assert.equal(flags.length,1);
  const f=flags[0];
  assert.equal(f.book,'DraftKings');assert.ok(f.gap>.02);assert.equal(f.takeable,true);
  assert.ok(f.clv>.02,'closing value against the Kalshi close');assert.equal(f.result,1);
  assert.equal(record(flags).clv.n,1);
});

test('no flag: small gap, wide Kalshi spread, or under an hour to tip', ()=>{
  const near=leg({provider:'DraftKings',side:'Over',path:[[T-250,'-105']]});            // 51.2%: no gap
  assert.equal(bookLagFlags([kOver,kUnder,near],[]).length,0);
  const wideU=leg({provider:'Kalshi',side:'Under',path:[[T-300,'-110']]});            // spread 4.4c
  const dk=leg({provider:'DraftKings',side:'Over',path:[[T-250,'+110']]});
  assert.equal(bookLagFlags([kOver,wideU,dk],[]).length,0);
  const late=leg({provider:'DraftKings',side:'Over',path:[[T-40,'+110']]});
  assert.equal(firstFlag({Over:{...kOver,path:[[T-40,'-108']]},Under:{...kUnder,path:[[T-40,'+100']]}},'Over',late.path,T),null);
});

test('a price gone within 15 minutes is not takeable; Fanatics offers map to the same strike', ()=>{
  const dk=leg({provider:'DraftKings',side:'Over',path:[[T-250,'+110'],[T-240,'-110']]});
  assert.equal(bookLagFlags([kOver,kUnder,dk],[])[0].takeable,false);
  const fan={game:'g1',player:'A Player',market:'points',line:20,kind:'milestone',iso:tip,date:'2026-12-19',path:[[T-250,110,null]]};
  const f=bookLagFlags([kOver,kUnder],[fan]);
  assert.equal(f.length,1);assert.equal(f[0].book,'Fanatics');assert.equal(f[0].line,19.5);
  assert.equal(implied('+100'),.5);
});

test('a flag stays live while the book is behind, and goes dead once the book catches up or Kalshi moves back', ()=>{
  const dk=leg({provider:'DraftKings',side:'Over',path:[[T-250,'+110']]});
  assert.equal(bookLagFlags([kOver,kUnder,dk],[],{now:T-200})[0].live,true);
  // The book reprices to -300 an hour later: the first flag is still recorded, but it is no longer open.
  const caught=leg({provider:'DraftKings',side:'Over',path:[[T-250,'+110'],[T-190,'-300']]});
  const f=bookLagFlags([kOver,kUnder,caught],[],{now:T-120})[0];
  assert.equal(f.live,false);assert.equal(f.american,'+110');
  // Kalshi moves down to 40%: the +110 price (47.6%) is no longer below it.
  const moved=leg({provider:'Kalshi',side:'Over',path:[[T-300,'-108'],[T-180,'+140']]});
  const movedU=leg({provider:'Kalshi',side:'Under',path:[[T-300,'+100'],[T-180,'-135']]});
  assert.equal(bookLagFlags([moved,movedU,dk],[],{now:T-120})[0].live,false);
});

test('a Fanatics quote that stopped changing while the same player\'s other lines kept moving is not an open flag', ()=>{
  const fan=(line,path)=>({game:'g1',player:'A Player',market:'Points',line,kind:'over_under',iso:tip,date:'2026-12-19',path});
  const kO=leg({provider:'Kalshi',side:'Over',line:20.5,path:[[T-300,'-108']]}), kU=leg({provider:'Kalshi',side:'Under',line:20.5,path:[[T-300,'+100']]});
  const old=fan(20.5,[[T-400,110,-130]]), moving=fan(21.5,[[T-400,100,-120],[T-150,-110,-110]]);
  const flags=bookLagFlags([kO,kU],[old,moving],{now:T-120});
  const o=flags.find(f=>f.line===20.5&&f.side==='Over');
  assert.ok(o);assert.equal(o.live,false);            // price is below Kalshi, but the quote is 250 minutes behind the player's other lines
  const fresh=bookLagFlags([kO,kU],[{...old,path:[[T-150,110,-130]]},moving],{now:T-120}).find(f=>f.line===20.5&&f.side==='Over');
  assert.equal(fresh.live,true);
});
