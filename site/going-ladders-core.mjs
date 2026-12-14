import {dateAdd,dateKey} from './ui.mjs';
import {americanNumber,impliedProb} from './track-core.mjs';

export const outcomes={won:'Win',lost:'Loss',push:'Push',void:'Void'};
export const multiplier=price=>1/impliedProb(price);
export const payout=(stake,price)=>Math.round(stake*multiplier(price));
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const maxCash=100_000_000;
const staking=['full','fixed','percent'];
const protection=['none','profit-fixed','profit-percent','return-percent','recover'];

export function weekendPreset(now=Date.now()){
  // Build Eastern wall times explicitly, including weekends that cross a DST change.
  const day=dateKey(new Date(now)), weekday=new Date(day+'T12:00Z').getUTCDay();
  const friday=dateAdd(day,weekday===6?-1:weekday===0?-2:5-weekday);
  return {name:'Weekend ladder',initial:2000,goal:100000,from:easternTime(friday+'T00:00'),
    until:easternTime(dateAdd(friday,2)+'T23:59')+59999,frequency:'daily',stakeMode:'full',stakeValue:100,
    upfront:0,protectMode:'none',protectValue:0,countProtected:true,sports:[],books:[],markets:[],offers:'evidence'};
}

const eastern=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const easternInput=time=>eastern.format(time).replace(' ','T');
export function easternTime(value){
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return NaN;
  const utc=Date.parse(value+'Z');
  if(!Number.isFinite(utc))return NaN;
  return [4,5].map(hours=>utc+hours*3600000).find(time=>easternInput(time)===value)??NaN;
}

export function validateSettings(s){
  if(!s.name?.trim()||s.name.length>60)return 'Enter a name of up to 60 characters.';
  if(!integer(s.initial,1,maxCash)||!integer(s.goal,1,maxCash))return 'Enter a starting bankroll and target between $0.01 and $1,000,000.';
  if(!integer(s.upfront,0,s.initial))return 'Upfront protection must fit inside the starting bankroll.';
  if(!Number.isFinite(s.from)||!Number.isFinite(s.until)||s.until<=s.from)return 'Choose valid Eastern times and put the deadline after the start.';
  if(s.offers!=null&&!['evidence','market'].includes(s.offers))return 'Choose which offers the plan may use.';
  if(!['daily','sequential'].includes(s.frequency)||!staking.includes(s.stakeMode)||!protection.includes(s.protectMode))return 'Choose valid ladder rules.';
  if(s.stakeMode==='fixed'&&!integer(s.stakeValue,1,maxCash)||s.stakeMode==='percent'&&!integer(s.stakeValue,1,100))return 'Enter a positive stake amount or a whole percentage from 1 to 100.';
  if(s.protectMode==='profit-fixed'&&!integer(s.protectValue,0,maxCash)||
    s.protectMode.endsWith('percent')&&!integer(s.protectValue,0,100))return 'Enter a valid protection amount or a whole percentage from 0 to 100.';
  return null;
}

export function newLadder(settings,now=Date.now(),id=String(now)){
  if(validateSettings(settings))return null;
  return {id,settings,bank:{available:settings.initial-settings.upfront,protected:settings.upfront,recovered:false},
    wagers:[],edits:[],created:now};
}

export const pendingOf=run=>run.wagers.find(w=>!w.result);
// At fair prices total cash is a martingale, so no betting plan reaches the goal more often than cash/goal.
export const fairCeiling=(bank,goal)=>Math.min(1,(bank.available+bank.protected)/goal);
export const goalBalance=(bank,settings)=>bank.available+(settings.countProtected?bank.protected:0);
const easternDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
export const wagerDay=time=>easternDate.format(time);
export function goalReached(run){
  const s=run.settings;
  if(run.created<=s.until&&s.initial-(s.countProtected?0:s.upfront)>=s.goal)return true;
  return run.wagers.some(w=>w.settled>=s.from&&w.settled<=s.until&&goalBalance(w.after,s)>=s.goal);
}

