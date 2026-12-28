import {dayET} from './propline.mjs';

const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit'});
// Copies ESPN's kickoff onto GOING's open games, matched by ESPN's own game id. Returns how many changed. A game ESPN has not
// timed yet is marked tbd: its date can be right while its time is only a placeholder.
export function syncKickoffs(schedule,events){
  const byId=new Map(events.map(e=>[String(e.id),e]));
  let changed=0;
  for(const g of schedule){
    const e=byId.get(String(g.espn)), at=Date.parse(e?.date);
    if(!e||g.sa!=null||!Number.isFinite(at))continue;
    const timed=e.competitions?.[0]?.timeValid!==false;
    const next=timed?{date:dayET(at),time:clock.format(at),tbd:undefined}:{date:g.date,time:g.time,tbd:true};
    if(next.date===g.date&&next.time===g.time&&!!next.tbd===!!g.tbd)continue;
    Object.assign(g,next);if(!g.tbd)delete g.tbd;
    changed++;
  }
  return changed;
}
