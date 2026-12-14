import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lineProbabilities,minutesScenario,nbPmf,nbSize,opportunityMeans,quantiles,realityCheck} from '../site/nba-opportunity.mjs';

const params={nbSizeByMean:JSON.parse(readFileSync(new URL('../scripts/data/nba-opportunity-params.json',import.meta.url))).nbSizeByMean};
const fixtures=JSON.parse(readFileSync(new URL('./fixtures/nba-opportunity-nb.json',import.meta.url)));
// Synthetic player built to look like a starting forward; not a real record.
const player={minutes:36,perMinute:{p2a:.3,p3a:.24,fta:.2,oreb:.03,dreb:.2,ast:.18},makes:{p2:.52,p3:.36,ft:.8},
  recent:[30,32,34,36,38].map((m,i)=>({minutes:m,minutesProjected:34,points:20+i,pointsFromOpportunities:22}))};

test('line probabilities match scipy negative binomial values, including pushes on whole lines',()=>{
  for(const f of fixtures){
    const p=lineProbabilities(f.stat,f.mean,f.line,params);
    assert.ok(Math.abs(p.size-f.size)<1e-9,'size');
    for(const k of ['over','under','push'])assert.ok(Math.abs(p[k]-f[k])<1e-9,`${f.stat} ${f.line} ${k}`);
    assert.ok(Math.abs(p.over+p.under+p.push-1)<1e-12);
  }
});

test('ladder probabilities never increase with the line',()=>{
  let prev=1;
  for(const line of [4.5,9.5,14.5,19.5,24.5,29.5,34.5]){
    const over=lineProbabilities('pts',22,line,params).over;
    assert.ok(over<=prev);prev=over;
  }
});

test('means follow minutes and rates, and a minutes scenario scales them without touching the baseline',()=>{
  const m=opportunityMeans(player);
  assert.ok(Math.abs(m.pts-36*(2*.3*.52+3*.24*.36+.2*.8))<1e-12);
  assert.ok(Math.abs(m.tpm-36*.24*.36)<1e-12);
  const s=minutesScenario(player,'pts',20.5,30,params);
  assert.equal(s.baseline.minutes,36);
  assert.ok(Math.abs(s.scenario.mean/s.baseline.mean-30/36)<1e-12);
  assert.ok(s.scenario.line.over<s.baseline.line.over);
  assert.equal(s.withinRecentRange,true);
  assert.equal(minutesScenario(player,'pts',20.5,44,params).withinRecentRange,false);
  assert.equal(opportunityMeans({}),null);
});

test('quantiles are ordered and the reality check reports shooting and minutes differences',()=>{
  const q=quantiles('pts',22,params);
  assert.ok(q[.1]<=q[.25]&&q[.25]<=q[.5]&&q[.5]<=q[.75]&&q[.75]<=q[.9]);
  const r=realityCheck(player);
  assert.equal(r.available,true);
  assert.equal(r.pointsActual,22);assert.equal(r.shootingDifference,0);assert.equal(r.minutesDifference,0);
  assert.equal(realityCheck({recent:[]}).available,false);
  assert.equal(lineProbabilities('pts',NaN,10.5,params),null);
  assert.ok(nbSize('pts',20,params)>nbSize('pts',5,params));
  assert.ok(Math.abs(nbPmf(3,5,60).reduce((a,b)=>a+b,0)-1)<1e-9);
});
