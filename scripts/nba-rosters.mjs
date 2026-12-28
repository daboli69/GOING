// Current NBA rosters from ESPN's public team feed. Box scores only show a traded player's new team after his first game there.
import {ESPN,sportPath} from '../site/feeds.mjs';

export const teamIds=Array.from({length:30},(_,i)=>i+1);
// {player id: team code}, or null when any team is missing or looks incomplete: a half-read league would move nobody or the wrong people.
export function rosterMap(payloads,known){
  const players={}, codes=new Set();
  for(const p of payloads){
    const code=p?.team?.abbreviation, list=p?.athletes;
    if(!known.has(code)||!Array.isArray(list)||list.length<10)return null;
    codes.add(code);
    for(const a of list)if(a?.id)players[a.id]=code;
  }
  return codes.size===30?players:null;
}
export async function nbaRosters(json,known){
  const out=[];
  for(let i=0;i<30;i+=10)out.push(...await Promise.all(teamIds.slice(i,i+10).map(id=>json(`${ESPN}/${sportPath.nba}/teams/${id}/roster`))));
  return rosterMap(out,known);
}
