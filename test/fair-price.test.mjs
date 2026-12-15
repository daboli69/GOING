import test from 'node:test';
import assert from 'node:assert/strict';
import {americanToProb,americanProfit,fairAmerican,noVig,expectedValue,calibrated,nbaFairChain} from '../site/fair-price.mjs';
import {nbaFairEvidence} from '../site/nba-fair-evidence.mjs';

test('American odds convert to break-even chance and profit per unit',()=>{
  assert.equal(americanToProb('-150'),.6);
  assert.equal(americanToProb('+150'),.4);
  assert.equal(americanProfit('+150'),1.5);
  assert.ok(Math.abs(americanProfit('-150')-2/3)<1e-12);
  assert.equal(americanToProb('50'),null);
});

test('fair odds break even, including a push that refunds the stake',()=>{
  assert.equal(fairAmerican(.6),'-150');
  assert.equal(fairAmerican(.4),'+150');
  assert.equal(fairAmerican(.45,.45),'+100');           // 10% push: equal win and loss chances, even money
  for(const [win,lose] of [[.55,.45],[.3,.6]]){
    const price=fairAmerican(win,lose);
    assert.ok(Math.abs(expectedValue(win,price,1-win-lose))<.01);
  }
});

test('paired no-vig removes the margin in proportion and reports the hold',()=>{
  const m=noVig('-110','-110');
  assert.ok(Math.abs(m.over-.5)<1e-12&&Math.abs(m.hold-.0476)<1e-3);
  const n=noVig('-150','+120');
  assert.ok(Math.abs(n.over+n.under-1)<1e-12&&n.over>.55);
});

test('recalibration follows the out-of-sample map and shrinks Points the most',()=>{
  assert.ok(calibrated('Points',.7)<calibrated('Threes',.7));
  assert.ok(calibrated('Points',.7)>.5&&calibrated('Points',.3)<.5);
  assert.equal(calibrated('Unknown',.7),.7);
});

test('the chain turns a projection into fair odds and an edge at the price, never a bet without a validated edge',()=>{
  const player={minutes:34,perMinute:{p2a:.3,p3a:.2,fta:.15,oreb:.05,dreb:.2,ast:.15},makes:{p2:.52,p3:.36,ft:.8}};
  const params={nbSizeByMean:{reb:{c0:2,c1:.2}}};
  const f=nbaFairChain(player,'Rebounds',8.5,{over:'-110',under:'-110'},params);
  assert.ok(Math.abs(f.mean-8.5)<1e-9);
  assert.equal(f.push,0);
  assert.ok(Math.abs(f.fair.over+f.fair.under-1)<1e-12);
  assert.ok(f.range[.1]<f.range[.5]&&f.range[.5]<f.range[.9]);
  assert.equal(f.verdict,nbaFairEvidence.minimumEdge==null?'no_validated_edge':f.verdict);
  const whole=nbaFairChain(player,'Rebounds',8,{over:'-110',under:'-110'},params);
  assert.ok(whole.push>0&&Math.abs(whole.fair.over+whole.fair.under+whole.push-1)<1e-12);
  assert.equal(nbaFairChain(player,'Steals',1.5,{},params),null);
});

test('Kalshi quotes are priced net of the taker fee',async()=>{
  const {kalshiNetAmerican}=await import('../site/fair-price.mjs');
  // 50 cents: fee 2 cents, cost 52, profit 48/52.
  assert.equal(kalshiNetAmerican('+100'),String(-Math.round(100/(48/52))));
  assert.ok(americanProfit(kalshiNetAmerican('+150'))<1.5);
});