// A wager that reached the goal but whose settlement time was not reported (settledFrom 'Time checked') and was
// recorded after the deadline may still have settled in time: the game started before the deadline. Such a ladder is
// 'unconfirmed' until the time is known, never counted as missed or reached on the check time alone.
export function goalStatus(run){
  if(goalReached(run))return 'reached';
  const s=run.settings;
  const maybe=run.wagers.some(w=>w.settledFrom==='Time checked'&&w.settled>s.until&&
    (w.offer?.tip??Infinity)<=s.until&&goalBalance(w.after,s)>=s.goal);
  return maybe?'unconfirmed':'not_reached';
}

export function amendSettings(run,settings,now){
  const next={...settings,initial:run.settings.initial,upfront:run.settings.upfront};
  if(validateSettings(next))return null;
  return {...run,settings:next,edits:[...run.edits,{at:now,previous:run.settings}]};
}

export function stakeChoices(balance,s){
  const stake=s.stakeMode==='full'?balance:s.stakeMode==='fixed'?Math.min(balance,s.stakeValue):Math.floor(balance*s.stakeValue/100);
  return [...new Set([stake,Math.floor(stake/2)].filter(x=>x>0))];
}

export function resolveWager(bank,wager,result,rules){
  const returned=result==='won'?payout(wager.stake,wager.price):result==='lost'?0:wager.stake;
  const profit=Math.max(0,returned-wager.stake);
  const balance=bank.available+returned;
  let saved=0, recovered=bank.recovered;
  if(result==='won'){
    if(rules.protectMode==='profit-fixed')saved=Math.min(profit,rules.protectValue);
    if(rules.protectMode==='profit-percent')saved=Math.floor(profit*rules.protectValue/100);
    if(rules.protectMode==='return-percent')saved=Math.floor(returned*rules.protectValue/100);
    const principal=Math.max(0,rules.initial-bank.protected);
    if(rules.protectMode==='recover'&&!recovered&&balance>=principal){
      saved=principal;
      recovered=true;
    }
  }
  return {available:balance-saved,protected:bank.protected+saved,recovered,returned,saved};
}

export function canPlace(run,now){
  const {settings:s,bank,wagers}=run;
  return !pendingOf(run)&&!goalReached(run)&&now>=s.from&&now<s.until&&bank.available>0&&
    (s.frequency!=='daily'||!wagers.some(w=>wagerDay(w.at)===wagerDay(now)));
}

export function recordWager(run,offer,stake,rawPrice,now){
  const price=confirmedPrice(rawPrice);
  if(!canPlace(run,now)||!integer(stake,1,run.bank.available)||!price||!(offer.tip>now&&offer.settle<=run.settings.until))return null;
  const bank={...run.bank,available:run.bank.available-stake};
  const wager={id:String(now),at:now,offer,stake,price,rules:{...run.settings}};
  return {...run,bank,wagers:[...run.wagers,wager]};
}

export function confirmWagerPrice(run,id,rawPrice,now){
  const pending=pendingOf(run), price=confirmedPrice(rawPrice);
  if(!pending||pending.id!==id||!price||pending.offer.tip<=now)return null;
  const change={at:now,previous:pending.price};
  return {...run,wagers:run.wagers.map(w=>w===pending?{...w,price,priceChanges:[...(w.priceChanges??[]),change]}:w)};
}

function confirmedPrice(raw){
  const value=String(raw).trim();
  return /^(?:[+-]?\d{3,7}|even)$/i.test(value)?americanNumber(value):null;
}

export function settleWager(run,id,result,now,source,settled=now,settledFrom){
  const pending=pendingOf(run);
  if(!pending||pending.id!==id||!Object.hasOwn(outcomes,result)||!Number.isFinite(settled)||settled<pending.at||settled>now)return null;
  const {returned,saved,...bank}=resolveWager(run.bank,pending,result,pending.rules);
  const settlement={result,settled,recorded:now,source,returned,saved,after:bank,...(settledFrom?{settledFrom}:{})};
  return {...run,bank,wagers:run.wagers.map(w=>w===pending?{...w,...settlement}:w)};
}
