import test from 'node:test';
import assert from 'node:assert/strict';
import {check} from '../workers/freshness-watch/index.mjs';
import {assessFreshness,schedulerDecision} from '../scripts/freshness-policy.mjs';

const now=Date.parse('2026-12-14T23:00:00Z'), ago=m=>new Date(now-m*60000).toISOString();
const done=(m,conclusion='success')=>({status:'completed',conclusion,created_at:ago(m+4),updated_at:ago(m)});
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>{if(body instanceof Error)throw body;return body;}});
// A fake network: manifest, run list and dispatch, each replaceable to inject failures.
function network({manifest=response(200,{updated:ago(20)}),runs=response(200,{workflow_runs:[done(30)]}),dispatch=response(204,null)}={}){
  const calls=[];
  const read=async(url,init={})=>{
    calls.push([init.method||'GET',url.split('?')[0],init.body?JSON.parse(init.body):null]);
    if(url.includes('manifest.json'))return typeof manifest==='function'?manifest():manifest;
    if(url.endsWith('/dispatches'))return dispatch;
    return typeof runs==='function'?runs():runs;
  };
  return {read,calls};
}

test('scheduler cadence: dispatch when due, never overlap, never back-to-back',()=>{
  const f=m=>assessFreshness({updated:ago(m)},now);
  assert.equal(schedulerDecision(f(5),[done(8)],now).action,'fresh');
  assert.equal(schedulerDecision(f(20),[done(16)],now).action,'dispatch');
  assert.equal(schedulerDecision(f(20),[{status:'queued',created_at:ago(1)}],now).action,'active');
  assert.equal(schedulerDecision(f(20),[{status:'completed',conclusion:'failure',created_at:ago(6),updated_at:ago(2)}],now).action,'recent');
  // Three successful runs and the public snapshot is older than all of them: delivery is broken, back off to hourly.
  assert.equal(schedulerDecision(f(90),[done(20),done(40),done(60)],now).action,'backoff');
  assert.equal(schedulerDecision(f(90),[done(65),done(80),done(85)],now).action,'dispatch');
  // A failed run is not evidence that more runs are pointless.
  assert.equal(schedulerDecision(f(90),[done(20,'failure'),done(40),done(60)],now).action,'dispatch');
});

test('dry run by default: decides but does not dispatch',async()=>{
  const {read,calls}=network();
  const r=await check({GITHUB_TOKEN:'x'},now,read);
  assert.deepEqual([r.action,r.dispatched,r.dryRun],['dispatch',false,true]);
  assert.equal(calls.filter(c=>c[0]==='POST').length,0);
});

test('enabled: dispatches one live refresh with the cloudflare trigger',async()=>{
  const {read,calls}=network();
  const r=await check({GITHUB_TOKEN:'x',ENABLED:'true'},now,read);
  assert.equal(r.dispatched,true);
  assert.deepEqual(calls.find(c=>c[0]==='POST')[2],{ref:'main',inputs:{mode:'live',trigger:'cloudflare'}});
});

test('failure injection: site down, bad JSON, timeouts and GitHub errors',async()=>{
  // Public site returns 500 or invalid JSON: treated as stale, and a refresh is requested.
  for(const manifest of [response(500,null),response(200,new SyntaxError('bad json')),()=>Promise.reject(new Error('timeout'))]){
    const {read}=network({manifest});
    const r=await check({GITHUB_TOKEN:'x',ENABLED:'true'},now,read);
    assert.equal(r.action,'dispatch');assert.equal(r.published,null);
  }
  // GitHub rate limit or outage: throw (logged by the Worker), never dispatch blind.
  for(const runs of [response(429,{}),response(500,{}),response(200,{message:'x'})]){
    const {read,calls}=network({runs});
    await assert.rejects(check({GITHUB_TOKEN:'x',ENABLED:'true'},now,read));
    assert.equal(calls.filter(c=>c[0]==='POST').length,0);
  }
  // Dispatch refused (bad token, 403/422): surfaces as an error.
  const {read}=network({dispatch:response(403,{})});
  await assert.rejects(check({GITHUB_TOKEN:'x',ENABLED:'true'},now,read),/dispatch HTTP 403/);
});

test('labs trigger: dry run by default, no overlap, one dispatch when enabled',async()=>{
  const {startLabs}=await import('../workers/freshness-watch/index.mjs');
  const calls=[];
  const read=(runs,dispatch={status:204})=>async(url,init={})=>{calls.push([init.method||'GET',url]);return url.endsWith('/dispatches')?dispatch:{ok:true,status:200,json:async()=>runs};};
  assert.equal((await startLabs({},now,read({workflow_runs:[]}))).action,'no-labs-repo');
  const env={LABS_REPO:'daboli69/going-labs',GITHUB_TOKEN:'x'};
  assert.deepEqual(await startLabs(env,now,read({workflow_runs:[]})),{action:'dispatch',dispatched:false,dryRun:true});
  assert.equal((await startLabs({...env,ENABLED:'true'},now,read({workflow_runs:[{status:'in_progress'}]}))).action,'active');
  calls.length=0;
  const r=await startLabs({...env,ENABLED:'true'},now,read({workflow_runs:[{status:'completed'}]}));
  assert.equal(r.dispatched,true);
  assert.ok(calls.some(([m,u])=>m==='POST'&&u.endsWith('/going-labs/actions/workflows/publish-models.yml/dispatches')));
  await assert.rejects(startLabs({...env,ENABLED:'true'},now,read({workflow_runs:[]},{status:404})),/labs dispatch HTTP 404/);
});
