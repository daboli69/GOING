import {builderLegs,defaults,evaluate,nbaLegChance} from './nba-parlay-engine.mjs';
import {currentStint,propValue,roleTrend} from './nba-role-data.mjs';
import {clamp,favorable,legKey,record} from './parlay-core.mjs';
import {implied} from './math.mjs';
import {bookChance,marketChance,marketMargin} from './market-chance.mjs';
import {teamSchedules} from './nba-schedule-spots.mjs';
import {legChance as rankChance,sitChance,criteria,estimatedFanaticsDecimal,modeledLeg,playedYesterday,situation,studIds,teamGameDates} from './nba-jackpot-players.mjs';

export const jackpotMinimum=21;
export const jackpotMinLegs=3;
const fanatics='Fanatics', draftKings='DraftKings', kalshi='Kalshi';

const product=values=>values.reduce((value,p)=>value*p,1);
const fanaticsMarkets=new Map(defaults.stats.map(stat=>[stat.toLowerCase(),stat]));
const price=value=>Number.isSafeInteger(value)&&Math.abs(value)>=100?value:null;
// Tickets aim above the promo minimum, because prices move between this page and the betslip. On seven nights of real Fanatics prices
// (research/jackpot-v3), 24 of 35 tickets built at exactly +2000 from hour-old prices paid less than +2000 by then, against 8 of 35
// built for +2200, for about a tenth less chance per ticket.
export const jackpotTarget=23;
// A Fanatics price older than this is not used. The provider's updates are 30 to 60 minutes apart and the page adds up to 20 more.
// At four hours, 30 of 35 tickets fell under +2000.
export const fanaticsQuoteMaxAge=90*60000;
// frozen: keep the checks its forward test registered (research/jackpot-v2), including the defense-by-position filter.
const jackpotScreening={...defaults,frozen:true,spread:14.5,skipTickets:false,minOdds:1,maxOdds:Number.MAX_VALUE,quoteAge:{[fanatics]:fanaticsQuoteMaxAge}};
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

// Promo terms as published for the 2026 NBA Jackpots (Fanatics blog, Oct 21 2026; SportsbooksOnline terms, updated
// Nov 9 2026): a pregame parlay of 3+ NBA player props at +2000 or longer, $5+ cash, opted in on the betslip; up to five
// entries per customer per Jackpot Night; $100,000 FanCash per night split among winning entries, on top of the
// parlay's own payout; a voided leg (including a Fair Play void) disqualifies the entry. Confirm in the app.
export const jackpotRules={pool:100000,currency:'FanCash',entries:5,minStake:5,minOdds:'+2000',minLegs:3,
  voidDisqualifies:true,checked:'2026-12-18',window:'October 16 to November 30, 2026',
  // Same-game parlays count for the promo (confirmed by the user in the Fanatics app, 2026-12-18). Different players in the
  // same game hit together no more often than their prices imply (0.94 to 0.99, research/jackpot-v2 RESULTS.md section 5),
  // so a cross-game ticket is at least as likely to hit at the same odds: one leg per game first, and same-game legs only
  // when no cross-game ticket reaches +2000 (small slates).
  sameGameEligible:true,sameGame:false};

// Any injury tag, Day-To-Day included, keeps a player out: if he sits, his leg is voided and a voided leg
// disqualifies the jackpot entry even though the parlay itself still pays at the remaining odds.
const available=row=>!row.uncertain;
const selection=({date,player,game,stat,quote})=>legKey({date,player:player.id,game:game.id,stat,side:'Over',line:quote.line});

