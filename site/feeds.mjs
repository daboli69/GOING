// Shapes shared by the browser and scripts/live.mjs, so a live ESPN fallback and the published snapshot look identical.
export const ESPN='https://site.api.espn.com/apis/site/v2/sports';
export const sportPath={nfl:'football/nfl',nba:'basketball/nba',nhl:'hockey/nhl'};
export function scoreboard(j,s){
  const norm=t=>s==='nhl'?({TB:'TBL',LA:'LAK',SJ:'SJS',NJ:'NJD',WSH:'WSH',UTAH:'UTA',MON:'MTL'}[t]||t):t;
  return (j.events||[]).map(e=>{
    const c=e.competitions?.[0], a=c?.competitors?.find(x=>x.homeAway==='away'),h=c?.competitors?.find(x=>x.homeAway==='home');
    if(!a||!h)return null;
    const od=c.odds?.[0], status=e.status?.type;
    return {id:e.id,iso:e.date,a:norm(a.team.abbreviation),h:norm(h.team.abbreviation),status:status?.completed?'FINAL':status?.state==='in'?'LIVE':'FUT',
      sa:a.score==null?null:Number(a.score),sh:h.score==null?null:Number(h.score),venue:c.venue?.fullName,tv:c.broadcasts?.flatMap(b=>b.names||[])[0],
      odds:od?{provider:od.provider?.name,details:od.details,total:od.overUnder,spread:od.spread,am:od.moneyline?.away?.close?.odds,hm:od.moneyline?.home?.close?.odds,
      ao:od.pointSpread?.away?.close?.odds,ho:od.pointSpread?.home?.close?.odds,over:od.total?.over?.close?.odds,under:od.total?.under?.close?.odds}:null};
  }).filter(Boolean).sort((a,b)=>a.iso.localeCompare(b.iso)||a.a.localeCompare(b.a));
}
export function nhlSlate(j,espn,date){
  const odds=scoreboard(espn||{},'nhl');
  if(!j)return odds;
  return (j.games||[]).map(g=>({id:String(g.id),iso:g.startTimeUTC,date,a:g.awayTeam.abbrev,h:g.homeTeam.abbrev,sa:g.awayTeam.score,sh:g.homeTeam.score,status:g.gameState,
    venue:g.venue?.default,tv:g.tvBroadcasts?.find(x=>x.countryCode==='US')?.network,odds:odds.find(x=>x.a===g.awayTeam.abbrev&&x.h===g.homeTeam.abbrev)?.odds||null}));
}
// ESPN keeps "Out" from a player's last game even after he is questionable for the next one, which only its fantasy status shows.
const daysOfWeek=['sun','mon','tue','wed','thu','fri','sat'], dayAt=ms=>new Date(new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms)+'T12:00Z');
export function injuryStatus(x,now=Date.now()){
  const fantasy=x.details?.fantasyStatus?.abbreviation, note=String(x.shortComment||'');
  if(x.status!=='Out'||!['GTD','QUESTIONABLE','DOUBTFUL'].includes(fantasy))return x.status;
  const next=fantasy==='DOUBTFUL'?'Doubtful':'Questionable', at=Date.parse(x.date);
  // The note is newer than the fantasy status, so its own word wins.
  const said=note.match(/\b(questionable|probable|doubtful)\b/i);
  if(said)return said[1][0].toUpperCase()+said[1].slice(1).toLowerCase();
  if(!Number.isFinite(at))return x.status;
  // "Ruled out for Sunday's game" holds through that Sunday.
  const reported=dayAt(at), named=note.match(/\b(?:out|miss|sit|play)\b.*?\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*day/i);
  const until=+reported+(named?(daysOfWeek.indexOf(named[1].toLowerCase())-reported.getUTCDay()+7)%7:0)*864e5;
  return until<+dayAt(now)?next:x.status;
}
export function compactInjuries(j,now=Date.now()){
  return Object.fromEntries((j.injuries||[]).map(t=>[t.displayName,(t.injuries||[]).map(x=>({name:x.athlete?.displayName,pos:x.athlete?.position?.abbreviation,
    status:injuryStatus(x,now),date:x.date,detail:x.shortComment})).filter(x=>x.name)]));
}
