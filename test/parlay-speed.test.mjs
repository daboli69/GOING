import test from 'node:test';
import assert from 'node:assert/strict';
import {remember} from '../site/math.mjs';
import {daysBetween,scheduleSpot} from '../site/nba-schedule-spots.mjs';
import {bestTicket} from '../site/nba-jackpot-picks.mjs';
import {readJson} from '../site/pro-refresh.mjs';

test('remember works each answer out once and starts over when full',()=>{
  let runs=0;const twice=remember(x=>{runs++;return x*2;},2);
  assert.deepEqual([twice(1),twice(1),twice(2),twice(3),twice(1)],[2,2,4,6,2]);
  assert.equal(runs,4);
});
test('days between dates, across a month and a clock change',()=>{
  assert.equal(daysBetween('2026-12-01','2026-11-30'),1);
  assert.equal(daysBetween('2026-11-02T20:00Z','2026-10-31'),2);
});
test('a schedule spot is kept per schedule, not shared between two',()=>{
  const one=new Map([['BOS',[{date:'2026-12-30',opp:'NYK',home:true}]]]), two=new Map([['BOS',[{date:'2026-12-28',opp:'NYK',home:true}]]]);
  for(let i=0;i<2;i++){
    assert.equal(scheduleSpot('BOS','2026-12-31',true,'MIA',one).rest,1);
    assert.equal(scheduleSpot('BOS','2026-12-31',true,'MIA',two).rest,3);
  }
});
test('the quicker ticket search still finds the likeliest ticket',()=>{
  let seed=7;const random=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let round=0;round<12;round++){
    const legs=Array.from({length:14},(_,i)=>{const chance=.25+.5*random();return {key:i,game:'g'+i%7,player:i,chance,decimal:Math.min(5,Math.max(1.25,(.85+.2*random())/chance))};});
    const found=bestTicket(legs,{target:21});
    let best=0;
    const walk=(from,used,n,pays,chance)=>{
      if(n>=3&&pays>=21*1.003)best=Math.max(best,chance);
      if(n===6)return;
      for(let i=from;i<legs.length;i++)if(!used.has(legs[i].game))walk(i+1,new Set([...used,legs[i].game]),n+1,pays*legs[i].decimal,chance*legs[i].chance);
    };
    walk(0,new Set(),0,1,1);
    if(!found){assert.equal(best,0);continue;}
    assert.ok(found.reduce((a,l)=>a*l.decimal,1)>=21-1e-9);
    assert.ok(found.reduce((a,l)=>a*l.chance,1)>=best-1e-12);
    assert.equal(new Set(found.map(l=>l.game)).size,found.length);
  }
});
test('a file already on its way is used once, and a failed one is asked for again',async()=>{
  const real=globalThis.fetch;let asked=0;
  globalThis.fetch=async()=>{asked++;return Response.json({from:'network'});};
  try{
    globalThis.goingEarly=new Map([['/a',{answer:Promise.resolve(Response.json({from:'early'})),at:Date.now()}],['/b',{answer:Promise.resolve(new Response('',{status:500})),at:Date.now()}]]);
    assert.deepEqual(await readJson('/a'),{from:'early'});assert.equal(asked,0);
    assert.deepEqual(await readJson('/a'),{from:'network'});
    assert.deepEqual(await readJson('/b'),{from:'network'});assert.equal(asked,2);
  }finally{globalThis.fetch=real;delete globalThis.goingEarly;}
});
