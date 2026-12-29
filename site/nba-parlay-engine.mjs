import {implied,mean} from './math.mjs';
import {marketChance,marketMargin} from './market-chance.mjs';
import {legKey,clamp,record,allowedRanks,favorable,format,signed,percent,buildTicket,buildMixedTicket,ticketMath,adjustedLegChance} from './parlay-core.mjs';
import {lineupEffect,lineupReason} from './nba-lineup-splits.mjs';
export {legKey,record,allowedRanks,buildTicket,ticketMath};

export const markets=['Points','Threes','Rebounds','Assists'];
export const weights={form:4,matchup:3,line:2,context:1,mix:1};
export const defaults={legs:6,stats:markets,side:'Both',hit:60,sample:5,spread:6.5,total:0,
  minOdds:1.01,maxOdds:101,perGame:true,skipTickets:true,players:[],games:[],weights};

const active=g=>['FUT','PRE'].includes(g.status);
// Quotes expire after two hours. A page can allow one book longer (the Fanatics Jackpot, whose prices are captured at deploy).
const quoteAge=(cfg,provider)=>cfg?.quoteAge?.[provider]??120*60000;
const typed=stat=>stat==='Points'||stat==='Threes';

// The hit-rate model: season record pulled toward 50%, plus any teammate-split adjustment. Kept for reference.
export const nbaLegChance=(leg,priorChance=.5)=>clamp(adjustedLegChance(leg,5,priorChance)+(leg.context?.lineup?.adjustment??0),0,1);
// Graded legs (Nov 13 to Dec 6, 2026) hit about as often as their prices implied, and the hit-rate model ran
// 10 to 20 points off at the extremes, so the estimate comes from the price. When the same book quotes both sides
// the two prices are de-vigged proportionally (no-vig chance); otherwise the price less a small margin. The margin
// method gave Over and Under estimates that summed to about 104% and scored 0.0009 worse in log loss than no-vig
// on 10,467 two-sided DraftKings lines (docs/handoff/VALIDATION-RESULTS.md).
export function noVigChance(price,pairedPrice){
  const p=implied(price),q=implied(pairedPrice);
  return p>0&&p<1&&q>0&&q<1?p/(p+q):null;
}
// Kalshi's fair chance at the same line comes first. On 7,961 DraftKings legs priced at the same moment it beat DraftKings' own
// no-vig chance in both halves of the season so far.
export const nbaLegEstimate=leg=>leg.kalshiFair??noVigChance(leg.price,leg.pairedPrice)??marketChance(leg.price,marketMargin.nba)??nbaLegChance(leg);
// Which method produced nbaLegEstimate, for labels: 'kalshi' (Kalshi's fair chance at the same line), 'no-vig' (both sides quoted by the same book), 'price-less-margin'
// (one side only; an estimate, not an exact no-vig chance) or 'hit-rate' (no usable price).
export const nbaEstimateSource=leg=>leg.kalshiFair!=null?'kalshi':noVigChance(leg.price,leg.pairedPrice)!=null?'no-vig':
  marketChance(leg.price,marketMargin.nba)!=null?'price-less-margin':'hit-rate';
// Legs priced from -700 to -190 (66% to 87.5% implied) lose about the bookmaker's margin like the rest: -4.5% over 7,139
// graded DraftKings legs (95% range -6.1% to -2.8%). They are used because they hit more often, not for an edge. Tickets fill
// from that window first, most likely to hit first, and reach outside it only when needed.
// A price more than 3.5 points above Kalshi's fair chance is a bad price: those DraftKings legs lost 6.6 points to their price
// (3,853 legs priced at the same moment, the same in both halves), against 0.7 for the rest.
export const kalshiGapMax=.035;
export const kalshiSpreadMax=.06;
export const nbaTicketWindow={min:.655,max:.875};
export const inTicketWindow=leg=>{
  const p=implied(leg.price);
  return p>=nbaTicketWindow.min&&p<=nbaTicketWindow.max;
};
// Leg order only: a window preference plus the estimate. It is not a chance, so tickets are never scored by
// multiplying it. A whole ticket ranks by legs in the window first, then by the estimated chance all legs hit.
export const nbaTicketRank=leg=>nbaLegEstimate(leg)+(inTicketWindow(leg)?1:0);
export const nbaTicketValue=ticket=>[ticket.filter(inTicketWindow).length,ticket.reduce((p,leg)=>p*nbaLegEstimate(leg),1)];
export function buildNbaTicket(legs,cfg,options={}){
  return buildMixedTicket(legs,cfg,{...options,rules:{...options.rules,rank:nbaTicketRank,ticketValue:nbaTicketValue}});
}

