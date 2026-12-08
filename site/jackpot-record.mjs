// Jackpot leg chances and their graded record.
// Tested on graded GOING legs (Nov–Dec 2026): Kalshi and DraftKings prices predicted results better than
// the hit-rate and TD models, and adding either model to the price did not help on later dates. The price
// slightly overstates the chance, so a small margin comes off on the log-odds scale (fit on earlier dates).
import {implied} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';
import {findNbaJackpot} from './nba-jackpot-engine.mjs';
import {findJackpotTickets} from './nfl-td-jackpot.mjs';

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
    const ticket=findNbaJackpot(pool,{limit:60000}).ticket;
    return ticket&&{date,chance:ticket.chance,decimal:ticket.decimal,won:ticket.legs.every(leg=>leg.result==='won'),
      legs:ticket.legs.map(leg=>({name:leg.name,team:leg.team,stat:leg.stat,line:leg.line,price:String(leg.price),provider:leg.provider,
        chance:leg.chance,hit:leg.result==='won',value:leg.value??null}))};
  }).filter(Boolean);
  const current=replay(leg=>marketChance(leg.price,marketMargin.nba)), previous=replay(modelChance);
  return {calibration:calibration(rows),replay:current,record:summary(current),previous:summary(previous)};
}

// NFL: graded Kalshi Anytime TD legs matched to the saved pregame TD Board. Sunday rules: three
// players from three games at +2000 or longer on the tracked prices.
export function nflJackpotRecord(legs,boards,{slates=6}={}){
  const model=new Map();
  for(const game of boards)for(const [id,,,,p] of game.players||[])model.set(game.game+'|'+id,p);
  const usable=legs.filter(leg=>graded(leg)&&leg.stat==='Anytime TD'&&leg.side==='Over'&&implied(leg.price)>0&&implied(leg.price)<1&&
    model.has(leg.game+'|'+leg.player));
  const rows=usable.map(leg=>({market:marketChance(leg.price,marketMargin.nfl),model:model.get(leg.game+'|'+leg.player),hit:Number(leg.result==='won')}));
  const sundays=byDate(usable.filter(leg=>new Date(leg.date+'T12:00:00Z').getUTCDay()===0));
  const replay=(chance)=>sundays.slice(-slates).map(([date,day])=>{
    const pool=day.map(leg=>({row:{id:leg.player,game:{id:leg.game},p:{name:leg.name},team:leg.team,opp:leg.opp,anytime:model.get(leg.game+'|'+leg.player)},
      leg,price:Number(leg.price),decimal:1/implied(leg.price),chance:chance(leg)})).sort((a,b)=>b.chance-a.chance);
    const [ticket]=findJackpotTickets(pool,{limit:1});
    return ticket&&{date,chance:ticket.chance,decimal:ticket.decimal,won:ticket.legs.every(({leg})=>leg.result==='won'),
      legs:ticket.legs.map(({leg,chance})=>({name:leg.name,team:leg.team,opp:leg.opp,price:String(leg.price),chance,hit:leg.result==='won'}))};
  }).filter(Boolean);
  const current=replay(leg=>marketChance(leg.price,marketMargin.nfl)), previous=replay(leg=>model.get(leg.game+'|'+leg.player));
  return {calibration:calibration(rows),replay:current,record:summary(current),previous:summary(previous)};
}
