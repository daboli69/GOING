// NBA Live: what a player or game line looks like at this moment. Used by scripts/nba-live.mjs, the page and the tests.
import {implied} from './math.mjs';

export const liveStats={player_points:'Points',player_rebounds:'Rebounds',player_assists:'Assists',player_threes:'Threes'};
export const statKey={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm'};
export const QUARTER=720, GAME=2880, OT=300;

// "5:32" or "32.1" left in a period -> seconds played and left in the game. Overtime adds five minutes at a time.
export function gameClock(period,clock){
  const [a,b]=String(clock??'').split(':'), left=b==null?Number(a)||0:Number(a)*60+Number(b), p=Math.max(1,Number(period)||1);
  const end=p<=4?GAME:GAME+(p-4)*OT, over=p<=4?p*QUARTER-left:end-left;
  return {played:Math.max(0,over),left:Math.max(0,end-over)};
}
// Where a player is heading. The rate blends his pregame rate (pregame number / usual minutes) with tonight's; tonight counts for more as he
// plays more, up to 30%. Minutes left follow his usual share, cut by a fifth in an 18-point game and by 15% with four or more fouls.
// Same rules as the replay in research/live-halftime (projection.py).
export function liveProjection({pre,have,minutes,usual,fouls=0,lead=0,left}){
  if(!(pre>0)||!(usual>0)||!Number.isFinite(have)||!Number.isFinite(left))return null;
  const share=Math.min(1,minutes/usual), tonight=have/Math.max(minutes,1), rate=(1-.3*share)*pre/usual+.3*share*tonight;
  const more=usual*left/GAME*(Math.abs(lead)>=18?.8:1)*(fouls>=6?0:fouls>=4?.85:1);
  return {final:have+rate*more,add:rate*more,minutesLeft:more};
}
// Kalshi's chance for the Over: halfway between its two prices. Null when they are more than 6 per 100 apart.
export function kalshiChance(over,under){
  const a=implied(over), b=implied(under);
  if(a==null||b==null||a+b-1>.06+1e-9||a+b-1<-.01-1e-9)return null;
  return (a+1-b)/2;
}
export const edge=(chance,american)=>chance==null||implied(american)==null?null:chance-implied(american);
