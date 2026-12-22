import {implied} from './math.mjs';
import {marketCap} from './market-chance.mjs';
import {defaults,evaluate,tdMarkets} from './nfl-parlay-engine.mjs';
import {legKey} from './parlay-core.mjs';
import {nflName} from './nfl-availability.mjs';

const tolerance=1e-10;
const screening={...defaults,skipTickets:false,requireValue:false,minOdds:1.01};
const weekday=new Intl.DateTimeFormat('en-US',{weekday:'short',timeZone:'UTC'});

export function targetSlateKey(game){
  const time=/^(\d{1,2}):([0-5]\d)$/.exec(game.time??'');
  return /^\d{4}-\d{2}-\d{2}$/.test(game.date??'')&&time&&Number(time[1])<24?
    game.date+'|'+time[1].padStart(2,'0'):null;
}

export function targetSlates(games){
  const windows=new Map();
  for(const game of games){
    const key=targetSlateKey(game);
    if(!key)continue;
    if(!windows.has(key))windows.set(key,[]);
    windows.get(key).push(game);
  }
  return [...windows.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,games])=>{
    const [date,hour]=key.split('|'), h=Number(hour);
    const minutes=[...new Set(games.map(g=>g.time.split(':')[1]))];
    const time=(h%12||12)+(minutes.length===1&&minutes[0]!=='00'?':'+minutes[0]:'')+' '+(h<12?'AM':'PM')+' ET';
    return {key,games,label:weekday.format(new Date(date+'T12:00:00Z'))+' '+time};
  });
}

export function targetAmerican(value){
  const text=String(value??'').trim();
  const amount=Number(text);
  return /^[+-]?\d+$/.test(text)&&Number.isSafeInteger(amount)&&Math.abs(amount)>=100?amount:null;
}

const quoteGroup=q=>[q.date,q.a,q.h,nflName(q.player),q.market,q.provider].join('|');
export function targetQuotes(main,alternates){
  const reference=new Map(main.filter(q=>Number.isFinite(q.line)).map(q=>[quoteGroup(q),q.line]));
  const easier=(alternates||[]).flatMap(q=>{
    const mainLine=reference.get(quoteGroup(q));
    if(!(q.line<mainLine)||q.over==null)return [];
    return [{...q,under:null,alternate:true,referenceLine:mainLine}];
  });
  return [...main,...easier];
}

export function targetProps(rows,now=Date.now(),{includeAlternates=true}={}){
  // A gamecast can publish only a subset of inactives. Require explicit resolution of a questionable player.
  const input=rows.filter(row=>row.quote.line%1===.5&&(includeAlternates||!row.quote.alternate)&&!row.status);
  const {eligible}=evaluate(input,screening,{now});
  const byKey=new Map();
  for(const leg of eligible){
    // Exchange "No TD" contracts are generally unavailable as sportsbook parlay legs.
    if(tdMarkets.has(leg.stat)&&leg.side==='Under')continue;
    if(targetAmerican(leg.price)==null||!(leg.chance>0&&leg.chance<1))continue;
    const key=legKey(leg), prior=byKey.get(key);
    // A repriced line uses the latest quote, with the higher payout breaking a timestamp tie.
    const candidate={...leg,chance:marketCap(leg.chance,leg.fair),key,decimal:1/implied(leg.price)};
    if(!prior||Date.parse(candidate.capturedAt)>Date.parse(prior.capturedAt)||
      candidate.capturedAt===prior.capturedAt&&candidate.decimal>prior.decimal)byKey.set(key,candidate);
  }
  return [...byKey.values()];
}

export function targetTicket(legs){
  const games=new Set(), players=new Set();
  let decimal=1, chance=1, quality=0;
  for(const leg of legs){
    if(!leg||games.has(leg.game)||players.has(leg.player))return null;
    games.add(leg.game); players.add(leg.player);
    decimal*=leg.decimal; chance*=leg.chance; quality+=leg.score;
  }
  return {legs,decimal,chance,quality};
}

export const reachesTarget=(ticket,minimum)=>ticket?.legs.length>=2&&Math.log(ticket.decimal)+tolerance>=Math.log(minimum);
const compare=(a,b)=>Math.abs(a.chance-b.chance)>1e-12?b.chance-a.chance:b.quality-a.quality||b.decimal-a.decimal;

// Sort by log payout per unit of probability loss. The unused choices, treated as fractional and
// independent of the game constraint, upper-bound the chance any extension can attain.
export function findTargetTicket(pool,minimum,{keep=[],limit=100000}={}){
  const fixed=targetTicket(keep);
  if(!fixed)return {ticket:null,limited:false};
  if(reachesTarget(fixed,minimum))return {ticket:fixed,limited:false};
  const games=new Set(keep.map(leg=>leg.game)),players=new Set(keep.map(leg=>leg.player));
  const rows=pool.filter(leg=>!games.has(leg.game)&&!players.has(leg.player))
    .map(leg=>({leg,gain:Math.log(leg.decimal),cost:-Math.log(leg.chance)}))
    .sort((a,b)=>a.cost/a.gain-b.cost/b.gain||b.leg.score-a.leg.score);
  const size=rows.length, target=Math.log(minimum), suffix=Array(size+1).fill(0), highest=new Map();
  for(let i=size-1;i>=0;i--){
    const {leg,gain}=rows[i], previous=highest.get(leg.game)??0, next=Math.max(gain,previous);
    highest.set(leg.game,next);
    suffix[i]=suffix[i+1]+next-previous;
  }
  let best=null, examined=0, limited=false;
  const selected=[...keep];
  function visit(start,gain,cost){
    if(selected.length>=2&&gain+tolerance>=target){
      const ticket=targetTicket([...selected]);
      if(!best||compare(ticket,best)<0)best=ticket;
      return; // Every extra leg lowers the probability.
    }
    for(let i=start;i<size&&size-i+selected.length>=2;i++){
      const row=rows[i], remaining=Math.max(0,target-gain);
      if(suffix[i]+tolerance<remaining)break;
      if(best&&Math.exp(-cost-remaining*row.cost/row.gain)<best.chance-1e-12)break;
      const leg=row.leg;
      if(games.has(leg.game)||players.has(leg.player)||best&&Math.exp(-cost-row.cost)<best.chance-1e-12)continue;
      if(examined++>=limit){limited=true;return;}
      selected.push(leg);games.add(leg.game);players.add(leg.player);
      visit(i+1,gain+row.gain,cost+row.cost);
      selected.pop();games.delete(leg.game);players.delete(leg.player);
      if(limited)return;
    }
  }
  visit(0,Math.log(fixed.decimal),-Math.log(fixed.chance));
  return {ticket:best,limited};
}

export function targetReplacements(draft,old,pool,minimum,{allowBelow=false}={}){
  const keys=new Set(draft.map(leg=>leg.key));
  if(!keys.has(old))return [];
  return pool.filter(leg=>!keys.has(leg.key)).flatMap(leg=>{
    const ticket=targetTicket(draft.map(item=>item.key===old?leg:item));
    const meetsTarget=reachesTarget(ticket,minimum);
    return ticket&&(meetsTarget||allowBelow)?[{leg,ticket,meetsTarget}]:[];
  }).sort((a,b)=>Number(b.meetsTarget)-Number(a.meetsTarget)||compare(a.ticket,b.ticket));
}
