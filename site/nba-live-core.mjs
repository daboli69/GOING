// NBA Live: what a player or game line looks like at this moment. Used by scripts/nba-live.mjs, the page and the tests.
import {implied} from './math.mjs';

export const liveStats={player_points:'Points',player_rebounds:'Rebounds',player_assists:'Assists',player_threes:'Threes',player_points_rebounds_assists:'Pts+Reb+Ast',player_steals:'Steals',player_blocks:'Blocks'};
export const statKey={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm','Pts+Reb+Ast':'pra'};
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
// How likely `add` more expected points (or rebounds...) turn into at least the number needed to pass the line. The spread of each stat is
// the one used in the replay (research/live-halftime/projection.py).
const spread={Points:1.9,Rebounds:1.25,Assists:1.25,Threes:1.05};
export function chanceToPass({add,have,line,stat}){
  const phi=spread[stat], need=Math.floor(line-have)+1;
  if(!phi||!Number.isFinite(add))return null;
  if(need<=0)return 1;
  if(!(add>0))return 0;
  const r=add/(phi-1);let p=Math.exp(-r*Math.log(phi)), under=0;
  for(let i=0;i<need;i++){under+=p;p*=(r+i)/(i+1)*(1-1/phi);}
  return Math.min(1,Math.max(0,1-under));
}
// A target (the gold card): GOING's projection beats the price by 5 or more per 100 and Kalshi's chance beats it too, on a price that was
// confirmed twice. Written down before the first one was logged: research/live-targets/PREREG.md. Do not change it while its test runs.
export const TARGET={since:'2026-12-28',going:.05,kalshi:.005,price:[.2,.75],usual:18,fouls:3,lead:18,early:360,late:360,stats:['Points','Rebounds','Assists','Threes'],bar:{bets:100,games:20,t:3}};
export function targetOf(p,{lead,played,left},rule=TARGET){
  if(!rule.stats.includes(p.stat)||p.idle||p.heading==null||!(p.usual>=rule.usual)||p.pf>rule.fouls||Math.abs(lead)>=rule.lead||played<rule.early||left<rule.late)return null;
  let best=null;
  for(const at of [p.at,...p.now].filter(Boolean))for(const [key,side] of [['over','Over'],['under','Under']]){
    const o=at[key], over=chanceToPass({add:p.heading-p.have,have:p.have,line:at.line,stat:p.stat}), going=side==='Over'?over:1-over;
    for(const book of o.held??[]){
      const need=implied(o.prices[book]);
      if(over==null||need==null||o.chance==null||need<rule.price[0]||need>rule.price[1]||going-need<rule.going||o.chance-need<rule.kalshi)continue;
      if(!best||going-need>best.going-best.need)best={side,line:at.line,book,american:o.prices[book],need:+need.toFixed(3),going:+going.toFixed(3),kalshi:o.chance};
    }
  }
  return best;
}
// The stronger Fanatics targets: Kalshi's chance beats the price by 3 or more per 100, before the fourth quarter. A mark on the card, not a
// change to the rule above. Written down before its record starts: end of research/live-targets/PREREG.md.
export const BACKED={since:'2026-12-31',book:'Fanatics',kalshi:.03,quarters:3};
export const isBacked=(t,quarter)=>t?.book===BACKED.book&&t.kalshi-t.need>=BACKED.kalshi-1e-9&&quarter>=1&&quarter<=BACKED.quarters;
// "6:49 - 4th", "End of 1st", "Halftime", "Q3 5:00" and "OT" in the log.
export const quarterOf=when=>/half/i.test(when??'')?2:/\d*OT\b/i.test(when??'')?5:Number(/\bQ(\d)|(\d)(?:st|nd|rd|th)\b/.exec(when??'')?.slice(1).find(Boolean))||null;
export const backedPicks=picks=>picks.filter(p=>p.day>=BACKED.since&&isBacked(p,quarterOf(p.when)));
// Won minus needed over the graded targets, with t by game.
export function targetRecord(picks){
  const done=picks.filter(p=>p.won===0||p.won===1), games=new Map(), n=done.length, d=p=>p.won-p.need, mean=n?done.reduce((s,p)=>s+d(p),0)/n:null;
  for(const p of done)(games.get(p.game)??games.set(p.game,[]).get(p.game)).push(d(p)-mean);
  const k=games.size, se=k>1?Math.sqrt([...games.values()].reduce((s,l)=>s+l.reduce((x,y)=>x+y,0)**2,0)*k/(k-1))/n:null;
  return {n,won:done.filter(p=>p.won).length,needed:done.reduce((s,p)=>s+p.need,0),claimed:+done.reduce((s,p)=>s+(p.going??0),0).toFixed(2),units:+done.reduce((s,p)=>s+(p.won?(p.american>0?p.american/100:-100/p.american):-1),0).toFixed(2),games:k,t:se?+(mean/se).toFixed(2):null};
}
