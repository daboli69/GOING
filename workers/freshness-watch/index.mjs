// GOING freshness scheduler (Cloudflare Worker, cron trigger). GitHub's own schedule for this repository fires only
// every few hours (see docs/handoff/AD-READINESS.md), so this Worker is the independent clock: every 5 minutes it
// reads the PUBLIC manifest (what visitors get, not what a workflow says it built), asks GitHub whether a refresh is
// running, and starts one live refresh when the snapshot is due or a feed is stale.
//
// Safety: dry run unless the ENABLED variable is "true". Needs one secret, GITHUB_TOKEN: a fine-grained token for
// daboli69/GOING only, with "Actions: read and write" (nothing else). Free plan budget: 3 subrequests and well under
// 10 ms of CPU per run; 288 runs a day use 1 of the account's 5 cron triggers.
import {assessFreshness,describe,schedulerDecision} from '../../scripts/freshness-policy.mjs';

const site='https://goingplaybook.com';
const repo='daboli69/GOING';

export async function check(env,now=Date.now(),read=fetch){
  const headers={accept:'application/vnd.github+json','user-agent':'going-freshness-watch',
    ...(env.GITHUB_TOKEN?{authorization:'Bearer '+env.GITHUB_TOKEN}:{})};
  const manifest=await read(`${site}/data/live/manifest.json?watch=${now}`,{cf:{cacheTtl:0},headers:{'cache-control':'no-cache'}})
    .then(r=>r.ok?r.json():null).catch(()=>null);
  const freshness=assessFreshness(manifest,now);
  const runs=await read(`https://api.github.com/repos/${repo}/actions/workflows/deploy.yml/runs?branch=main&per_page=10`,{headers})
    .then(r=>r.ok?r.json():Promise.reject(new Error('GitHub runs HTTP '+r.status)));
  if(!Array.isArray(runs?.workflow_runs))throw new Error('GitHub returned no run list');
  const decision=schedulerDecision(freshness,runs.workflow_runs,now);
  let dispatched=false;
  if(decision.action==='dispatch'&&env.ENABLED==='true'){
    const r=await read(`https://api.github.com/repos/${repo}/actions/workflows/deploy.yml/dispatches`,{method:'POST',
      headers:{...headers,'content-type':'application/json'},body:JSON.stringify({ref:'main',inputs:{mode:'live',trigger:'cloudflare'}})});
    if(r.status!==204)throw new Error('GitHub dispatch HTTP '+r.status);
    dispatched=true;
  }
  return {at:new Date(now).toISOString(),action:decision.action,dispatched,dryRun:env.ENABLED!=='true',
    published:freshness.published==null?null:Math.round(freshness.published),stale:describe(freshness)};
}

export default {
  async scheduled(event,env,ctx){
    ctx.waitUntil(check(env).then(r=>console.log(JSON.stringify(r)),e=>console.error('freshness-watch: '+e.message)));
  },
  // Read-only status for a person or an outside uptime monitor. Never dispatches, never shows the token.
  async fetch(request,env){
    const r=await check({...env,ENABLED:'false'}).catch(e=>({error:e.message}));
    return new Response(JSON.stringify(r,null,1),{headers:{'content-type':'application/json','cache-control':'no-store'}});
  }
};
