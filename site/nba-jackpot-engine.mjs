import {builderLegs,defaults,evaluate,nbaLegChance} from './nba-parlay-engine.mjs';
import {currentStint,propValue,roleTrend} from './nba-role-data.mjs';
import {clamp,legKey,record} from './parlay-core.mjs';
import {implied} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';

export const jackpotMinimum=21;
export const jackpotMinLegs=3;
const fanatics='Fanatics', draftKings='DraftKings', kalshi='Kalshi';

const product=values=>values.reduce((value,p)=>value*p,1);
const fanaticsMarkets=new Map(defaults.stats.map(stat=>[stat.toLowerCase(),stat]));
const price=value=>Number.isSafeInteger(value)&&Math.abs(value)>=100?value:null;
// Scheduled refreshes run every 15 minutes, but GitHub often skips them for hours. Fanatics prop prices move
// slowly, so a quote stays usable for 6 hours; the page shows each quote's age and the betslip has the final price.
export const fanaticsQuoteMaxAge=6*60*60000;
const jackpotScreening={...defaults,spread:14.5,skipTickets:false,minOdds:1,maxOdds:Number.MAX_VALUE,quoteAge:{[fanatics]:fanaticsQuoteMaxAge}};
export const fanaticsQuoteRecent=(stamp,now)=>{
  const age=now-Date.parse(stamp);
  return age>=0&&age<=fanaticsQuoteMaxAge;
};

export function nbaJackpotQuotes(board,games,day,now=Date.now()){
  if(board?.through!==day||!fanaticsQuoteRecent(board.checked,now)||!Array.isArray(board.props))return [];
  const upcoming=new Map(games.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now)
    .map(g=>[String(g.id),g]));
  return board.props.flatMap(q=>{
    if(q?.book!==fanatics) return [];
    const game=upcoming.get(String(q.game)), market=fanaticsMarkets.get(q.market);
    if(!q.player||!market||!game||Date.parse(q.iso)!==Date.parse(game.iso)||
      !fanaticsQuoteRecent(q.checked,now)||!Number.isFinite(q.line)||q.line<.5)return [];
    const base={game:String(game.id),a:game.a,h:game.h,player:q.player,team:q.team,market,date:day,provider:fanatics,capturedAt:q.checked};
    if(q.kind==='milestone'&&Number.isSafeInteger(q.line)&&price(q.prices?.Yes)!=null)
      return [{...base,over:q.prices.Yes,line:q.line-.5,milestone:q.line}];
    if(q.kind!=='over_under'||q.line%1!==.5)return [];
    const over=price(q.prices?.Over), under=price(q.prices?.Under);
    return over!=null||under!=null?[{...base,line:q.line,over,under}]:[];
  });
}

// Questionable and Doubtful players are left out. Day-To-Day is ESPN's vague tag and often ends with the player
// active, so those legs stay in with the status shown on the leg.
const available=row=>!row.uncertain||/day.to.day|^dtd$/i.test(row.uncertain);
const selection=({date,player,game,stat,quote})=>legKey({date,player:player.id,game:game.id,stat,side:'Over',line:quote.line});

// Kalshi and DraftKings prices for the same Over line. On graded legs these predicted results better than
// season hit rates, and adding the hit-rate model to the price did not help on later dates.
function referencePrices(...lists){
  const prices=new Map();
  for(const row of lists.flat()){
    const over=price(Number(row?.quote?.over));
    if(over==null||row.quote.provider===fanatics||!row.player?.id||!Number.isFinite(row.quote.line))continue;
    const key=[row.player.id,row.stat,row.quote.line].join('|');
    if(!prices.has(key))prices.set(key,[]);
    prices.get(key).push({price:over,provider:row.quote.provider});
  }
  return prices;
}
export function legChance(leg,references){
  const quotes=(references.get([leg.player,leg.stat,leg.line].join('|'))||[]).filter(q=>q.provider!==leg.provider||leg.provider!==fanatics);
  const chances=quotes.map(q=>marketChance(q.price,marketMargin.nba)).filter(Number.isFinite);
  if(chances.length)return {chance:chances.reduce((a,b)=>a+b,0)/chances.length,basis:[...new Set(quotes.map(q=>q.provider))].join(' and ')};
  const own=marketChance(leg.price,marketMargin.nba);
  return {chance:own,basis:leg.provider};
}

