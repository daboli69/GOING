// Freshness policy shared by the GitHub delivery check (scripts/watch-delivery.mjs) and the Cloudflare scheduler
// (workers/freshness-watch). Pure functions only: no network, no clock reads, so every failure mode is testable.
//
// Targets are the maximum age a visitor should see. They are set by what the pipeline can deliver: one refresh run
// takes about 4 minutes and is started at most every 15 minutes, so 20 to 25 minutes is the honest floor for anything
// published as a static snapshot. Live scores are read by the browser directly from ESPN and are not in this list.
export const minute=60000;
export const targets=[
  // [pattern on the live file name, maximum age in minutes, label]
  [/^slate-(nba|nhl)-/, 25, 'schedules and scores snapshot'],
  [/^injuries-/, 25, 'injury reports'],
  [/^nba-main-lines-/, 25, 'NBA DraftKings main props'],
  [/^odds-/, 25, 'sportsbook prices'],
  [/^nhl-lineups-/, 25, 'NHL lineups'],
];
export const publicationTarget=25;   // the manifest itself
export const lineupLead=180*minute;
const eastern=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const easternDate=now=>eastern.format(new Date(now));
export const activeStates=new Set(['queued','in_progress','waiting','pending','requested']);

// manifest: parsed data/live/manifest.json (or null). feeds: manifest.feeds = {file: {retrievedAt, status}}.
// Returns ages in minutes and the list of stale feeds. A timestamp in the future (beyond 2 minutes of clock skew) is
// treated as invalid, never as fresh.
export function assessFreshness(manifest,now){
  const age=stamp=>{const t=Date.parse(stamp);return Number.isFinite(t)&&t<=now+2*minute?(now-t)/minute:null;};
  const published=age(manifest?.updated);
  const stale=[];
  if(published==null)stale.push({feed:'manifest',label:'public live snapshot',age:null,target:publicationTarget,reason:'missing or invalid timestamp'});
  else if(published>publicationTarget)stale.push({feed:'manifest',label:'public live snapshot',age:published,target:publicationTarget,reason:'not republished'});
  const feeds=manifest?.feeds&&typeof manifest.feeds==='object'?manifest.feeds:{};
  const today=easternDate(now);
  for(const [file,info] of Object.entries(feeds)){
    const rule=targets.find(([re])=>re.test(file));
    const day=/(\d{4}-\d\d-\d\d)/.exec(file)?.[1];
    if(!rule||info?.expected===false||day&&day<today)continue;   // earlier slates are history, not live feeds
    // A later day's prices that were never posted (source returned no slate or no markets yet) are not stale: books and
    // Kalshi post them on the day. Treating them as stale made the scheduler start a recovery run every 15 minutes all night.
    // An empty file whose one market failed is saved as 'kept' with no retrieval time; that is also "never posted".
    if(day&&day>today&&info?.retrievedAt==null)continue;
    // NHL lineups go up on game day. Until three hours before the first puck drop, none posted yet is normal.
    const first=Date.parse(manifest?.nhl?.firstStart);
    if(file.startsWith('nhl-lineups-')&&info?.status==='missing'&&Number.isFinite(first)&&first-now>lineupLead)continue;
    const a=age(info?.retrievedAt);
    if(a==null)stale.push({feed:file,label:rule[2],age:null,target:rule[1],reason:info?.status==='missing'?'source failed and no earlier copy':'never retrieved successfully'});
    else if(a>rule[1])stale.push({feed:file,label:rule[2],age:a,target:rule[1],reason:info.status==='kept'?'source failed; previous data kept':'old'});
  }
  // Partial price files were refreshed but some markets failed; reported, not treated as stale.
  const warnings=Object.entries(feeds).filter(([,info])=>info?.status==='partial').map(([file])=>file);
  return {published,stale,warnings,fresh:stale.length===0};
}

// Should a refresh be started? runs: recent deploy.yml runs from the GitHub API (newest first).
// - 'fresh': nothing stale. 'active': a run is already queued or running. 'cooldown': a recovery was requested
//   recently. 'escalate': the last `attempts` recoveries all succeeded but the public data is still stale, so more
//   runs will not help and a person must look. 'recover': start one.
export function refreshDecision(freshness,runs,now,{marker='GOING freshness recovery',cooldown=14*minute,attempts=3}={}){
  if(freshness.fresh)return {action:'fresh'};
  if(runs.some(run=>activeStates.has(run.status)))return {action:'active'};
  const recoveries=runs.filter(run=>run.display_title===marker);
  if(recoveries.some(run=>Date.parse(run.created_at)>now-cooldown))return {action:'cooldown'};
  const recent=recoveries.slice(0,attempts);
  const sinceSuccess=Date.parse(recent.at(-1)?.updated_at);
  // Every stale item is one the recoveries did not touch: still without a time, or older than the first of them.
  const untouched=s=>s.age==null?s.feed!=='manifest':s.age*minute>now-sinceSuccess;
  if(recent.length===attempts&&recent.every(run=>run.conclusion==='success')&&now-sinceSuccess<3*60*minute&&
    freshness.stale.every(untouched))return {action:'escalate'};
  return {action:'recover'};
}

export function describe(freshness){
  return freshness.stale.map(s=>`${s.label} (${s.feed}): ${s.age==null?'no valid time':Math.round(s.age)+' min old'}, target ${s.target} min, ${s.reason}`);
}

// The Cloudflare scheduler's rule: keep the snapshot on a steady cadence, independent of GitHub's own schedule.
// - 'active': a run is queued or running (never overlap; GitHub's `pages` concurrency group also queues).
// - 'fresh': the snapshot is younger than `cadence` and no feed is stale.
// - 'recent': some run of any kind started less than `gap` ago.
// - 'backoff': the last 3 completed runs all succeeded, yet the public snapshot is older than all of them. More runs
//   will not help (Pages or CDN delivery is failing); start at most one an hour and let the GitHub check report it.
// - 'dispatch': start one live refresh.
export function schedulerDecision(freshness,runs,now,{cadence=14*minute,gap=12*minute,backoff=60*minute}={}){
  if(runs.some(run=>activeStates.has(run.status)))return {action:'active'};
  const published=freshness.published;
  if(freshness.fresh&&published!=null&&published*minute<cadence)return {action:'fresh'};
  const created=runs.map(run=>Date.parse(run.created_at)).filter(Number.isFinite);
  const last=created.length?Math.max(...created):-Infinity;
  if(now-last<gap)return {action:'recent'};
  const done=runs.filter(run=>run.status==='completed').slice(0,3);
  const stuck=done.length===3&&done.every(run=>run.conclusion==='success')&&published!=null&&
    done.every(run=>now-Date.parse(run.updated_at)<published*minute);
  if(stuck&&now-last<backoff)return {action:'backoff'};
  return {action:'dispatch'};
}

// Status of a price file written by scripts/live.mjs. 'fresh': every requested market answered. 'partial': some did,
// and new quotes are in the file. 'kept': every request failed, so the file holds only earlier quotes (at most two
// hours old) and keeps its earlier retrieval time.
export function priceStatus(rows,failed,now){
  if(!failed.length)return 'fresh';
  return rows.some(q=>now-Date.parse(q.capturedAt)<10*minute)?'partial':'kept';
}
