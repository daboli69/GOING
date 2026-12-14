import {dateAdd} from './ui.mjs';
import {easternTime,goalBalance,goalReached,goalStatus,pendingOf,resolveWager,stakeChoices,wagerDay} from './going-ladders-core.mjs';
import {sportPriority} from './going-ladders-evidence.mjs';

const matching=(selected,value)=>!selected.length||selected.includes(value);
export const quoteMaxAge=45*60000;
export const freshQuote=(offer,now)=>offer.checked<=now&&now-offer.checked<=quoteMaxAge&&offer.checked<offer.tip;
// With market offers on, offers without GOING evidence join at their market probability: the paired no-vig
// price, or the one-sided break-even. Graded GOING legs hit about as often as those prices implied.
export function eligibleOffers(offers,rules,now){
  const market=rules.offers==='market';
  return offers.flatMap(o=>{
    const evidence=o.recommendable!==false, priced=market&&o.marketProbability>0&&o.marketProbability<1;
    if(!(evidence||priced)||!(freshQuote(o,now)&&o.tip>Math.max(now,rules.from)&&o.settle<=rules.until&&
      matching(rules.books,o.book)&&matching(rules.sports,o.sport)&&matching(rules.markets,o.kind)))return [];
    return [evidence?o:{...o,probability:o.marketProbability,marketOnly:true,source:'Market price only · no GOING edge'}];
  });
}

const evidenceFirst=(a,b)=>Number(b.chance>0)-Number(a.chance>0)||a.priority-b.priority||b.chance-a.chance;
const bestFirst=(a,b)=>evidenceFirst(a,b)||a.stake-b.stake||b.offer.probability-a.offer.probability||
  a.offer.tip-b.offer.tip||a.offer.key.localeCompare(b.offer.key);
const noAction={chance:0,priority:Infinity};
export const prefersWait=(wait,best)=>wait?.chance>0&&(!best||evidenceFirst(wait,best)<0);
const nextDay=time=>easternTime(dateAdd(wagerDay(time),1)+'T00:00');
const after=(bank,offer,stake,result,rules)=>resolveWager({...bank,available:bank.available-stake},
  {stake,price:offer.price},result,rules);

// Later decisions reuse the published menu as a scenario. Only current options are exhaustive on large menus.
// Group similar payouts per settlement window and retain the strongest probability in each group.
function sampleContinuations(offers){
  if(offers.length<=24)return offers;
  const candidates=new Map();
  for(const offer of offers){
    const key=[sportPriority(offer.sport),wagerDay(offer.tip),Math.ceil(offer.settle/3600000),Math.floor(8*Math.log2(1/offer.priceProbability))].join('|');
    const prior=candidates.get(key);
    if(!prior||offer.probability>prior.probability)candidates.set(key,offer);
  }
  return [...candidates.values()];
}

