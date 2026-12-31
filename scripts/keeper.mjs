// GOING keeper: the in-GitHub scheduler. GitHub's cron fires only every few hours for this repository, so a single
// long job checks the PUBLIC site every 5 minutes with the same rules as the Cloudflare Worker (no overlap, no
// back-to-back runs, back off when successful runs stop changing the public data) and starts a live refresh when due.
// Before the 6-hour job limit it starts the next keeper run. workflow_dispatch from GITHUB_TOKEN is allowed to start
// workflows, so no personal token is needed. Public repository: Actions minutes are free.
import {pathToFileURL} from 'node:url';
import {check} from '../workers/freshness-watch/index.mjs';
import {easternDate} from './freshness-policy.mjs';

const repo=process.env.GITHUB_REPOSITORY||'daboli69/GOING';
const minute=60000;
// The NBA winner shadow trial needs a run 60 to 150 minutes before each tip. GitHub's cron gave it 3 to 5 of 76 runs a day, and two
// thirds of its games had no usable price. This only starts the collection on time; the trial's rules are untouched.
export const shadowDue=(slate,now)=>(slate||[]).some(g=>{const lead=Date.parse(g.iso)-now;return ['FUT','PRE'].includes(g.status)&&lead>=60*minute&&lead<=150*minute;});
export async function startShadow(token,now=Date.now(),read=fetch){
  const slate=await read(`https://goingplaybook.com/data/live/slate-nba-${easternDate(now)}.json?t=${now}`).then(r=>r.ok?r.json():null);
  if(!shadowDue(slate,now))return false;
  const r=await read(`https://api.github.com/repos/${repo}/actions/workflows/nba-winner-shadow.yml/dispatches`,{method:'POST',
    headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'going-keeper','content-type':'application/json'},
    body:JSON.stringify({ref:'main'})});
  if(r.status!==204)throw new Error('shadow trial start HTTP '+r.status);
  return true;
}
// The Book Lag and Jackpot alerts run an hour at a time, and a finished deploy starts the next run. GitHub does not pass that on when the deploy
// was started with this job's own token, so while the keeper alone was deploying (Dec 30, 5:08 to 6:05 PM ET) no alert ran. Start one when none is up.
export async function startAlerts(token,now=Date.now(),read=fetch){
  const headers={authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'going-keeper'}, base=`https://api.github.com/repos/${repo}/actions/workflows/book-lag-alerts.yml`;
  const r=await read(base+'/runs?per_page=20',{headers});
  if(!r.ok)throw new Error('alert runs HTTP '+r.status);
  const runs=(await r.json()).workflow_runs;
  if(!Array.isArray(runs))throw new Error('GitHub returned no alert runs');
  // One that just ended had no game to watch, or its successor is on the way.
  if(runs.some(x=>x.status!=='completed'||now-Date.parse(x.updated_at)<4*minute))return false;
  // test:false matters: the default sends sample cards.
  const d=await read(base+'/dispatches',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({ref:'main',inputs:{test:'false'}})});
  if(d.status!==204)throw new Error('alert start HTTP '+d.status);
  return true;
}
export async function keep({token,minutes=340,every=5,now=()=>Date.now(),sleep=ms=>new Promise(r=>setTimeout(r,ms)),run=check,shadow=async()=>false,alerts=async()=>false,log=console.log}){
  const end=now()+minutes*minute;let started=-Infinity;
  while(now()<end){
    try{log(JSON.stringify(await run({GITHUB_TOKEN:token,ENABLED:'true',TRIGGER:'keeper'})));}
    catch(e){log('check failed: '+e.message);}
    try{if(await alerts(token,now()))log('Started the price alerts.');}catch(e){log('price alerts: '+e.message);}
    if(now()-started>=15*minute)try{if(await shadow(token,now())){started=now();log('Started the NBA winner shadow trial.');}}catch(e){log('shadow trial: '+e.message);}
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
  await keep({token,shadow:startShadow,alerts:startAlerts,minutes:Number(process.env.KEEPER_MINUTES)||340});
  await handOff(token);
  console.log('Started the next keeper run.');
}
