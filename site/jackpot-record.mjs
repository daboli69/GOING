// Jackpot leg chances and their graded record.
// Tested on graded GOING legs (Nov–Dec 2026): Kalshi and DraftKings prices predicted results better than
// the hit-rate and TD models, and adding either model to the price did not help on later dates. The price
// slightly overstates the chance, so a small margin comes off on the log-odds scale (fit on earlier dates).
import {nflForwardTests,tdForwardStart} from './jackpot-forward.mjs';
import {implied} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';
import {findNbaJackpot,jackpotLegRange} from './nba-jackpot-engine.mjs';
import {findJackpotTickets,jackpotExposure,jackpotSetChance,pickJackpotSet} from './nfl-td-jackpot.mjs';

export {marketChance,marketMargin};

const bands=[[0,.2,'Under 20%'],[.2,.4,'20–40%'],[.4,.6,'40–60%'],[.6,.8,'60–80%'],[.8,1.01,'80% or more']];
const logLoss=(rows,key)=>-rows.reduce((sum,row)=>{
  const q=Math.min(.995,Math.max(.005,row[key]));
  return sum+(row.hit?Math.log(q):Math.log(1-q));
},0)/rows.length;
const average=(rows,key)=>rows.reduce((sum,row)=>sum+row[key],0)/rows.length;

// rows: [{market,model,hit}]. Bands follow the market chance, the estimate the jackpot now uses.
export function calibration(rows){
  if(!rows.length)return null;
  return {n:rows.length,actual:average(rows,'hit'),
    market:{mean:average(rows,'market'),logLoss:logLoss(rows,'market')},
    model:{mean:average(rows,'model'),logLoss:logLoss(rows,'model')},
    bands:bands.map(([lo,hi,label])=>{
      const sample=rows.filter(row=>row.market>=lo&&row.market<hi);
      return sample.length?{label,n:sample.length,market:average(sample,'market'),model:average(sample,'model'),actual:average(sample,'hit')}:null;
    }).filter(Boolean)};
}

const graded=leg=>leg.result==='won'||leg.result==='lost';
const byDate=legs=>{
  const dates=new Map();
  for(const leg of legs){
    if(!dates.has(leg.date))dates.set(leg.date,[]);
    dates.get(leg.date).push(leg);
  }
  return [...dates].sort((a,b)=>a[0].localeCompare(b[0]));
};
const summary=slates=>({slates:slates.length,won:slates.filter(slate=>slate.won).length,
  expected:slates.reduce((sum,slate)=>sum+slate.chance,0)});

// NBA: graded Over legs from the Suggested Parlays tracker. Fanatics prices are not archived, so the
// replay prices tickets with the tracked Kalshi and DraftKings quotes, cross-game only.
export function nbaJackpotRecord(legs,{slates=10,modelChance}){
  const usable=legs.filter(leg=>graded(leg)&&leg.side==='Over'&&leg.form?.season?.n>0&&implied(leg.price)>0&&implied(leg.price)<1);
  const rows=usable.map(leg=>({market:marketChance(leg.price,marketMargin.nba),model:modelChance(leg),hit:Number(leg.result==='won')}));
  const replay=(chance)=>byDate(usable).slice(-slates).map(([date,day])=>{
    const pool=day.map(leg=>({...leg,kind:'prop',key:leg.k,marketKey:[leg.game,leg.player,leg.stat].join('|'),
      chance:chance(leg),decimal:1/implied(leg.price)}));
    const ticket=findNbaJackpot(pool,{limit:60000,legRange:jackpotLegRange}).ticket??findNbaJackpot(pool,{limit:60000}).ticket;
    return ticket&&{date,chance:ticket.chance,decimal:ticket.decimal,won:ticket.legs.every(leg=>leg.result==='won'),
      legs:ticket.legs.map(leg=>({name:leg.name,team:leg.team,stat:leg.stat,line:leg.line,price:String(leg.price),provider:leg.provider,
        chance:leg.chance,hit:leg.result==='won',value:leg.value??null}))};
  }).filter(Boolean);
  const current=replay(leg=>marketChance(leg.price,marketMargin.nba)), previous=replay(modelChance);
  return {calibration:calibration(rows),replay:current,record:summary(current),previous:summary(previous)};
}