// Kalshi and DraftKings prices for the same Over line. On graded legs these predicted results better than
// season hit rates, and adding the hit-rate model to the price did not help on later dates.
function referencePrices(...lists){
  // Kalshi and DraftKings prices for the same line and side (Over, or Under where the book posts one).
  const prices=new Map();
  for(const row of lists.flat()){
    if(row?.quote?.provider===fanatics||!row?.player?.id||!Number.isFinite(row?.quote?.line))continue;
    for(const side of ['Over','Under']){
      const p=price(Number(row.quote[side==='Over'?'over':'under']));
      if(p==null)continue;
      const key=[row.player.id,row.stat,row.quote.line,side].join('|');
      if(!prices.has(key))prices.set(key,[]);
      prices.get(key).push({price:p,provider:row.quote.provider});
    }
  }
  return prices;
}
export function legChance(leg,references){
  const quotes=(references.get([leg.player,leg.stat,leg.line,leg.side==='Under'?'Under':'Over'].join('|'))||[]).filter(q=>q.provider!==leg.provider||leg.provider!==fanatics);
  // Each book's price is read through its own measured curve (bookChance), so a heavy favorite no longer looks
  // almost free: at Fanatics a -1000 leg hits about 5% less often than its price says, a +1000 leg about 37% less.
  // Unders use the same curves: DraftKings main-line Unders hit 94.4% as often as priced, Overs 93.1%.
  const chanceOf=(price,provider)=>bookChance(price,provider)??marketChance(price,marketMargin.nba);
  const chances=quotes.map(q=>chanceOf(q.price,q.provider)).filter(Number.isFinite);
  if(chances.length)return {chance:chances.reduce((a,b)=>a+b,0)/chances.length,basis:[...new Set(quotes.map(q=>q.provider))].join(' and ')};
  const own=chanceOf(leg.price,leg.provider);
  return {chance:own,basis:leg.provider};
}

// Form, matchup and split checks from Suggested Parlays. A one-game slate can leave too few legs that pass them,
// so the page can rebuild without them. Tip time, availability, price, freshness and log-sample checks always apply.
export const jackpotSoftChecks=['Spread','Total','Type sample','Type edge','Defense vs type','Line vs average','Hit rate',
  'Venue split','Reads','Defense vs position'];