export function assess(row,side,cfg,context){
  const {quote,player,game,stat,avg,form,reads}=row;
  const {longerThresholds}=context;
  const over=side==='Over', direction=over?1:-1;
  const price=quote[over?'over':'under'], prob=implied(price);
  const leg={date:row.date,game:String(game.id),tip:game.iso,player:player.id,name:player.name,
    team:player.team,opp:row.opp,stat,side,line:quote.line,price,provider:quote.provider,
    ...(implied(quote[over?'under':'over'])?{pairedPrice:quote[over?'under':'over']}:{}),
    ...(quote.milestone!=null?{milestone:quote.milestone}:{}),
    capturedAt:quote.capturedAt||null,reasons:[],flags:[],score:0};
  if(row.kalshiOver!=null&&quote.provider!=='Kalshi')leg.kalshiFair=over?row.kalshiOver:1-row.kalshiOver;
  const checks={};
  const check=(rule,reason)=>{checks[rule]=reason;};
  const overlap=context.taken.has(legKey(leg));
  const start=Date.parse(game.iso);
  if(overlap)leg.flags.push('On an existing ticket');
  check('Tip time',!active(game)||!Number.isFinite(start)||start<=context.now?'Game already started or tip time missing':null);
  check('Exclusions',cfg.games.includes(leg.game)?'Excluded matchup':cfg.players.includes(leg.player)?'Excluded player':
    cfg.skipTickets&&overlap?'Existing tickets':null);
  check('Quote',!Number.isFinite(leg.line)||!prob||!leg.provider?'No price for selected side':null);
  const decimal=1/prob;
  check('Odds range',decimal<cfg.minOdds||decimal>cfg.maxOdds?'Odds range':null);

  check('Spread',row.spread==null?'Spread unavailable':row.spread>=14.5?'Spread of 14.5 or more':
    row.spread>cfg.spread?'Maximum spread':null);
  check('Total',row.total==null?'Game total unavailable':row.total<cfg.total?'Minimum total':null);
  check('Availability',row.out?'Player listed out':null);
  if(row.uncertain)leg.flags.push(row.uncertain);
  if(player.newTeam)leg.flags.push('New team: no game for '+player.team+' yet, so his numbers are from his old team');
  if(row.daysOff>=8)leg.flags.push('First game in '+row.daysOff+' days: players back this long averaged '+(row.daysOff>=28?7:row.daysOff>=14?4:2)+' fewer minutes than before');
  if(prob<.5&&(stat==='Rebounds'&&over||stat==='Assists'&&!over)&&quote.provider==='DraftKings')
    leg.flags.push('Plus-money '+stat+' '+side+': these won 7 to 8 fewer times per 100 bets than needed this season');
  if(!row.injuryReport)leg.flags.push('Player injury report unavailable');
  const captured=Date.parse(leg.capturedAt);
  if(!Number.isFinite(captured)||captured>context.now)leg.flags.push('Quote time unknown');
  else if(context.now-captured>90*60000)leg.flags.push('Stale quote');
  check('Quote freshness',!Number.isFinite(captured)||captured>context.now||context.now-captured>quoteAge(cfg,leg.provider)?
    'Quote older than two hours or untimestamped':null);

  check('Price vs Kalshi',!cfg.frozen&&quote.provider==='DraftKings'&&leg.kalshiFair!=null&&prob-leg.kalshiFair>kalshiGapMax?'Price well above Kalshi’s':null);
  // Kalshi legs quoted with the two sides more than 6 cents over a dollar lost 3.5 to 7.9 points to
  // their price, against about 1 under 4 cents and 2.3 between (38,898 legs, December).
  const spread=quote.provider==='Kalshi'&&leg.pairedPrice?prob+implied(leg.pairedPrice)-1:null;
  check('Kalshi spread',!cfg.frozen&&spread>kalshiSpreadMax?'Kalshi spread wider than 6 cents':null);
  check('Season average',avg==null?'Season average unavailable':null);
  let matchup=0;
  let typeEdge=null;
  if(typed(stat)){
    const deltas=row.typeDeltas;
    const delta=mean(deltas), beat=deltas.filter(x=>direction*x>0).length;
    typeEdge={delta,beat,n:deltas.length};
    check('Type sample',deltas.length<cfg.sample?'Type sample':null);
    if(deltas.length&&avg!=null){
      check('Type edge',direction*delta<Math.max(.3,.05*avg)||beat*2<=deltas.length?'Type edge too small or conflicts':null);
      if(!checks['Type edge']){
        leg.reasons.push('Type '+row.type+' edge '+signed(delta)+' ('+beat+'/'+deltas.length+' '+(over?'above':'below')+')');
        matchup=1+clamp(direction*delta/Math.max(avg,1),0,1);
      }
    }
    check('Defense vs type',favorable(row.typeRank,over)?null:'Defense rank vs type');
    if(!checks['Defense vs type'])leg.reasons.push(row.opp+' ranks '+row.typeRank.rank+'/'+row.typeRank.total+' vs type '+row.type);
  }

  const gap=avg!=null&&Number.isFinite(leg.line)?direction*(avg-leg.line):null;
  if(gap!=null){
    check('Line vs average',gap<0&&!longerThresholds?'Line vs season average':null);
    if(gap>=0||longerThresholds)leg.reasons.push('Line '+leg.line+' vs avg '+format(avg));
  }
  const season=record(form.season,leg.line,side), last10=record(form.last10,leg.line,side), venue=record(form.venue,leg.line,side);
  check('History',season.n<5||form.last10.length<10?'Too few recent game logs':null);
  if(!checks.History&&!longerThresholds)check('Hit rate',last10.rate==null||season.rate<cfg.hit/100||last10.rate<cfg.hit/100?'Season or L10 hit rate':null);
  check('Venue split',venue.n<3||!longerThresholds&&venue.rate<.5?'Home or away split':null);
  const forSide=reads.filter(x=>direction*(x-leg.line)>0).length, against=reads.filter(x=>direction*(x-leg.line)<0).length;
  if(reads.length&&!longerThresholds)check('Reads',against>forSide?'Reads favor the other side':null);
  if(longerThresholds&&against>forSide)leg.flags.push('Most reads are below this threshold');
  if(!checks['Venue split'])leg.reasons.push((game.h===leg.team?'Home':'Away')+' '+percent(venue.rate)+' ('+venue.hits+'/'+venue.n+')');

  if(!typed(stat)){
    // Context, not a filter: of the legs that passed every other check, those with a favorable rank lost 3.3 points to their
    // DraftKings price and the rest 3.5 (4,822 legs).
    if(favorable(row.posRank,over)){
      leg.reasons.push(row.opp+' ranks '+row.posRank.rank+'/'+row.posRank.total+' vs '+player.pos);
      matchup=1;
    }else if(cfg.frozen)check('Defense vs position','Defense rank vs position');
    else if(row.posRank)leg.flags.push(row.opp+' ranks '+row.posRank.rank+'/'+row.posRank.total+' vs '+player.pos+' (not a favorable matchup)');
  }

  const assistResearch=row.assistResearch;
  if(stat==='Assists'&&assistResearch){
    const {read,targetDelta,mixEdge,covered,events}=assistResearch;
    if(read==='Mixed')leg.flags.push('Assist Spots signals are mixed');
    if(read==='Over'||read==='Under'){
      // Keep this descriptive evidence below the existing matchup weight.
      // Teammate-out splits already contribute through the existing absence adjustment.
      const target=targetDelta!=null&&Math.abs(targetDelta)>=.25?clamp(targetDelta,-1,1):0;
      const mix=mixEdge!=null&&Math.abs(mixEdge)>=.2?mixEdge:0;
      matchup+=clamp(direction*(target+mix)*.35,-.5,.5);
      if(target)leg.reasons.push('Assist targets '+signed(targetDelta)+' assisted makes ('+covered+'/'+events+' matched)');
      if(mix)leg.reasons.push('Defense vs his assist mix: '+(mix>0?'Over':'Under'));
    }
  }

  let impact=context.lowTotals.has(leg.game)?-.35:0;
  if(impact)leg.reasons.push('Low total on the slate');
  if(row.pace!=null){
    impact+=clamp(direction*(row.pace-100)/10,-.5,.5);
    leg.reasons.push('Est. pace '+format(row.pace));
  }
  if(stat==='Threes'&&row.threeRate!=null){
    impact+=clamp(direction*(row.threeRate-.4)*4,-.5,.5);
    leg.reasons.push('Team 3PA rate '+percent(row.threeRate));
  }
  if(row.uncertain)impact-=.25;
  leg.form={season,last10,venue,last5:record(form.last5,leg.line,side),home:record(form.home,leg.line,side),away:record(form.away,leg.line,side)};
  leg.avg=avg;
  leg.recentAvg=mean(form.last10);
  leg.checks=checks;
  leg.context={spread:row.spread,total:row.total,pace:row.pace,threeRate:row.threeRate,
    position:player.pos,type:row.type,typeEdge,typeRank:row.typeRank,posRank:row.posRank,
    readsFor:forSide,readsAgainst:against,absences:row.absences,
    ...(row.roleTrend?.comparable?{roleMinutes:row.roleTrend.minutes,roleAttempts:row.roleTrend.attempts}:{}),
    ...(assistResearch?{assistRead:assistResearch.read,assistTargetDelta:assistResearch.targetDelta,assistMixEdge:assistResearch.mixEdge}:{})};
  // cfg.ignore lists checks a page may skip (the Jackpot does on slates too small for the full screen).
  leg.cut=Object.entries(checks).find(([rule,reason])=>reason&&!cfg.ignore?.includes(rule))?.[1]||null;
  if(!leg.cut){
    const lineup=lineupEffect(row.lineup||[],leg.line,side);
    if(lineup){
      leg.context.lineup=lineup;
      leg.reasons.push(lineupReason(lineup));
      impact+=8*lineup.adjustment;
    }
    for(const absent of row.absences)if(absent.name!==lineup?.name)leg.reasons.push(absent.name+' listed out');
    leg.score=cfg.weights.form*mean([season.rate,last10.rate,venue.rate])+cfg.weights.matchup*matchup+
      cfg.weights.line*clamp(gap/Math.max(Math.abs(leg.line),1),0,1)+cfg.weights.context*impact;
  }
  return leg;
}

