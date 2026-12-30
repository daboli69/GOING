// Runs the pick tools and decides what a run may conclude from them. Used by scripts/track.mjs; pure functions, no files.
//
// A recorded pick that a run does not find again has either been withdrawn (nobody could bet it, so it is dropped) or was
// missed because something broke (it must stay). Only a capture that is complete and succeeded can say it was withdrawn:
//   ok       the tool ran and found picks
//   empty    the tool ran and there was nothing to pick: no player it knows has a line
//   failed   the tool threw. Its picks stay as they were; the other tools carry on
// A tool that ran can still have missed picks, when a price is damaged or matches nobody: scripts/quote-check.mjs looks for that.
// Separately, a feed (prices, slate, injuries) can be incomplete for a whole sport. Then new picks and prices are still
// recorded, and nothing is dropped.

const hours=ms=>(ms/3600_000).toFixed(1)+' h';
// Why this sport's feed cannot confirm that a line is gone; an empty list means it can. `needed` holds the inputs by name, null
// for a file that is missing or unreadable.
export function feedGaps(sport,{manifest,needed={},now}){
  const gaps=Object.entries(needed).filter(([,value])=>value==null).map(([name])=>name+' is missing or unreadable');
  if(!manifest)return ['the live manifest is missing or unreadable',...gaps];
  const age=now-Date.parse(manifest.updated);
  if(!(age<2*3600_000))gaps.push('the live snapshot is '+(Number.isFinite(age)?hours(age)+' old':'undated'));
  for(const name of manifest.missing||[])if(['prices ','slate ','injuries '].some(kind=>name.startsWith(kind+sport)))gaps.push('the live snapshot reports missing '+name);
  return gaps;
}

// One job is one tool on one view: {tool, view?, games? (the only games it covers), markets, run}. `run` returns a pick for every
// player it has a line for. One its own rule leaves out carries `skip`, the reason: it is not recorded, but shows that the tool
// did match the price. Picks come back as plain data: a number that could not be worked out is null, as it is in a saved play.
export function runCapture(job){
  const {run,...about}=job;
  try{
    const all=JSON.parse(JSON.stringify(run()));
    if(!Array.isArray(all))throw new Error('no list of picks');
    const picks=all.filter(p=>!p.skip);
    return {...about,status:picks.some(p=>p.line!=null)?'ok':'empty',picks,skipped:all.filter(p=>p.skip)};
  }catch(error){return {...about,status:'failed',picks:[],skipped:[],error:error?.message||String(error)};}
}

// Which tools cannot be believed on which games ('game|tool'), and what went wrong. `games` are the ones still to start (Map by
// id).
export function judgeCaptures(captures,{games}){
  const unsure=new Set(), problems=[], ids=[...games.keys()];
  const doubt=(list,tools)=>{for(const id of list)for(const tool of tools)unsure.add(id+'|'+tool);};
  for(const c of captures)if(c.status==='failed'){
    doubt(c.games?.map(String)||ids,[c.tool]);
    problems.push({tool:c.tool,text:`${c.tool}${c.view?' ('+c.view+')':''} failed${c.games?.length===1?' on '+c.games[0]:''}: ${c.error}`});
  }
  return {unsure,problems};
}

// Has a recorded pick that this run did not find been withdrawn? Every tool that recorded it must have worked.
export const withdrawn=(p,unsure)=>!Object.keys(p.tools||{}).some(tool=>unsure.has(p.game+'|'+tool));

// The tools on a record that this run could not check, kept beside the ones that found it again. `trusted` is false when
// the whole feed was incomplete.
export const unchecked=(old,{trusted,unsure})=>Object.fromEntries(Object.entries(old?.tools||{})
  .filter(([tool])=>!trusted||unsure.has(old.game+'|'+tool)));
// An incomplete feed can leave out a price that is still posted. That does not erase the last price seen.
export const priceLost=(old,rec,trusted)=>!trusted&&old?.odds!=null&&rec.odds==null;

// One line per tool for the run log, so a change in what is captured can be seen.
export function captureSummary(captures,pending){
  return [...new Set(captures.map(c=>c.tool))].map(tool=>{
    const own=captures.filter(c=>c.tool===tool), worst=['failed','ok','empty'].find(s=>own.some(c=>c.status===s));
    return {tool,status:worst,picks:own.reduce((n,c)=>n+c.picks.filter(p=>p.line!=null).length,0),before:pending.filter(p=>p.tools?.[tool]).length};
  });
}
