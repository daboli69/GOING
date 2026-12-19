import test from 'node:test';
import assert from 'node:assert/strict';
import {kalshiFee,sideCosts,bandErrors,errorAt,summaryError,edgeTest,edgeTestFromFair,edgeText,ERROR_FALLBACK} from '../site/edge-test.mjs';

test('costs: Kalshi fee, paired margin removed, one-sided book uses the hold', ()=>{
  assert.equal(kalshiFee(.5),.02);
  assert.equal(kalshiFee(.05),.01);
  const k=sideCosts('-110',{provider:'DraftKings',paired:'-110'});
  assert.ok(Math.abs(k.mid-.5)<1e-9);assert.ok(Math.abs(k.halfSpread-(110/210-.5))<1e-9);assert.equal(k.fee,0);
  const kal=sideCosts('+100',{provider:'Kalshi'});
  assert.equal(kal.halfSpread,0);assert.equal(kal.fee,.02);
  const one=sideCosts('+100',{provider:'FanDuel',hold:.05});
  assert.ok(one.mid<.5&&one.halfSpread>0);
});

test('model error by band: miss plus sampling margin; thin bands use the wide default', ()=>{
  const pairs=[...Array(100)].map((_,i)=>[.25,i<20]);       // said 25%, hit 20%
  const b=bandErrors(pairs);
  const e=errorAt(b,.25);
  assert.ok(e>.05&&e<.15,'5-point miss plus about 8.5 points of sampling margin');
  assert.equal(errorAt(b,.7),ERROR_FALLBACK,'no graded picks there');
  assert.equal(errorAt(bandErrors(pairs.slice(0,10)),.25),ERROR_FALLBACK);
  assert.ok(Math.abs(summaryError({n:2253,mean:.309,actual:.278})-(.031+1.96*Math.sqrt(.309*.691/2253)))<1e-9);
  assert.equal(summaryError({n:5,mean:.3,actual:.2}),null);
});

test('the edge must beat fee + half spread + model error', ()=>{
  // 55% against a -110/-110 line: 5 points over the 50% midpoint; half spread 2.4 points.
  const small=edgeTest(.55,'-110',{provider:'DraftKings',paired:'-110',error:.04});
  assert.equal(small.clears,false,'5 points does not cover 2.4 + 4');
  const big=edgeTest(.6,'-110',{provider:'DraftKings',paired:'-110',error:.04});
  assert.equal(big.clears,true);
  assert.ok(Math.abs(big.threshold-(110/210-.5+.04))<1e-9);
  const noisy=edgeTest(.6,'-110',{provider:'DraftKings',paired:'-110',error:.1});
  assert.equal(noisy.clears,false,'a model that misses by 10 points cannot claim a 10-point edge');
  const f=edgeTestFromFair(.2,.12,'+600',{error:.03});
  assert.ok(Math.abs(f.halfSpread-(1/7-.12))<1e-9);
  assert.match(edgeText(f),/^Clears GOING’s error/);
  assert.match(edgeText(edgeTestFromFair(.13,.12,'+600',{})),/^Inside .*not measured yet/);
});

test('tracker: outcome minus price, its game-clustered t, and picks needed', async ()=>{
  const {blank,add,edgeOverPrice,edgeT,picksNeeded}=await import('../site/track-core.mjs');
  // The 95-cent trader: wins 19 of 20 at -1900 (95%): no edge, whatever the win rate.
  const s=blank();
  for(let i=0;i<20;i++)add(s,{result:i<19?'won':'lost',odds:'-1900',provider:'DraftKings',game:'g'+i},null);
  assert.ok(Math.abs(edgeOverPrice(s))<1e-9);
  assert.equal(picksNeeded(s),null,'no edge: no number of picks proves it');
  // Even-money picks winning 60% across many games: a real but unproven edge.
  const e=blank();
  for(let i=0;i<50;i++)add(e,{result:i%5<3?'won':'lost',odds:'+100',provider:'DraftKings',game:'g'+i},null);
  assert.ok(Math.abs(edgeOverPrice(e)-.1)<1e-9);
  const t=edgeT(e);
  assert.ok(t>1&&t<2,'t about 1.4 on 50 picks');
  const more=picksNeeded(e);
  assert.ok(more>40&&more<80,'about 50 more for t = 2');
  assert.ok(picksNeeded(e,3)>more,'a higher bar needs more picks');
  // Ten picks on one game count as one draw.
  const one=blank();
  for(let i=0;i<10;i++)add(one,{result:'won',odds:'+100',provider:'DraftKings',game:'same'},null);
  assert.equal(edgeT(one),null);
  // Kalshi fee is part of the price paid.
  const k=blank();add(k,{result:'won',odds:'+100',provider:'Kalshi',game:'a'},null);
  assert.ok(edgeOverPrice(k)<.5);
});