export function planLadder(run,offers,now=Date.now(),{steps=5,compareProtection=true,after:availableAt=now}={}){
  const rules=run.settings, start=Math.max(now,rules.from,availableAt);
  const menu=eligibleOffers(offers,rules,now);
  if(goalReached(run))return {status:'reached',menu,choices:[],wait:null};
  if(goalStatus(run)==='unconfirmed')return {status:'unconfirmed',menu,choices:[],wait:null};
  const pending=pendingOf(run);
  if(pending){
    const settle=Math.max(now,pending.offer.settle);
    const onTime=settle<=rules.until;
    const branch=result=>{
      const bank=resolveWager(run.bank,pending,result,pending.rules);
      if(!onTime)return 0;
      const next={...run,bank,wagers:run.wagers.map(w=>w===pending?{...w,result,settled:settle,after:bank}:w)};
      return planLadder(next,offers,now,{steps:Math.max(0,steps-1),compareProtection:false,after:settle+1}).bestChance??Number(goalReached(next));
    };
    const p=pending.offer.probability,r=pending.offer.refund??0;
    return {status:'pending',menu,choices:[],wait:null,bestChance:p*branch('won')+(1-p-r)*branch('lost')+(r?r*branch('push'):0)};
  }
  if(start>=rules.until)return {status:'expired',menu,choices:[],wait:null};
  if(steps<=0)return {status:'noPath',menu,choices:[],wait:null,bestChance:0};
  if(!run.bank.available)return {status:'noFunds',menu,choices:[],wait:null};
  const daily=rules.frequency==='daily';
  const usedDay=daily&&run.wagers.some(w=>wagerDay(w.at)===wagerDay(start));
  const modelMenu=sampleContinuations(menu);
  // Group by Eastern date so a daily action cannot consume tomorrow's slot with today's price.
  const days=new Map(), offersByDay=new Map();
  const dayFor=time=>{
    if(!days.has(time))days.set(time,wagerDay(time));
    return days.get(time);
  };
  for(const offer of modelMenu){
    const day=dayFor(offer.tip), rows=offersByDay.get(day)??[];
    rows.push(offer);
    offersByDay.set(day,rows);
  }
  const choicesFor=(rows,time)=>rows.filter(o=>o.tip>time&&dayFor(o.tip)===dayFor(time));
  const nextWindow=(rows,time)=>rows.find(o=>o.tip>time)?.tip;
  const sorted=[...modelMenu].sort((a,b)=>a.tip-b.tip);
  const allSorted=[...menu].sort((a,b)=>a.tip-b.tip);
  const decisionTime=new Map(modelMenu.map(offer=>[offer,daily?Math.max(offer.settle+1,nextDay(offer.tip)):offer.settle+1]));
  const current=choicesFor(menu,start);
  const exact=modelMenu===menu;
  const horizon=exact?steps:Math.min(steps,3);
  const nextDays=new Map();
  const dayAfter=time=>{
    const key=dayFor(time);
    if(!nextDays.has(key))nextDays.set(key,nextDay(time));
    return nextDays.get(key);
  };

  function projection(settings,initial=run.bank){
    const memo=new Map();
    const finish=(bank,offer,stake,left)=>{
      const time=decisionTime.get(offer)??(daily?Math.max(offer.settle+1,dayAfter(offer.tip)):offer.settle+1);
      const win=after(bank,offer,stake,'won',settings);
      const p=offer.probability, r=offer.refund??0;
      if(left===1)return goalBalance(win,settings)>=settings.goal?p:0;
      const lose=after(bank,offer,stake,'lost',settings);
      return p*value(win,time,left-1).chance+(1-p-r)*value(lose,time,left-1).chance+(r?r*value(bank,time,left-1).chance:0);
    };
    function value(bank,time,left){
      if(goalBalance(bank,settings)>=settings.goal)return {chance:1,priority:0};
      if(left<=0||time>=settings.until||bank.available<=0)return noAction;
      // Advance over empty dates. Preserve the next tip's last pregame instant for a future decision.
      const tip=nextWindow(sorted,time);
      if(!tip)return noAction;
      time=Math.max(time,tip-1);
      const key=[bank.available,bank.protected,bank.recovered,time,left].join('|');
      if(memo.has(key))return memo.get(key);
      const tomorrow=dayAfter(time);
      const later=nextWindow(sorted,tomorrow-1);
      let best=later?value(bank,Math.max(tomorrow,later-1),left):noAction;
      const available=choicesFor(offersByDay.get(dayFor(time))??[],time);
      for(const offer of available){
        for(const stake of stakeChoices(bank.available,settings)){
          const candidate={chance:finish(bank,offer,stake,left),priority:sportPriority(offer.sport)};
          if(evidenceFirst(candidate,best)<0)best=candidate;
        }
      }
      memo.set(key,best);
      return best;
    }
    const actions=usedDay?[]:current.flatMap(offer=>stakeChoices(initial.available,settings).map(stake=>({
      offer,stake,priority:sportPriority(offer.sport),chance:finish(initial,offer,stake,horizon),
      win:after(initial,offer,stake,'won',settings),loss:after(initial,offer,stake,'lost',settings)
    }))).sort(bestFirst);
    const later=usedDay?dayAfter(start):(current.length?Math.min(...current.map(o=>o.tip)):start);
    const tip=nextWindow(allSorted,later), time=tip?Math.max(later,tip-1):null;
    let waitChoice=time==null?noAction:value(initial,time,horizon);
    if(time!=null)for(const offer of choicesFor(menu,time)){
      for(const stake of stakeChoices(initial.available,settings)){
        const candidate={chance:finish(initial,offer,stake,horizon),priority:sportPriority(offer.sport)};
        if(evidenceFirst(candidate,waitChoice)<0)waitChoice=candidate;
      }
    }
    const wait={time,...waitChoice};
    const best=prefersWait(wait,actions[0])?wait:actions[0]??noAction;
    return {actions,wait,best:best.chance};
  }
  const estimate=projection(rules);
  const less=estimate.actions.find(a=>a.stake<stakeChoices(run.bank.available,rules)[0])??null;
  const configured=estimate.actions.find(a=>a.stake===stakeChoices(run.bank.available,rules)[0])??null;
  const unprotected=compareProtection&&(rules.protectMode!=='none'||(!run.wagers.length&&rules.upfront>0))?
    projection({...rules,protectMode:'none'},run.wagers.length?run.bank:{...run.bank,available:rules.initial,protected:0}).best:null;
  return {status:estimate.best>0?'path':'noPath',menu,choices:estimate.actions,wait:estimate.wait,less,configured,unprotected,
    best:estimate.actions[0]??null,bestChance:estimate.best,steps:horizon,exact,usedDay};
}
