import test from 'node:test';
import assert from 'node:assert/strict';
import {keep,handOff,startAlerts} from '../scripts/keeper.mjs';

test('keeper checks every 5 minutes until its window ends, survives failures, then hands off',async()=>{
  let t=0;const calls=[],logs=[];
  await keep({token:'x',minutes:20,every:5,now:()=>t,sleep:async ms=>{t+=ms;},log:m=>logs.push(m),
    run:async env=>{calls.push(env);if(calls.length===2)throw new Error('GitHub 500');return {action:'fresh'};}});
  assert.equal(calls.length,4);                      // 0, 5, 10, 15 minutes
  assert.deepEqual(calls[0],{GITHUB_TOKEN:'x',ENABLED:'true',TRIGGER:'keeper'});
  assert.ok(logs.includes('check failed: GitHub 500'));
  const posts=[];
  await handOff('x',async(url,init)=>{posts.push([url,init.body]);return {status:204};});
  assert.match(posts[0][0],/actions\/workflows\/keeper\.yml\/dispatches$/);
  await assert.rejects(handOff('x',async()=>({status:403})),/hand-off HTTP 403/);
});

test('the price alerts are started only when no run is up, and never as a sample',async()=>{
  const now=Date.parse('2026-12-30T22:20:00Z'), done=at=>({status:'completed',updated_at:at});
  const go=async runs=>{const posts=[];const r=await startAlerts('x',now,async(url,init)=>init.method==='POST'?(posts.push([url,JSON.parse(init.body)]),{status:204}):{ok:true,json:async()=>({workflow_runs:runs})});return [r,posts];};
  const [yes,posts]=await go([done('2026-12-30T22:08:53Z'),done('2026-12-30T21:08:34Z')]);
  assert.equal(yes,true);assert.match(posts[0][0],/book-lag-alerts\.yml\/dispatches$/);assert.deepEqual(posts[0][1],{ref:'main',inputs:{test:'false'}});
  for(const runs of [[{status:'in_progress',updated_at:'2026-12-30T21:09:00Z'}],[done('2026-12-30T21:08:34Z'),{status:'pending',updated_at:'2026-12-30T21:09:00Z'}],[done('2026-12-30T22:18:00Z')]]){
    const [no,none]=await go(runs);assert.equal(no,false);assert.equal(none.length,0);
  }
  const logs=[];let t=0;
  await keep({token:'x',minutes:5,every:5,now:()=>t,sleep:async ms=>{t+=ms;},log:m=>logs.push(m),run:async()=>({}),alerts:async()=>{throw new Error('down');}});
  assert.ok(logs.includes('price alerts: down'));
});
