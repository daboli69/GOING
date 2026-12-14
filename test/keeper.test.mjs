import test from 'node:test';
import assert from 'node:assert/strict';
import {keep,handOff} from '../scripts/keeper.mjs';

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