// Form, matchup and split checks from Suggested Parlays. A one-game slate can leave too few legs that pass them,
// so the page can rebuild without them. Tip time, availability, price, freshness and log-sample checks always apply.
export const jackpotSoftChecks=['Spread','Total','Type sample','Type edge','Defense vs type','Line vs average','Hit rate',
  'Venue split','Reads','Defense vs position'];

export function jackpotProps(rows,alternates,logs,now,referenceRows=[],{relaxed=false}={}){
  const screening=relaxed?{...jackpotScreening,ignore:jackpotSoftChecks}:jackpotScreening;
  const references=referencePrices(referenceRows,alternates);
  const priced=rows.filter(row=>row.quote.provider===fanatics&&available(row)&&fanaticsQuoteRecent(row.quote.capturedAt,now));
  const fanaticsOvers=new Set(priced.filter(row=>price(row.quote.over)!=null).map(selection));
  const regular=evaluate(priced.filter(row=>row.quote.milestone==null&&row.quote.line%1===.5),screening,{now}).eligible;
  // Kalshi "N+" markets are Over (N - 0.5) lines. They fill in legs Fanatics and DraftKings do not quote, as references.
  const kalshiAlternates=alternates.filter(row=>row.quote.provider===kalshi&&row.quote.line%1===.5)
    .map(row=>({...row,quote:{...row.quote,milestone:row.quote.line+.5}}));
  const sportsbookLines=new Set(alternates.filter(row=>row.quote.provider===draftKings).map(selection));
  const milestones=[...priced,...alternates.filter(row=>row.quote.provider===draftKings&&available(row)&&!fanaticsOvers.has(selection(row))),
    ...kalshiAlternates.filter(row=>available(row)&&!fanaticsOvers.has(selection(row))&&!sportsbookLines.has(selection(row)))]
    .filter(({quote})=>Number.isSafeInteger(quote.milestone)&&quote.milestone>=1&&quote.milestone===quote.line+.5);
  const builders=builderLegs(referenceRows,milestones,screening,{
    now,minPrice:-Number.MAX_SAFE_INTEGER,maxPrice:-100,requireMain:false,providers:[fanatics,draftKings,kalshi]
  }).eligible;
  // Higher milestones trade hit chance for price. Keep matchup and sample checks, and rank the exact-line records.
  const plus=milestones.filter(({quote})=>Number.isSafeInteger(Number(quote.over))&&Number(quote.over)>=100);
  const longer=evaluate(plus,{...screening,side:'Over'},{now,longerThresholds:true}).eligible;
  const eligible=new Map([...builders,...longer,...regular].map(leg=>[legKey(leg),leg]));
  return [...eligible].map(([key,leg])=>{
    const history=currentStint(logs[leg.player]||[],leg.team,leg.date), trend=roleTrend(history);
    const minutes=trend.recent.minutes;
    const adjustment=trend.comparable&&Math.abs(trend.minutes)>=2&&Number.isFinite(minutes);
    const comparable=adjustment?record(history.filter(row=>Math.abs(row[5]-minutes)<=4)
      .map(row=>propValue(row,leg.stat)).filter(Number.isFinite),leg.line,leg.side):null;
    const change=comparable?.n>=5?clamp((comparable.rate-leg.form.season.rate)*.20*comparable.n/(comparable.n+8),-.025,.025):0;
    const minutesNote=Number.isFinite(minutes)?'Recent minutes '+minutes.toFixed(1)+
      (trend.comparable?' vs '+trend.prior.minutes.toFixed(1)+' earlier in this team stint':''):'Minutes sample unavailable';
    const impliedChance=implied(leg.price), prior=leg.milestone!=null&&Number(leg.price)>0?impliedChance:.5;
    const {chance,basis}=legChance(leg,references);
    return {...leg,kind:'prop',key,marketKey:[leg.game,leg.player,leg.stat].join('|'),chance:clamp(chance,.001,.999),basis,
      modelChance:clamp(nbaLegChance(leg,prior)+change,.001,.999),
      decimal:1/impliedChance,reasons:[...leg.reasons,minutesNote,
        ...(comparable?.n>=5?[comparable.hits+'/'+comparable.n+' at similar minutes']:[])]};
  });
}

