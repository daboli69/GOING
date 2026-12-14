import {pathToFileURL} from 'node:url';

import {assessFreshness,describe,refreshDecision} from './freshness-policy.mjs';

const production='https://goingplaybook.com';
const title='GOING refresh delivery';
const marker='GOING freshness recovery';

// Uses the shared freshness policy: the manifest's own age AND each live feed's retrieval time, so a republished
// manifest cannot hide a feed whose source kept failing. 'escalate' means recoveries succeed but nothing changes.
export function deliveryDecision(manifest,runs,now=Date.now()){
  const freshness=assessFreshness(manifest,now);
  const {action}=refreshDecision(freshness,runs,now,{marker});
  const lines=describe(freshness);
  const problem=freshness.fresh?null:(action==='escalate'?'Recovery runs finished but the public data did not update. ':'')+
    'Stale public data: '+lines.join('; ')+'.';
  return {state:action,problem,dispatch:action==='recover',stale:freshness.stale,warnings:freshness.warnings};
}

export async function readPublicJson(path,{origin=production,read=fetch,now=Date.now()}={}){
  const url=new URL(path,origin);
  url.searchParams.set('watch',String(now));
  for(let i=0;i<2;i++){
    try{
      const response=await read(url,{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(response.ok)return await response.json();
    }catch{}
  }
  return null;
}

export async function monitorDelivery({manifest,runs,now,dispatch,report}){
  const check=deliveryDecision(manifest,runs,now);
  if(check.dispatch){
    try{await dispatch();}
    catch(e){
      await report(check.problem+' The recovery request failed.');
      throw e;
    }
  }
  await report(check.problem);
  return check;
}

async function main(){
  const {GITHUB_REPOSITORY:repo,GH_TOKEN:token}=process.env;
  if(!/^[\w.-]+\/[\w.-]+$/.test(repo||'')||!token)throw new Error('A repository and Actions token are required.');
  const headers={authorization:'Bearer '+token,accept:'application/vnd.github+json','content-type':'application/json'};
  async function github(path,method='GET',body){
    const response=await fetch('https://api.github.com/repos/'+repo+path,
      {method,headers,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw new Error('GitHub request failed with HTTP '+response.status+' for '+method+' '+path);
    return response.status===204?null:response.json();
  }
  const now=Date.now();
  const [manifest,pages]=await Promise.all([readPublicJson('/data/live/manifest.json',{now}),
    github('/actions/workflows/deploy.yml/runs?branch=main&per_page=30')]);
  if(!Array.isArray(pages?.workflow_runs))throw new Error('GitHub did not return a deployment run list.');
  const check=await monitorDelivery({manifest,runs:pages.workflow_runs,now,
    dispatch:()=>github('/actions/workflows/deploy.yml/dispatches','POST',{ref:'main',inputs:{mode:'live',trigger:'watchdog'}}),
    async report(problem){
      // Filter the repository's own open issues by its exact alert title. Keep one open until recovery.
      const issues=await github('/issues?state=open&per_page=100');
      const old=issues.find(x=>!x.pull_request&&x.title===title);
      if(problem){
        const body=problem+'\n\nThe delivery check requests a recovery refresh when no deployment is active and no recovery was requested in the last 14 minutes. After three successful recoveries that do not update the public data it stops and leaves this issue open for a person.';
        if(!old)await github('/issues','POST',{title,body});
        else if(old.body!==body)await github('/issues/'+old.number,'PATCH',{body});
      }else if(old){
        await github('/issues/'+old.number,'PATCH',{state:'closed',state_reason:'completed'});
      }
    }
  });
  // Restart the keeper (the in-GitHub scheduler) if no run of it is queued or running.
  const keeper=await github('/actions/workflows/keeper.yml/runs?per_page=5').catch(()=>null);
  if(keeper&&!keeper.workflow_runs?.some(run=>['queued','in_progress','waiting','pending','requested'].includes(run.status))){
    await github('/actions/workflows/keeper.yml/dispatches','POST',{ref:'main'}).then(()=>console.log('Keeper restarted.'),e=>console.log('Keeper restart failed: '+e.message));
  }
  console.log(check.state+(check.problem?' — '+check.problem:''));
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
