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
      headers:{...headers,'content-type':'application/json'},body:JSON.stringify({ref:'main',inputs:{mode:'live',trigger:env.TRIGGER||'cloudflare'}})});
    if(r.status!==204)throw new Error('GitHub dispatch HTTP '+r.status);
    dispatched=true;
  }
  return {at:new Date(now).toISOString(),action:decision.action,dispatched,dryRun:env.ENABLED!=='true',
    published:freshness.published==null?null:Math.round(freshness.published),stale:describe(freshness)};
}

// Model labs (private repo, see cloud-labs/ in GOING): start its publish workflow on the labs cron unless a run is
// already queued or running. Same token; it needs Actions read and write on that repository too.
export async function startLabs(env,now=Date.now(),read=fetch){
  const repo=env.LABS_REPO;
  if(!repo)return {action:'no-labs-repo'};
  const headers={accept:'application/vnd.github+json','user-agent':'going-freshness-watch',
    ...(env.GITHUB_TOKEN?{authorization:'Bearer '+env.GITHUB_TOKEN}:{})};
  const base=`https://api.github.com/repos/${repo}/actions/workflows/publish-models.yml`;
  const runs=await read(`${base}/runs?per_page=5`,{headers}).then(r=>r.ok?r.json():Promise.reject(new Error('labs runs HTTP '+r.status)));
  if((runs.workflow_runs||[]).some(run=>['queued','in_progress','waiting','pending','requested'].includes(run.status)))return {action:'active'};
  if(env.ENABLED!=='true')return {action:'dispatch',dispatched:false,dryRun:true};
  const r=await read(`${base}/dispatches`,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({ref:'main'})});
  if(r.status!==204)throw new Error('labs dispatch HTTP '+r.status);
  return {action:'dispatch',dispatched:true,at:new Date(now).toISOString()};
}

export default {
  async scheduled(event,env,ctx){
    const job=event.cron===env.LABS_CRON?startLabs(env):check(env);
    ctx.waitUntil(job.then(r=>console.log(JSON.stringify(r)),e=>console.error('freshness-watch: '+e.message)));
  },
  // Read-only status for a person or an outside uptime monitor. Never dispatches, never shows the token.
  // One answer is reused for a minute, so visits to this address cannot use up the token's GitHub allowance.
  async fetch(request,env,ctx){
    const store=globalThis.caches?.default, key=new Request(new URL('/status',request.url));
    const kept=await store?.match(key);
    if(kept)return kept;
    const r=await check({...env,ENABLED:'false'}).catch(e=>({error:e.message}));
    const answer=new Response(JSON.stringify(r,null,1),{headers:{'content-type':'application/json','cache-control':'public, max-age=60'}});
    if(store)ctx?.waitUntil(store.put(key,answer.clone()));
    return answer;
  }
};