function groupEvidence(logs){
  const history=new Map(), samples=new Map();
  const outcomes=leg=>{
    if(!history.has(leg.key)){
      const id=String(leg.player);
      const rows=currentStint(logs[id]||[],leg.team,leg.date).flatMap(item=>{
        const value=propValue(item,leg.stat);
        if(value==null||value===leg.line)return [];
        return [[String(item[0]),Number(leg.side==='Over'?value>leg.line:value<leg.line)]];
      });
      history.set(leg.key,new Map(rows));
    }
    return history.get(leg.key);
  };
  // Teammates share earlier games, so their lines are measured together. Opponents rarely do (often never this
  // season), and their props are close to independent (Research Log correlations near ±0.02), so each team's legs
  // are measured on their own and the two sides are combined as independent.
  return group=>{
    const teams=[...new Set(group.map(leg=>leg.team))];
    if(teams.length<2)return teamSupport(group);
    const parts=[];
    let lift=1;
    for(const team of teams){
      const legs=group.filter(leg=>leg.team===team), support=teamSupport(legs);
      if(!support)return null;
      lift*=support.lift;
      if(support.n)parts.push({team,n:support.n,hits:support.hits});
    }
    return {lift,parts,...(parts.length?{n:parts[0].n,hits:parts[0].hits}:{})};
  };
  function teamSupport(group){
    if(group.length===1)return {lift:1};
    const key=group.map(leg=>leg.key).sort().join('~');
    if(samples.has(key))return samples.get(key);
    const histories=group.map(outcomes);
    let n=0,hits=0;
    const marginals=group.map(()=>0);
    for(const id of histories[0].keys()){
      if(!histories.every(h=>h.has(id)))continue;
      n++;
      let all=1;
      histories.forEach((h,i)=>{const hit=h.get(id);marginals[i]+=hit;all*=hit;});
      hits+=all;
    }
    // Shrink the exact-line co-hit ratio toward independent outcomes. No upward hit-chance adjustment.
    const expected=n*product(marginals.map(count=>(count+.5)/(n+1)));
    const support=n>=8?{n,hits,lift:clamp((hits+8)/(expected+8),.75,1.25)}:null;
    samples.set(key,support);
    return support;
  }
}

function pricedGroup(group,support){
  const chance=product(group.map(leg=>leg.chance))*Math.min(1,support.lift);
  const decimal=product(group.map(leg=>leg.decimal))/Math.max(1,support.lift);
  return {chance,decimal,...support,game:group[0].game};
}

// Fanatics will not parlay two props from the same player (for example his rebounds and assists unders),
// so a ticket takes at most one leg per player.
const playerKey=leg=>leg.player!=null?'player:'+leg.player:'leg:'+leg.key;
export const nbaJackpotTicketKey=legs=>legs.map(leg=>leg.key).sort().join('~');
const compareTickets=(a,b)=>Math.abs(a.chance-b.chance)>1e-12?b.chance-a.chance:b.decimal-a.decimal;

