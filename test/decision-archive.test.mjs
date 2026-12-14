import test from 'node:test';
import assert from 'node:assert/strict';
import {appendRevision,menuAt,menuRevision} from '../site/decision-archive.mjs';

const policy={id:'nba-suggested-parlays-default',version:'2026-12-14'};
const score=leg=>({estimate:.6,rank:leg.price<0?1.6:.6});
const legs=(price='-200')=>[
  {k:'a|DraftKings',price,decision:'Selected'},{k:'b|DraftKings',price:'+120',decision:'Eligible'},
  {k:'c|DraftKings',price:'-150',decision:'Rejected',cut:'Hit rate'},{k:'d|DraftKings',price:'-150',decision:'Rejected',cut:'Hit rate'}];

test('a revision keeps unselected eligible legs, rejected reasons and the ticket, ranked',()=>{
  const r=menuRevision(legs(),{now:Date.parse('2026-12-14T18:00Z'),policy,score});
  assert.deepEqual(r.eligible.map(l=>[l.k,l.position,l.selected]),[['a|DraftKings',1,true],['b|DraftKings',2,false]]);
  assert.deepEqual(r.ticket,['a|DraftKings']);
  assert.deepEqual(r.rejected,{'Hit rate':['c|DraftKings','d|DraftKings']});
  assert.deepEqual(r.counts,{eligible:2,rejected:2,ticket:1});
});

test('identical menus are not appended, a price change is, and rejected lists are shared by reference',()=>{
  const t=h=>Date.parse(`2026-12-14T${h}:00Z`);
  let log=appendRevision(null,menuRevision(legs(),{now:t('18:00'),policy,score}));
  assert.deepEqual(log.keys,['c|DraftKings','d|DraftKings']);
  assert.deepEqual(log.revisions[0].rejected,{'Hit rate':[0,1]});
  const same=appendRevision(log,menuRevision(legs(),{now:t('18:15'),policy,score}));
  assert.equal(same,log);
  log=appendRevision(log,menuRevision(legs('-210'),{now:t('18:30'),policy,score}));
  assert.equal(log.revisions.length,2);
  assert.equal(log.revisions[1].rejected,null);
  assert.equal(log.revisions[1].rejectedFrom,1);
  const at=menuAt(log,'2026-12-14T18:20:00Z');
  assert.equal(at.revision,1);assert.equal(at.eligible[0].price,'-200');
  const later=menuAt(log,'2026-12-14T19:00:00Z');
  assert.equal(later.eligible[0].price,'-210');
  assert.deepEqual(later.rejected,{'Hit rate':['c|DraftKings','d|DraftKings']});
  assert.equal(menuAt(log,'2026-12-14T17:00:00Z'),null);
});
