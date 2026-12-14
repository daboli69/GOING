// Immutable pregame decision archive (schema going.decisions/1). Each tracker run records the public default
// policy's menu for a slate: every eligible leg with its price, estimate, rank score and position, the ticket the
// default settings build, and the rejected legs with their reason. A revision is appended only when the decision-
// relevant content changed, so repeated runs with the same menu cost nothing. Revisions are never edited; results
// live in the leg tracker and join on `k`. No personal settings, saved tickets or user data are recorded.

const hash=text=>{ // FNV-1a, 32 bit: a change detector, not a security hash
  let h=0x811c9dc5;
  for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h.toString(16).padStart(8,'0');
};

// legs: captured legs ({k, price, decision, cut}); score(leg) -> {estimate, rank}; policy: {id, version, settings}
export function menuRevision(legs,{now,policy,score}){
  const eligible=legs.filter(leg=>leg.decision!=='Rejected').map(leg=>{
    const s=score(leg);
    return {k:leg.k,price:String(leg.price),estimate:round(s.estimate),rank:round(s.rank),selected:leg.decision==='Selected'};
  }).sort((a,b)=>b.rank-a.rank||a.k.localeCompare(b.k)).map((leg,i)=>({...leg,position:i+1}));
  const rejected={};
  for(const leg of legs)if(leg.decision==='Rejected')(rejected[leg.cut||'Unknown']??=[]).push(leg.k);
  for(const keys of Object.values(rejected))keys.sort();
  const ticket=eligible.filter(leg=>leg.selected).map(leg=>leg.k);
  const content=JSON.stringify([policy,eligible.map(l=>[l.k,l.price,l.selected]),ticket]);
  return {schema:'going.decisions/1',decidedAt:new Date(now).toISOString(),policy,
    menuHash:hash(content),rejectedHash:hash(JSON.stringify(rejected)),eligible,ticket,rejected,
    counts:{eligible:eligible.length,rejected:legs.length-eligible.length,ticket:ticket.length}};
}

// A day's log is {schema, keys, revisions}. Leg keys are stored once in `keys`; rejected legs are lists of
// indices into it. A revision is appended when the menu or the rejected list changed; an unchanged rejected list is
// a reference to the revision that holds it. Returns the same object when nothing changed.
export function appendRevision(log,revision){
  log=log?.revisions?log:{schema:'going.decisions/1',keys:[],revisions:[]};
  const last=log.revisions.at(-1);
  if(last&&last.menuHash===revision.menuHash&&last.rejectedHash===revision.rejectedHash)return log;
  const keys=[...log.keys], index=new Map(keys.map((k,i)=>[k,i]));
  const id=k=>{if(!index.has(k)){index.set(k,keys.length);keys.push(k);}return index.get(k);};
  const holder=[...log.revisions].reverse().find(r=>r.rejectedHash===revision.rejectedHash&&r.rejected);
  const rejected=holder?null:Object.fromEntries(Object.entries(revision.rejected).map(([cut,list])=>[cut,list.map(id)]));
  const {schema,...rest}=revision;
  const stored={...rest,rejected,...(holder?{rejectedFrom:holder.revision}:{}),revision:log.revisions.length+1};
  return {...log,keys,revisions:[...log.revisions,stored]};
}

// The menu as it stood at a moment: the last revision at or before `at`, with rejected legs resolved to keys.
export function menuAt(log,at){
  const t=Date.parse(at), revs=log?.revisions||[];
  const rev=[...revs].reverse().find(r=>Date.parse(r.decidedAt)<=t);
  if(!rev)return null;
  const source=rev.rejected??revs.find(r=>r.revision===rev.rejectedFrom)?.rejected??null;
  const rejected=source&&Object.fromEntries(Object.entries(source).map(([cut,list])=>[cut,list.map(i=>log.keys[i])]));
  return {...rev,rejected};
}

function round(x){return Number.isFinite(x)?Math.round(x*1e6)/1e6:null;}