// NFL: graded Kalshi Anytime TD legs matched to the saved pregame TD Board. Sunday rules: three
// players from three games at +1000 or longer on the tracked prices.
export function nflJackpotRecord(legs,boards,{slates=6,fanatics=[]}={}){
  const model=new Map();
  for(const game of boards)for(const [id,,,,p,,,own] of game.players||[])model.set(game.game+'|'+id,own??p);
  const usable=legs.filter(leg=>graded(leg)&&leg.stat==='Anytime TD'&&leg.side==='Over'&&implied(leg.price)>0&&implied(leg.price)<1&&
    model.has(leg.game+'|'+leg.player));
  const rows=usable.map(leg=>({market:marketChance(leg.price,marketMargin.nflTd),model:model.get(leg.game+'|'+leg.player),hit:Number(leg.result==='won')}));
  const sundays=byDate(usable.filter(leg=>new Date(leg.date+'T12:00:00Z').getUTCDay()===0));
  const replay=(chance)=>sundays.slice(-slates).map(([date,day])=>{
    const pool=day.map(leg=>({row:{id:leg.player,game:{id:leg.game},p:{name:leg.name},team:leg.team,opp:leg.opp,anytime:model.get(leg.game+'|'+leg.player)},
      leg,price:Number(leg.price),decimal:1/implied(leg.price),chance:chance(leg)})).sort((a,b)=>b.chance-a.chance);
    const [ticket]=findJackpotTickets(pool,{limit:1});
    return ticket&&{date,chance:ticket.chance,decimal:ticket.decimal,won:ticket.legs.every(({leg})=>leg.result==='won'),
      legs:ticket.legs.map(({leg,chance})=>({name:leg.name,team:leg.team,opp:leg.opp,price:String(leg.price),chance,hit:leg.result==='won'}))};
  }).filter(Boolean);
  const current=replay(leg=>marketChance(leg.price,marketMargin.nflTd)), previous=replay(leg=>model.get(leg.game+'|'+leg.player));
  // Four-ticket sets: the old top four by hit chance against the set builder the page now uses.
  const setReplay=(pick,days=sundays.slice(-slates))=>days.map(([date,day])=>{
    const latest=new Map(day.map(leg=>[leg.game+'|'+leg.player,leg]));
    const pool=[...latest.values()].map(leg=>({row:{id:leg.player,game:{id:leg.game},p:{name:leg.name},team:leg.team,opp:leg.opp},
      leg,price:Number(leg.price),decimal:1/implied(leg.price),chance:marketChance(Number(leg.price),marketMargin.nflTd)})).sort((a,b)=>b.chance-a.chance);
    const set=pick(pool);
    return set.length&&{date,chance:jackpotSetChance(set),won:set.some(t=>t.legs.every(({leg})=>leg.result==='won')),
      players:jackpotExposure(set).size,tickets:set.length};
  }).filter(Boolean);
  const setSummary=rows=>({...summary(rows),players:rows.length?rows.reduce((s,r)=>s+r.players,0)/rows.length:0});
  const sets={current:setSummary(setReplay(pool=>pickJackpotSet(pool,{limit:4}))),previous:setSummary(setReplay(pool=>findJackpotTickets(pool,{limit:4})))};
  const forward=nflForwardTests(legs,{fanatics,sundays:setReplay(pool=>pickJackpotSet(pool,{limit:4}),sundays.filter(([date])=>date>=tdForwardStart))});
  return {calibration:calibration(rows),replay:current,record:summary(current),previous:summary(previous),sets,forward};
}

// GOING UP Suggested Parlays: how each pool decision held up against its prices. Ticket legs from the date the
// price-window ranking started are reported on their own so the change can be judged.
export const nbaPoolChange='2026-12-08';
export function nbaPoolRecord(legs,{modelChance,window={min:.655,max:.875}}){
  const usable=legs.filter(leg=>graded(leg)&&implied(leg.price)>0&&implied(leg.price)<1&&leg.form?.season?.n>0);
  const group=(label,rows)=>rows.length?{label,n:rows.length,hit:rows.filter(leg=>leg.result==='won').length/rows.length,
    price:rows.reduce((sum,leg)=>sum+implied(leg.price),0)/rows.length,
    estimate:rows.reduce((sum,leg)=>sum+marketChance(leg.price,marketMargin.nba),0)/rows.length,
    model:rows.reduce((sum,leg)=>sum+modelChance(leg),0)/rows.length,
    roi:rows.reduce((sum,leg)=>sum+(leg.result==='won'?1/implied(leg.price)-1:-1),0)/rows.length}:null;
  const pool=usable.filter(leg=>leg.decision!=='Rejected');
  const inWindow=leg=>implied(leg.price)>=window.min&&implied(leg.price)<=window.max;
  const dates=[...new Set(usable.map(leg=>leg.date))].sort();
  return {from:dates[0]??null,through:dates.at(-1)??null,change:nbaPoolChange,groups:[
    group('Ticket legs since the price-window change',usable.filter(leg=>leg.decision==='Selected'&&leg.date>=nbaPoolChange)),
    group('Ticket legs before the change',usable.filter(leg=>leg.decision==='Selected'&&leg.date<nbaPoolChange)),
    group('Pool legs priced −190 to −700',pool.filter(inWindow)),
    group('Pool legs at other prices',pool.filter(leg=>!inWindow(leg))),
    group('Rejected legs',usable.filter(leg=>leg.decision==='Rejected'))
  ].filter(Boolean)};
}