// Bounds use the independent products, which always upper-bound our estimated chance and combined odds.
// Default leg prices: -400 to +400. Without a limit, the best ticket is often one +1900 leg padded with -2000 to -5000
// legs. That is no more likely to hit (every +2000 ticket is near 1 in 20 at market prices), but it rests on one
// longshot, and the padding legs add risk while adding almost nothing to the price.
export const jackpotLegRange={min:1.25,max:5};
// A second ticket mixes in exactly one longer leg, +400 to +1500, with the rest inside the default range.
export const jackpotLongshot={range:{min:1.25,max:16},long:{above:5,min:1,max:1}};
export function findNbaJackpot(pool,{logs={},minimum=jackpotMinimum,limit=100000,count=1,skip=new Set(),requiredBook=null,legRange=null,long=null,bothTeams=false}={}){
  const mixedTeams=legs=>!bothTeams||new Set(legs.map(leg=>leg.team)).size>=2;
  // long: {above,min,max} bounds how many legs may price longer than `above` (decimal odds).
  const longCount=legs=>long?legs.filter(leg=>leg.decimal>long.above).length:0;
  const inRange=leg=>!legRange||leg.decimal>=legRange.min-1e-9&&leg.decimal<=legRange.max+1e-9;
  const candidates=[...new Map(pool.filter(leg=>leg.kind==='prop'&&leg.chance>0&&leg.chance<1&&Number.isFinite(leg.decimal)&&leg.decimal>1&&inRange(leg))
    .map(leg=>[leg.key,leg])).values()]
    .map(leg=>({leg,weight:Math.log(leg.decimal),loss:-Math.log(leg.chance)}))
    .sort((a,b)=>b.weight/b.loss-a.weight/a.loss||b.leg.chance-a.leg.chance);
  const n=candidates.length, suffix=Array(n+1).fill(0), target=Math.log(minimum), evidence=groupEvidence(logs);
  for(let i=n-1;i>=0;i--)suffix[i]=suffix[i+1]+candidates[i].weight;
  const selected=[], used=new Set(), groups=new Map();
  const tickets=[];
  let examined=0, limited=false;
  const cutoff=()=>tickets.length===count?tickets[count-1]:null;
  function walk(start,weight,loss,price,chance,anchorIndex=-1){
    const worst=cutoff();
    if(selected.length>=jackpotMinLegs&&price>=minimum-1e-10&&(!long||longCount(selected)>=long.min)&&mixedTeams(selected)&&
      (!worst||compareTickets({chance,decimal:price},worst)<0)&&!skip.has(nbaJackpotTicketKey(selected))){
      tickets.push({legs:[...selected],chance,decimal:price,groups:[...groups.values()].map(g=>g.estimated)});
      tickets.sort(compareTickets);
      if(tickets.length>count)tickets.pop();
    }
    for(let i=start;i<n&&n-i+selected.length>=jackpotMinLegs;i++){
      const {leg,weight:addedWeight,loss:addedLoss}=candidates[i];
      const remaining=Math.max(0,target-weight);
      if(suffix[i]+1e-12<remaining)break;
      const bound=cutoff()?.chance??0;
      // Even a fractional use of the remaining legs at their best efficiency cannot beat this bound.
      if(Math.exp(-loss-remaining*addedLoss/addedWeight)<bound-1e-12)break;
      if(i<anchorIndex&&leg.provider===requiredBook||used.has(leg.marketKey)||used.has(playerKey(leg))||Math.exp(-loss-addedLoss)<bound-1e-12)continue;
      if(long&&leg.decimal>long.above&&longCount(selected)>=long.max)continue;
      if(examined>=limit){limited=true;return;}
      examined++;
      const old=groups.get(leg.game), legs=old?[...old.legs,leg]:[leg], support=evidence(legs);
      if(!support)continue;
      const estimated=pricedGroup(legs,support);
      groups.set(leg.game,{legs,estimated});
      selected.push(leg);
      used.add(leg.marketKey);used.add(playerKey(leg));
      walk(i+1,weight+addedWeight,loss+addedLoss,
        price*estimated.decimal/(old?.estimated.decimal??1),chance*estimated.chance/(old?.estimated.chance??1),
        anchorIndex);
      used.delete(leg.marketKey);used.delete(playerKey(leg));selected.pop();
      if(old)groups.set(leg.game,old);else groups.delete(leg.game);
      if(limited)return;
    }
  }
  if(requiredBook){
    // Start each branch with a required-book leg. Combinations belong to their first such leg in candidate order.
    for(const [i,{leg,weight,loss}] of candidates.entries()){
      if(leg.provider!==requiredBook)continue;
      if(examined>=limit){limited=true;break;}
      examined++;
      selected.push(leg);
      used.add(leg.marketKey);used.add(playerKey(leg));
      const estimated=pricedGroup([leg],{lift:1});
      groups.set(leg.game,{legs:[leg],estimated});
      walk(0,weight,loss,estimated.decimal,estimated.chance,i);
      selected.pop();
      used.delete(leg.marketKey);used.delete(playerKey(leg));
      groups.delete(leg.game);
      if(limited)break;
    }
  }else walk(0,0,0,1,1);
  return {ticket:tickets[0]??null,tickets,examined,limited};
}
