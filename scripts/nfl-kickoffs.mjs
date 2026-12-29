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
// Copies ESPN's current spread, total and moneyline onto open games: the schedule file has them once a day. ESPN's spread is the home
// team's line (-7), the schedule's is the points the home team is favored by (7).
export function syncLines(schedule,rows,now=Date.now()){
  const byId=new Map((rows||[]).map(r=>[String(r.id),r])), num=v=>v==null||v===''?NaN:Number(v);
  let changed=0;
  for(const g of schedule){
    const r=byId.get(String(g.espn)), o=r?.odds;
    if(!o||g.sa!=null||r.status!=='FUT'||!(Date.parse(r.iso)>now))continue;
    const next={spread:0-num(o.spread),total:num(o.total),am:num(o.am),hm:num(o.hm)};
    for(const [k,v] of Object.entries(next))if(Number.isFinite(v)&&g[k]!==v){g[k]=v;changed++;}
  }
  return changed;
}