export function evaluate(rows,cfg,{now=Date.now(),taken=new Set(),longerThresholds=false}={}){
  const totals=new Map(rows.filter(r=>r.total!=null&&active(r.game)&&Date.parse(r.game.iso)>now)
    .map(r=>[String(r.game.id),r.total]));
  const floor=totals.size>=3?Math.min(...totals.values()):null;
  const lowTotals=new Set([...totals].filter(([,value])=>value===floor).map(([id])=>id));
  const sides=cfg.side==='Both'?['Over','Under']:[cfg.side];
  const cuts=new Map(), eligible=[], screened=[];
  for(const row of rows){
    if(!cfg.stats.includes(row.stat))continue;
    for(const side of sides){
      const leg=assess(row,side,cfg,{now,taken,lowTotals,longerThresholds});
      screened.push(leg);
      if(leg.cut)cuts.set(leg.cut,(cuts.get(leg.cut)||0)+1);
      else eligible.push(leg);
    }
  }
  return {eligible,cuts,screened};
}

const playerMarket=({date,game,player,stat})=>[date,game.id,player.id,stat].join('|');
const freshLine=(row,now,cfg)=>{
  const stamp=Date.parse(row.quote.capturedAt), tip=Date.parse(row.game.iso);
  return active(row.game)&&tip>now&&stamp<=now&&now-stamp<=quoteAge(cfg,row.quote.provider)&&Number.isFinite(row.quote.line);
};

