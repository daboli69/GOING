// Finds scheduled NBA and NFL games the forecast feeds do not cover. The forecast pages and the feed health check share it,
// so a visitor and the maintainer are told the same thing. An unreadable schedule returns null: unknown is not "missing".
import {kickoff} from './nfl-availability.mjs';

const has=p=>Number.isFinite(p);
const began=(iso,now)=>Date.parse(iso)<=now;

export function nbaGaps(feed,slate,day,now=Date.now()){
  if(!Array.isArray(slate)||!feed?.days)return null;
  const saved=new Set((feed.days[day]||[]).filter(g=>has(g.p_home)).map(g=>String(g.gid)));
  const games=slate.map(g=>({id:String(g.id),a:g.a,h:g.h,iso:g.iso,started:g.status!=='FUT'||began(g.iso,now)}));
  return {games:games.length,missing:games.filter(g=>!saved.has(g.id))};
}

// The week of the next NFL game to kick off, counting only games still to be played.
export function nflGaps(feed,schedule,now=Date.now()){
  if(!Array.isArray(schedule)||!Array.isArray(feed?.games))return null;
  const saved=new Set(feed.games.filter(g=>has(g.forecast?.champion?.p_home)).map(g=>g.game_id));
  const open=schedule.map(g=>({id:g.id,a:g.a,h:g.h,week:g.week,season:+g.id.slice(0,4),iso:g.sa==null&&g.sh==null?kickoff(g.date,g.time):null}))
    .filter(g=>g.iso&&!began(g.iso,now)).sort((x,y)=>Date.parse(x.iso)-Date.parse(y.iso));
  const next=open[0];
  if(!next)return {games:0,missing:[]};
  const games=open.filter(g=>g.season===next.season&&g.week===next.week);
  return {week:next.week,first:next.iso,games:games.length,missing:games.filter(g=>!saved.has(g.id))};
}
