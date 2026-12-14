// GOING keeper: the in-GitHub scheduler. GitHub's cron fires only every few hours for this repository, so a single
// long job checks the PUBLIC site every 5 minutes with the same rules as the Cloudflare Worker (no overlap, no
// back-to-back runs, back off when successful runs stop changing the public data) and starts a live refresh when due.
// Before the 6-hour job limit it starts the next keeper run. workflow_dispatch from GITHUB_TOKEN is allowed to start
// workflows, so no personal token is needed. Public repository: Actions minutes are free.
import {pathToFileURL} from 'node:url';
import {check} from '../workers/freshness-watch/index.mjs';

const repo=process.env.GITHUB_REPOSITORY||'daboli69/GOING';
const minute=60000;
export async function keep({token,minutes=340,every=5,now=()=>Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),run=check,log=console.log}){
  const end=now()+minutes*minute;
  while(now()<end){
    try{log(JSON.stringify(await run({GITHUB_TOKEN:token,ENABLED:'true',TRIGGER:'keeper'})));}
    catch(e){log('check failed: '+e.message);}
    if(now()+every*minute>=end)break;
    await sleep(every*minute);
  }
}
export async function handOff(token,read=fetch){
  const r=await read(`https://api.github.com/repos/${repo}/actions/workflows/keeper.yml/dispatches`,{method:'POST',
    headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'going-keeper','content-type':'application/json'},
    body:JSON.stringify({ref:'main'})});
  if(r.status!==204)throw new Error('keeper hand-off HTTP '+r.status);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const token=process.env.GH_TOKEN;
  if(!token)throw new Error('GH_TOKEN is required');
  await keep({token,minutes:Number(process.env.KEEPER_MINUTES)||340});
  await handOff(token);
  console.log('Started the next keeper run.');
}