export function builderLegs(mainRows,alternateRows,cfg,{minPrice,maxPrice,now=Date.now(),taken,requireMain=true,providers=['DraftKings','Kalshi']}){
  const main=new Map(mainRows.filter(row=>row.quote.provider==='DraftKings'&&freshLine(row,now,cfg))
    .map(row=>[playerMarket(row),row.quote.line]));
  const priced=new Map();
  for(const row of alternateRows){
    const {quote,stat}=row, mainLine=main.get(playerMarket(row));
    if((mainLine==null?requireMain:quote.line>=mainLine)||!cfg.stats.includes(stat)||!freshLine(row,now,cfg))continue;
    if(!providers.includes(quote.provider)||quote.provider!=='Kalshi'&&quote.milestone!==quote.line+.5)continue;
    const price=Number(quote.over);
    if(!Number.isInteger(price)||price<minPrice||price>maxPrice)continue;
    const key=[playerMarket(row),quote.line,quote.provider].join('|');
    const current=priced.get(key);
    if(!current||Date.parse(current.quote.capturedAt)<Date.parse(quote.capturedAt))priced.set(key,{...row,mainLine});
  }
  // Use the same opponent, form and lineup checks as main lines, with a higher observed hit-rate floor.
  const rows=[...priced.values()];
  const {eligible}=evaluate(rows,{...cfg,side:'Over',hit:Math.max(cfg.hit,70),minOdds:1,maxOdds:maxPrice>0?1+maxPrice/100:2},{now,taken});
  return {priced:priced.size,eligible:eligible.map(leg=>{
    const row=priced.get([[leg.date,leg.game,leg.player,leg.stat].join('|'),leg.line,leg.provider].join('|'));
    return {...leg,mainLine:row.mainLine};
  })};
}


