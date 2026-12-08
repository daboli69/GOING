import test from 'node:test';
import assert from 'node:assert/strict';
import {fairCeiling,newLadder,validateSettings,weekendPreset} from '../site/going-ladders-core.mjs';
import {eligibleOffers,planLadder} from '../site/going-ladders-plan.mjs';

const now=Date.parse('2026-12-11T15:00:00Z');
const offer=(key,extra={})=>({key,sport:'nba',kind:'prop',book:'Kalshi',label:key,price:-150,checked:now-60000,tip:now+3600000,
  settle:now+4*3600000,probability:.55,marketProbability:.58,recommendable:false,...extra});

test('market-priced offers join the menu only when the ladder opts in, at their market probability',()=>{
  const rules={...weekendPreset(now),from:now,until:now+72*3600000};
  const offers=[offer('evidence',{recommendable:true,probability:.6}),offer('market')];
  assert.deepEqual(eligibleOffers(offers,rules,now).map(o=>o.key),['evidence']);
  const both=eligibleOffers(offers,{...rules,offers:'market'},now);
  assert.deepEqual(both.map(o=>[o.key,o.probability,!!o.marketOnly]),[['evidence',.6,false],['market',.58,true]]);
  assert.equal(validateSettings({...rules,offers:'market'}),null);
  assert.match(validateSettings({...rules,offers:'other'}),/Choose which offers/);
  assert.equal(validateSettings({...rules,offers:undefined}),null); // Ladders saved before the option still load.
});

test('the fair-odds ceiling bounds the plan',()=>{
  const rules={...weekendPreset(now),from:now,until:now+72*3600000,goal:4000,offers:'market',frequency:'sequential'};
  const run=newLadder(rules,now);
  assert.equal(fairCeiling(run.bank,rules.goal),.5);
  const fair=[offer('a',{price:100,marketProbability:.5,settle:now+2*3600000})];
  const plan=planLadder(run,fair,now);
  assert.ok(plan.bestChance>0&&plan.bestChance<=fairCeiling(run.bank,rules.goal)+1e-12);
});