export function jackpotProps(rows,alternates,logs,now,referenceRows=[],{relaxed=false,opportunity=null,situations=null,games=[]}={}){
  const screening=relaxed?{...jackpotScreening,ignore:jackpotSoftChecks}:jackpotScreening;
  const studs=studIds(opportunity);
  // Studs skip the form and matchup checks on Overs priced +500 or shorter (their whole ladder would swamp the search).
  const isStud=row=>studs.has(String(row.player?.id))&&Number(row.quote?.over)<=500;
  const homeTeam=new Map([...rows,...alternates,...referenceRows].map(r=>[String(r.game?.id??r.quote?.game),r.game?.h??r.quote?.h]).filter(([,h])=>h));
  const teamDates=opportunity?teamGameDates(logs):null, schedules=opportunity?teamSchedules(logs,games):null;
  const tips=new Map([...rows,...alternates,...referenceRows].map(r=>[String(r.game?.id??''),Date.parse(r.game?.iso)]).filter(([id,t])=>id&&t));
  const references=referencePrices(referenceRows,alternates);
  const priced=rows.filter(row=>row.quote.provider===fanatics&&available(row)&&fanaticsQuoteRecent(row.quote.capturedAt,now));
  const fanaticsOvers=new Set(priced.filter(row=>price(row.quote.over)!=null).map(selection));
  const studScreening={...screening,ignore:jackpotSoftChecks};
  const mains=priced.filter(row=>row.quote.milestone==null&&row.quote.line%1===.5);
  // Studs are never filtered out by form or matchup checks: their legs pass on the hard checks alone.
  // Unders: Fanatics posts them only on its two-sided main lines (about 50 a night; its N+ ladders are Over-only).
  // Main lines sit near the median, so the form checks drop nearly every Under; they enter on the hard checks alone.
  const unders=mains.filter(row=>price(Number(row.quote.under))!=null);
  const regular=[...evaluate(mains,screening,{now}).eligible,...evaluate(mains.filter(isStud),{...studScreening,side:'Over'},{now}).eligible,
    ...evaluate(unders,{...studScreening,side:'Under'},{now}).eligible];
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
  const longer=[...evaluate(plus,{...screening,side:'Over'},{now,longerThresholds:true}).eligible,
    ...evaluate(plus.filter(isStud),{...studScreening,side:'Over'},{now,longerThresholds:true}).eligible];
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
    const {chance:priceChance,basis}=legChance(leg,references);
    // GOING's model (C1-D with teammates out, home and rest) beside the price. The leg chance that ranks tickets adds the
    // tested signals to the price (research/jackpot-v2); the price alone is what the page states as the chance.
    const modeled=opportunity?modeledLeg(leg,opportunity,{teamDates,homeTeam:homeTeam.get(String(leg.game)),schedules}):null;
    // A leg priced away from Fanatics counts at its estimated Fanatics price, so the ticket still reaches +2000 there.
    const fanaticsDecimal=leg.provider===fanatics?1/impliedChance:estimatedFanaticsDecimal(priceChance);
    // The team's schedule (ESPN, refreshed every deploy) fills in last night if the player's logs are a day behind.
    const teamDays=(schedules?.get(leg.team)||[]).map(g=>[null,g.date]);
    const spot=situations?situation(leg,situations,[...(logs[leg.player]||[]),...teamDays]):null;
    if(spot?.text)leg={...leg,reasons:[spot.text,...leg.reasons]};
    const b2b=spot?.kind==='b2b'||playedYesterday(leg,situations,logs[leg.player]||[])||modeled?.spot?.rest===1||modeled?.sched?.b2b===true;
    // An entry needs every leg to hit and every player to play, so tickets rank on both.
    const tip=tips.get(String(leg.game)), sit=sitChance(tip?Math.round((tip-now)/9e5)/4:null,b2b), signals={b2b,sit,side:leg.side};
    const chance=rankChance(priceChance,modeled?.chance)*(1-sit);
    return {...leg,kind:'prop',key,marketKey:[leg.game,leg.player,leg.stat].join('|'),chance:clamp(chance,.001,.999),basis,outside:basis!==fanatics,situation:spot,b2b,sit,tip:tip?new Date(tip).toISOString():null,
      priceChance:clamp(priceChance,.001,.999),signals,modeled,stud:studs.has(String(leg.player)),
      modelChance:clamp(nbaLegChance(leg,prior)+change,.001,.999),
      bookDecimal:1/impliedChance,decimal:Math.min(1/impliedChance,fanaticsDecimal),reasons:[...leg.reasons,minutesNote,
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
// The search considers the most efficient legs first (price added per unit of chance given up); 400 of them keep
// every slate's top tickets unchanged in testing while bounding the work on large slates.
export const maxCandidates=400;
export function findNbaJackpot(pool,options={}){
  const sameGame=options.sameGame??jackpotRules.sameGame;
  const found=searchNbaJackpot(pool,{...options,sameGame});
  if(found.tickets.length||sameGame||!jackpotRules.sameGameEligible)return found;
  // No cross-game ticket: same-game legs are allowed in the promo, so try them before giving up.
  return {...searchNbaJackpot(pool,{...options,sameGame:true}),sameGameFallback:true};
}
function searchNbaJackpot(pool,{logs={},minimum=jackpotMinimum,limit=null,count=1,skip=new Set(),requiredBook=null,legRange=null,long=null,bothTeams=false,sameGame=false}={}){
  // Work allowance: 20,000 combinations. Legs are tried most efficient first, so the best tickets come early; a
  // one-longshot search that stops early returns a weak ticket, which the page hides (see ticketSearch).
  limit??=20000;
  const mixedTeams=legs=>!bothTeams||new Set(legs.map(leg=>leg.team)).size>=2;
  // long: {above,min,max} bounds how many legs may price longer than `above` (decimal odds).
  const longCount=legs=>long?legs.filter(leg=>leg.decimal>long.above).length:0;
  const inRange=leg=>!legRange||leg.decimal>=legRange.min-1e-9&&leg.decimal<=legRange.max+1e-9;
  const candidates=[...new Map(pool.filter(leg=>leg.kind==='prop'&&leg.chance>0&&leg.chance<1&&Number.isFinite(leg.decimal)&&leg.decimal>1&&inRange(leg))
    .map(leg=>[leg.key,leg])).values()]
    .map(leg=>{const weight=Math.log(leg.decimal),loss=-Math.log(leg.chance);return {leg,weight,loss,rate:loss/weight,player:playerKey(leg)};})
    .sort((a,b)=>b.weight/b.loss-a.weight/a.loss||b.leg.chance-a.leg.chance).slice(0,maxCandidates);
  const n=candidates.length, suffix=Array(n+1).fill(0), target=Math.log(minimum), evidence=groupEvidence(logs);
  for(let i=n-1;i>=0;i--)suffix[i]=suffix[i+1]+candidates[i].weight;
  const selected=[], used=new Set(), groups=new Map();
  const tickets=[];
  let examined=0, limited=false;
  const cutoff=()=>tickets.length===count?tickets[count-1]:null;
  // The largest total loss (-log chance) that can still beat the worst kept ticket.
  let maxLoss=Infinity;
  function walk(start,weight,loss,price,chance,anchorIndex=-1){
    const worst=cutoff();
    if(selected.length>=jackpotMinLegs&&price>=minimum-1e-10&&(!long||longCount(selected)>=long.min)&&mixedTeams(selected)&&
      (!worst||compareTickets({chance,decimal:price},worst)<0)&&!skip.has(nbaJackpotTicketKey(selected))){
      tickets.push({legs:[...selected],chance,decimal:price,groups:[...groups.values()].map(g=>g.estimated)});
      tickets.sort(compareTickets);
      if(tickets.length>count)tickets.pop();
      if(tickets.length===count)maxLoss=-Math.log(tickets[count-1].chance-1e-12);
    }
    for(let i=start;i<n&&n-i+selected.length>=jackpotMinLegs;i++){
      const {leg,weight:addedWeight,loss:addedLoss,rate,player}=candidates[i];
      const remaining=Math.max(0,target-weight);
      if(suffix[i]+1e-12<remaining)break;
      // Even a fractional use of the remaining legs at their best efficiency cannot beat this bound.
      if(loss+remaining*rate>maxLoss)break;
      if(i<anchorIndex&&leg.provider===requiredBook||loss+addedLoss>maxLoss||used.has(leg.marketKey)||used.has(player))continue;
      if(long&&leg.decimal>long.above&&longCount(selected)>=long.max)continue;
      if(!sameGame&&groups.has(leg.game))continue;
      if(examined>=limit){limited=true;return;}
      examined++;
      const old=groups.get(leg.game), legs=old?[...old.legs,leg]:[leg], support=evidence(legs);
      if(!support)continue;
      const estimated=pricedGroup(legs,support);
      groups.set(leg.game,{legs,estimated});
      selected.push(leg);
      used.add(leg.marketKey);used.add(player);
      walk(i+1,weight+addedWeight,loss+addedLoss,
        price*estimated.decimal/(old?.estimated.decimal??1),chance*estimated.chance/(old?.estimated.chance??1),
        anchorIndex);
      used.delete(leg.marketKey);used.delete(player);selected.pop();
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

// Up to five entries a night: tickets with no player in common, so one late scratch or one bad night for a player
// cannot sink several entries. Each is the best remaining ticket by estimated hit chance.
export const matchupPool=12;
// League-wide night effects: how far a stat's Overs swing together from night to night beyond chance, in hit-rate
// points per leg, from GOING's graded Overs (Nov 13 - Dec 16, 2026; Dec 16 rebound Overs hit 80% of their prices).
// Rebounds swing most (pace, shooting, blowouts), so five rebound-heavy entries tend to win or lose together.
export const nightEffect={Points:.026,Rebounds:.051,Assists:.012,Threes:.024};
function nightDraws(n=4000){
  let a=20261217;
  const rand=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  const normal=()=>Math.sqrt(-2*Math.log(1-rand()))*Math.cos(2*Math.PI*rand());
  return Array.from({length:n},()=>Object.fromEntries(Object.entries(nightEffect).map(([k,sd])=>[k,normal()*sd])));
}
const draws=nightDraws();
// A ticket's chance on one simulated night: each leg shifts by its stat's swing (an Under the opposite way).
function ticketOnNight(ticket,night){
  let ratio=1;
  for(const leg of ticket.legs){
    const shift=(night[leg.stat]||0)*(leg.side==='Under'?-1:1), p=leg.chance, q=Math.min(.999,Math.max(.001,p+shift));
    ratio*=q/p;
  }
  return Math.min(1,ticket.chance*ratio);
}
export function setChance(tickets){
  if(!tickets.length)return 0;
  let sum=0;
  for(const night of draws){let miss=1;for(const t of tickets)miss*=1-ticketOnNight(t,night);sum+=1-miss;}
  return sum/draws.length;
}
export const statMix=tickets=>{
  const mix={};
  for(const t of tickets)for(const leg of t.legs){const k=(leg.side==='Under'?'Under ':'')+leg.stat;mix[k]=(mix[k]||0)+1;}
  return mix;
};

// Up to five entries a night, no player in common. Each next entry is the candidate that most raises the chance at
// least one entry hits, with league-wide night effects included, so the set spreads across stats (and Unders) instead
// of stacking five tickets that all need a big rebounding night. Candidates: the likeliest tickets from the players
// left, plus the likeliest without the stat the set already leans on most.
export function jackpotEntryPlan(pool,{logs={},requiredBook=null,legRange=null,long=null,minimum=jackpotMinimum,entries=jackpotRules.entries}={}){
  const used=new Set(), tickets=[];
  let limited=false;
  const miss=draws.map(()=>1);
  while(tickets.length<entries){
    const open=pool.filter(leg=>!used.has(String(leg.player)));
    const found=findNbaJackpot(open,{logs,count:matchupPool,requiredBook,legRange,long,minimum});
    limited||=found.limited;
    if(!found.ticket)break;
    const candidates=[...preferMatchups(found.tickets)];
    const mix=statMix(tickets), heavy=Object.entries(mix).sort((a,b)=>b[1]-a[1])[0]?.[0];
    if(heavy){
      const other=findNbaJackpot(open.filter(leg=>(leg.side==='Under'?'Under ':'')+leg.stat!==heavy),{logs,count:3,requiredBook,legRange,long,minimum});
      limited||=other.limited;candidates.push(...other.tickets);
    }
    let best=null,bestValue=-1;
    for(const t of candidates){
      let v=0;
      draws.forEach((night,i)=>{v+=1-miss[i]*(1-ticketOnNight(t,night));});
      v/=draws.length;
      if(v>bestValue+1e-6){best=t;bestValue=v;}
    }
    tickets.push(best);
    draws.forEach((night,i)=>{miss[i]*=1-ticketOnNight(best,night);});
    for(const leg of best.legs)used.add(String(leg.player));
  }
  const independent=1-product(tickets.map(t=>1-t.chance));
  return {tickets,limited,anyHit:setChance(tickets),independent,mix:statMix(tickets),expectedWins:tickets.reduce((a,t)=>a+t.chance,0)};
}

// The night's plan: prefer legs another book also prices (their chance is checked, and they can be scored against the closing price),
// legs from -400 to +400, and the target odds. Each preference is given up only when it leaves the night short of five entries.
export function nightPlan(pool,options={}){
  const checked=pool.filter(leg=>leg.outside!==false);let best=null;
  for(const [legs,legRange,minimum] of [[checked,jackpotLegRange,jackpotTarget],[pool,jackpotLegRange,jackpotTarget],[pool,jackpotLegRange,jackpotMinimum],[pool,null,jackpotMinimum]]){
    const plan=jackpotEntryPlan(legs,{...options,legRange,minimum});
    if(!best||plan.tickets.length>best.tickets.length)best=plan;
    if(best.tickets.length>=jackpotRules.entries)break;
  }
  return best;
}

// What one minimum-stake entry is worth. The parlay pays stake × odds in cash; the jackpot pays pool ÷ winning
// entries in FanCash, the same for a $5 entry as a $500 one. Breakeven: the number of winning entries tonight below
// which the expected FanCash outweighs the parlay's expected loss.
// legRatio: how GOING's past ticket legs hit against their estimates (hits ÷ estimated hits, capped at 1), applied
// once per leg, because the search picks legs where the estimate looks best and so tends to overstate them.
export function jackpotEntryValue(ticket,{stake=jackpotRules.minStake,pool=jackpotRules.pool,legRatio=1}={}){
  const chance=ticket.chance*Math.min(1,legRatio)**(ticket.legs?.length??0);
  const parlay=stake*(chance*ticket.decimal-1);
  const shareAt=winners=>chance*pool/winners;
  return {stake,chance,parlay,shareAt,breakeven:parlay>=0?Infinity:chance*pool/-parlay};
}
// Past ticket legs from the Track Record (tracker/jackpot-record.json, nbaPool): hits ÷ estimated hits.
export function ticketLegRatio(record){
  const groups=(record?.nbaPool?.groups||[]).filter(g=>/^Ticket legs/.test(g.label)&&g.n>0&&g.estimate>0);
  const n=groups.reduce((a,g)=>a+g.n,0);
  if(n<30)return {ratio:1,n};
  return {ratio:Math.min(1,groups.reduce((a,g)=>a+g.n*g.hit,0)/groups.reduce((a,g)=>a+g.n*g.estimate,0)),n};
}

// Matchup reads, used to break near-ties. On 42,237 graded Kalshi Overs (Nov 13 - Dec 16 2026), none of ten matchup
// and form signals made legs beat their price in both halves of the sample (research/jackpot-construction): the
// sharper prices behind each leg's chance already carry them. So matchups never outrank a clearly likelier ticket.
// Among tickets within `matchupTolerance` of the best chance, the one with the most favorable reads goes first.
export const matchupTolerance=.02;
export function matchupReads(leg){
  const c=leg.context||{}, over=leg.side!=='Under', reads=[];
  if(favorable(c.posRank,over))reads.push('defense vs position');
  if(favorable(c.typeRank,over))reads.push('defense vs player type');
  if((c.readsFor??0)>(c.readsAgainst??0))reads.push('most reads '+(over?'above':'below')+' the line');
  if(Number.isFinite(leg.avg)&&Number.isFinite(leg.line)&&(over?leg.avg>leg.line:leg.avg<leg.line))reads.push('season average '+(over?'above':'below')+' the line');
  return reads;
}
export const ticketMatchup=ticket=>ticket.legs.reduce((a,leg)=>a+matchupReads(leg).length,0)/ticket.legs.length;
// Near-tie preference per leg: a stud counts 1, meeting the prop's data criteria 1, each favorable matchup read 1/4, an Under 1.
// Unders: the pool is split among winning entries and Over nights and Under nights run opposite, so a winning Under ticket should
// share it with fewer people, if most entries are Overs (research/jackpot-trends; Fanatics does not publish entries).
// Studs and qualifying legs hit as often as their prices said (research/jackpot-players), so preferring them within
// 2% of the best chance costs at most that.
export const legPreference=leg=>(leg.stud?1:0)+(leg.side==='Under'?1:0)+(leg.modeled?.criteria?.met?1:0)+matchupReads(leg).length/4;
// The chance at least one player on a ticket sits, which voids his leg and disqualifies the entry.
export const voidRisk=legs=>1-legs.reduce((a,l)=>a*(1-(l.sit||0)),1);
export const ticketPreference=ticket=>ticket.legs.reduce((a,leg)=>a+legPreference(leg),0)/ticket.legs.length;
export function preferMatchups(tickets,tolerance=matchupTolerance){
  if(tickets.length<2)return tickets;
  const best=tickets[0], close=tickets.filter(t=>t.chance>=best.chance*(1-tolerance));
  const pick=close.reduce((a,t)=>ticketPreference(t)>ticketPreference(a)+1e-9?t:a,best);
  if(pick===best)return tickets;
  return [{...pick,matchupOver:{chance:best.chance,decimal:best.decimal,reads:ticketMatchup(best),
    studs:best.legs.filter(l=>l.stud).length,qualified:best.legs.filter(l=>l.modeled?.criteria?.met).length}},...tickets.filter(t=>t!==pick)];
}
