import {bet,ticket as slipTicket} from './bet-slip.mjs';
import {current as S,copyTicket,box,dateLabel,fold,empty,esc,grid,metric,slate,tools,btn,local,keep,toast,table} from './ui.mjs';
import {american,pct} from './math.mjs';
import {timeLabel} from './parlay-ui.mjs';
import {legEvidenceButton} from './nba-evidence-view.mjs';
import {jackpotRecordBox} from './jackpot-record-view.mjs';
import {accuracyNote,goingAccuracy,studIds} from './nba-jackpot-players.mjs';
import {setChance,fanaticsQuoteRecent,findNbaJackpot,jackpotLegRange,jackpotMinimum,jackpotTarget,nightPlan,jackpotLongshot,jackpotMinLegs,jackpotProps,jackpotRules,matchupPool,matchupReads,nbaJackpotTicketKey,preferMatchups,ticketMatchup,ticketPreference,voidRisk} from './nba-jackpot-engine.mjs';
import {leanNote} from './nba-prop-leans.mjs';
import {spotText} from './nba-schedule-spots.mjs';
export {nbaJackpotQuotes} from './nba-jackpot-engine.mjs';

const oddsText=price=>Number(price)>0?'+'+Number(price):String(price);
const slip=l=>({sport:'nba',player:l.name,market:l.stat,side:l.side,line:l.line,milestone:l.milestone,...(l.tip?{tip:l.tip}:{day:S.day}),book:l.provider,price:l.price,at:'Fanatics'});
const label=leg=>leg.name+' '+leg.side+' '+leg.line+' '+leg.stat;
const matchup=leg=>leg.team+' vs '+leg.opp;
const isAlternate=leg=>leg.milestone!=null;
const isBuilder=leg=>isAlternate(leg)&&Number(leg.price)<0;
const builderCount=legs=>legs.filter(isBuilder).length;
const legBlocksKey=()=>'nba-jackpot-legs:'+S.day;
const playerBlocksKey='nba-jackpot-players';
const blocks=key=>new Map(S.f[key]??local(key,[]));
function saveBlocks(key,entries){
  S.f[key]=[...entries];
  try{keep(key,S.f[key]);}catch{toast('Blocks apply for this visit. Browser storage is unavailable.');}
}
function draft(){
  if(S.f.nbaJackpotDraft?.date!==S.day)
    S.f.nbaJackpotDraft={date:S.day,source:'Fanatics',skipped:{Fanatics:new Set(),DraftKings:new Set()}};
  return S.f.nbaJackpotDraft;
}


const b2bTag='<span class="badge r" title="Second night of a back-to-back: he played yesterday">B2B</span>';
const legShort=leg=>leg.name+(leg.side==='Under'?' under ':' ')+(leg.milestone!=null?leg.milestone+'+':leg.line)+' '+leg.stat.toLowerCase();
export function rulesNote(){
  const R=jackpotRules;
  return '<p class="subtle"><strong>Promo rules used here</strong> '+esc(R.minLegs+'+ player props at '+R.minOdds+' or longer, $'+R.minStake+
    '+ cash, opted in on the betslip, up to '+R.entries+' entries a night. Each Jackpot Night splits $'+R.pool.toLocaleString('en-US')+' '+R.currency+
    ' among winning entries, on top of the parlay’s own payout. A voided leg, including a Fair Play void, disqualifies the entry. '+
    'Terms last checked '+dateLabel(R.checked).replace(/^\w+, /,'')+'. The promo was published for '+R.window+' and was still running in December, so confirm it is running tonight and its current terms in the Fanatics app before you bet.')+'</p>';
}
// Which stats tonight's entries lean on. Rebounds swing together across the league from night to night (about ±5
// points per leg, twice points or threes), so a rebound-heavy set rises and falls as one: on Dec 16, rebound Overs
// league-wide hit 80% of what their prices implied and nearly every rebound leg missed.
const mixNote=plan=>{
  const mix=Object.entries(plan.mix||{}).sort((a,b)=>b[1]-a[1]), total=mix.reduce((a,[,n])=>a+n,0);
  if(!total)return '';
  const [top,n]=mix[0], heavy=n/total>=.5;
  return '<p class="subtle">'+esc('Legs by stat: '+mix.map(([k,v])=>v+' '+k.toLowerCase()).join(', ')+'.'+
    (heavy?' '+Math.round(100*n/total)+'% of the legs are '+top.toLowerCase()+', so these entries tend to win or lose together: one league-wide '+
      (top.includes('Rebounds')?'cold rebounding':'off')+' night can sink most of them, and a good one can hit several. The chance at least one hits already accounts for this.':''))+'</p>';
};

// The chance the page states: the book's own chance for each leg (Kalshi or DraftKings, margin removed). In a replay of
// every slate since Nov 13, tickets picked by any model overstated their chance (their legs hit 0.76 to 0.89 of what the
// model said), while the book's chance on the same picks held up. GOING's ranking estimate is shown beside it.
const bookLeg=l=>({...l,chance:l.priceChance??l.chance});
export const bookChance=t=>t.legs.reduce((a,l)=>a*(l.priceChance??l.chance),1);
const bookTicket=t=>({...t,legs:t.legs.map(bookLeg),chance:bookChance(t)});

const legData=l=>({key:l.key,game:String(l.game),player:String(l.player),name:l.name,team:l.team,opp:l.opp,stat:l.stat,side:l.side,line:l.line,
  milestone:l.milestone??null,price:l.price,provider:l.provider,tip:l.tip??l.game?.iso??null,bookChance:l.priceChance??l.chance,goingChance:l.chance,
  signals:l.signals??null,b2b:!!l.b2b,stud:!!l.stud});
const planData=plan=>plan?.tickets.length?{entries:plan.tickets.map(t=>({legs:t.legs.map(legData),decimal:t.decimal,bookChance:bookChance(t),goingChance:t.chance})),
  anyBook:setChance(plan.tickets.map(bookTicket)),anyGoing:plan.anyHit}:null;
// Machine-readable copy of tonight's entries, for the deploy's freeze (not shown).
function entryPlanData(plan,baseline,now){
  if(!plan?.tickets.length)return '';
  const data={version:3,date:S.day,builtAt:new Date(now).toISOString(),entries:planData(plan),baseline:planData(baseline)};
  return '<script type="application/json" id="jackpot-entries">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
}

// The forward test of the v2 selection (research/jackpot-v2/PREREG.md, part F): entries frozen before the first tip.
export function forwardBox(f){
  const intro='<p class="subtle">Since Dec 29, when void risk became part of how entries are picked, each night’s five entries are frozen from this page before the first tip and graded, beside five entries built from the book’s prices alone at the same minute. '+
    'The verdict needs 30 nights: better if the chosen legs’ prices move toward them before tip (closing value above zero) and they hit at least 95% as often as stated.</p>';
  if(!f?.nights)return box('Forward test',intro+'<p class="subtle">No graded nights yet.</p>');
  const cv=f.meanClosingValue==null?'—':(f.meanClosingValue>=0?'+':'')+(100*f.meanClosingValue).toFixed(1)+'%';
  return box('Forward test',intro+grid(4,[metric('Nights',f.nights,f.verdict),
    metric('Nights with a winning entry',f.nightsWithHit,'expected '+f.expectedNightsWithHit.toFixed(1)),
    metric('Entries won',f.entriesWon,'book-only entries: '+f.baselineEntriesWon),
    metric('Closing value',cv,f.closingValueCi?'95% range '+(100*f.closingValueCi[0]).toFixed(1)+'% to '+(100*f.closingValueCi[1]).toFixed(1)+'%':'legs hit '+f.legsHit+' of '+f.legsGraded)]));
}

// An hour before the first game on the ticket, or now if that has passed.
const betTime=legs=>{
  const first=Math.min(...legs.map(l=>Date.parse(l.tip)).filter(Number.isFinite));
  return !Number.isFinite(first)?'tip':first-36e5<Date.now()?'tip, so now':new Date(first-36e5).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
};
export function entryPlanBox(plan){
  if(!plan?.tickets.length)return '';
  const R=jackpotRules, any=setChance(plan.tickets.map(bookTicket)), ranked=plan.anyHit;
  const rows=plan.tickets.map((t,i)=>{const c=bookChance(t);return ['Entry '+(i+1),t.legs.map(l=>esc(legShort(l))+(l.b2b?' '+b2bTag:'')).join(' · '),american(1/t.decimal),
    pct(c,1)+'<br><small>about 1 in '+Math.round(1/c)+'</small>',pct(voidRisk(t.legs),0)+'<br><small>bet near '+esc(betTime(t.legs))+'</small>'];});
  return box('Tonight’s '+plan.tickets.length+' '+(plan.tickets.length===1?'entry':'entries'),
    '<p class="subtle">Up to '+R.entries+' entries a night. These '+plan.tickets.length+' parlays at +2000 or longer have no player in common, so one late scratch sinks at most one, and they are chosen together for the best chance that at least one hits.</p>'+
    grid(2,[metric('Entries',plan.tickets.length+' of '+R.entries,plan.tickets.length<R.entries?'no more tickets without repeating a player':'no shared players'),
      metric('Chance at least one hits',pct(any,1),'about 1 night in '+Math.round(1/any)+' · book prices, league-wide swings included · GOING’s estimate, void risk included, '+pct(ranked,1))])+
    mixNote(plan)+
    table(['Entry','Legs','Odds','Chance It Hits','Void Risk'],rows)+
    '<p class="tiny">Void Risk is the chance at least one player sits if you bet now. A voided leg disqualifies the entry. It drops as tip gets closer, so the best time to bet is the last hour before the first game on the ticket, once lineups are out. The odds can move while you wait, so check that they are still +2000 or longer.</p>');
}

const americanFromDecimal=d=>d>=2?100*(d-1):-100/(d-1);
const oddsOf=p=>american(p);
export function modelLine(leg){
  const m=leg.modeled;
  if(!m)return '<p class="subtle">GOING model: no projection for this player at this line yet.</p>';
  const s=m.sched, sched=[s.home?'Home':'Away',s.b2b?'second night of a back-to-back (studs sit more often; check the injury report)':s.rest!=null?s.rest+' days of rest':null].filter(Boolean).join(' · ');
  return '<p><strong>GOING odds</strong> '+esc(oddsOf(m.chance)+' ('+pct(m.chance,1)+') · projects '+m.mean.toFixed(1)+' · book odds '+oddsText(leg.price)+' '+leg.provider)+'</p>'+
    '<p class="tiny">'+esc(accuracyNote(leg.stat,m.chance,leg.side))+'</p>'+
    '<p class="subtle">'+esc([m.criteria?(m.criteria.met?'Meets the data criteria: ':'Below the data criteria: ')+m.criteria.text:null,
      sched||null,m.outs.length?'teammates out: '+m.outs.join(', '):null].filter(Boolean).join(' · '))+'</p>'+
    (m.spot&&spotText(m.spot)?'<p class="subtle"><strong>Schedule spot</strong> '+esc(spotText(m.spot))+
      (['Points','Assists'].includes(leg.stat)?' (in GOING’s '+leg.stat.toLowerCase()+' projection)':' (shown only: no measured effect on '+leg.stat.toLowerCase()+')')+'</p>':'');
}

// Studs are never left off the page: every stud on tonight's slate is listed with GOING's odds beside the book's.
// Short form of the back-to-back or rest history at this line, for the studs table.
const spotCell=l=>{
  const s=l.situation;
  if(!s?.a?.n)return s?.kind==='b2b'?'<br><small>2nd night of a back-to-back (no earlier ones)</small>':'';
  const side=l.side==='Under'?'under':'over';
  return '<br><small>'+esc((s.kind==='b2b'?'2nd night of a back-to-back: ':(s.rest-1)+' days off: ')+side+' this line in '+s.a.hits+' of '+s.a.n+
    ' such games (avg '+s.a.avg.toFixed(1)+') vs '+s.b.hits+' of '+s.b.n+' other games (avg '+s.b.avg.toFixed(1)+')')+'</small>';
};

// Matchup board: tonight's legs grouped by how many of the four matchup reads favor them (defense vs position,
// defense vs player type, most reads past the line, season average past the line). One row per player and stat,
// at the line closest to even money. Matchup reads break near-ties on tickets; on graded legs they did not beat
// the prices on their own (research/jackpot-construction), so the hit chance column is the one to trust.
// Everything the page knows about one leg: record, GOING odds against the book, criteria, schedule and teammates
// out, matchup reads, and every reason (back-to-back history, teammate splits, form). Tickets and the Matchup board.
export function legDetail(leg){
  return '<p class="subtle">'+esc('This season '+leg.form.season.hits+'/'+leg.form.season.n+' · last 10 '+
      leg.form.last10.hits+'/'+leg.form.last10.n+' · Quoted '+timeLabel(leg.capturedAt))+'</p>'+
    modelLine(leg)+
    '<p><strong>Matchup</strong> '+esc((r=>r.length?r.length+' of 4 favorable: '+r.join(', '):'no favorable reads')(matchupReads(leg)))+'</p>'+
    '<p><strong>Why this leg</strong> '+esc(leg.reasons.join(' · '))+'</p>'+
    (leg.flags.length?'<p class="subtle">'+esc(leg.flags.join(' · '))+'</p>':'');
}

export function matchupBoard(legs,onTicketKeys=new Set()){
  const best=new Map();
  for(const l of legs){
    const k=l.player+'|'+l.stat+'|'+l.side, old=best.get(k);
    if(!old||Math.abs(l.chance-.5)<Math.abs(old.chance-.5))best.set(k,l);
  }
  const groupsFor=side=>[4,3,2,1].map(n=>({n,side,rows:[...best.values()].filter(l=>(l.side==='Under')===(side==='Under'))
    .map(l=>({l,reads:matchupReads(l)})).filter(x=>x.reads.length===n).sort((a,b)=>b.l.chance-a.l.chance)}));
  const prop=l=>l.milestone!=null?l.milestone+'+ '+l.stat.toLowerCase():l.side+' '+l.line+' '+l.stat.toLowerCase();
  const spotShort=l=>{
    const x=l.situation;
    if(!x)return l.b2b?'Back-to-back':'—';
    if(!x.a?.n)return x.kind==='b2b'?'Back-to-back · no earlier ones':'—';
    return (x.kind==='b2b'?'B2B: ':(x.rest-1)+' days off: ')+x.a.hits+' of '+x.a.n+' at this line vs '+x.b.hits+' of '+x.b.n+' other games';
  };
  const row=({l,reads})=>'<details class="mb-row"><summary>'+
    '<span class="mb-player">'+esc(l.name)+(l.stud?' <span class="badge g">Stud</span>':'')+(l.b2b?' '+b2bTag:'')+'<small>'+esc(l.team+' vs '+l.opp)+'</small></span>'+
    '<span>'+esc(prop(l))+'</span><span>'+bet(slip(l))+'</span><span class="mb-chance">'+pct(l.chance,1)+'</span>'+
    '<span class="mb-reads">'+esc(reads.join(', '))+'</span><span class="mb-spot">'+esc(spotShort(l))+'</span><span>'+(onTicketKeys.has(l.key)?'On a ticket':'')+'</span>'+
    '</summary><div class="mb-detail">'+legDetail(l)+'</div></details>';
  const head='<div class="mb-head"><span>Player</span><span>Prop</span><span>Book odds</span><span>Hit chance</span><span>Favorable reads</span><span>Back-to-back or rest at this line</span><span>Tickets</span></div>';
  const section=({n,rows,side})=>{
    if(!rows.length)return side==='Under'?'':'<h3>'+n+' of 4 favorable</h3><p class="subtle">None tonight.</p>';
    const shown=rows.slice(0,40);
    const body='<div class="mb-list">'+head+shown.map(row).join('')+'</div>'+(rows.length>shown.length?'<p class="tiny">'+esc('Showing the 40 with the highest hit chance of '+rows.length+'.')+'</p>':'');
    return n>=3||side==='Under'?'<h3>'+n+' of 4 favorable ('+rows.length+')</h3>'+body:'<details class="details"><summary>'+esc(n+' of 4 favorable ('+rows.length+')')+'</summary>'+body+'</details>';
  };
  return box('Matchup board','<p class="subtle">Tonight’s eligible legs by how many of the four matchup reads favor them, for Overs and for Unders: defense vs his position, defense vs his player type, most recent reads past the line, and his season average past the line. One row per player and stat, at the line closest to even money, sorted by hit chance. Tap a player for everything behind the leg.</p>'+
    '<h3 class="mb-side">Backing the Over</h3>'+groupsFor('Over').map(section).join('')+
    '<h3 class="mb-side">Backing the Under</h3>'+(()=>{const g=groupsFor('Under'), any=g.some(x=>x.rows.length);
      return '<p class="subtle">Fanatics posts Unders only on its two-sided main lines, about 50 a night; its 5+, 10+ ladders are Over-only. For an Under each read is flipped: the defense is strong against his position or player type, most recent reads fall below the line, and his season average sits below it. Sportsbook Unders were priced about as fairly as Overs on GOING’s graded legs.</p>'+
        (any?g.map(section).join(''):'<p class="subtle">No Fanatics Under passes the hard checks right now.</p>');})(),'Matchup reads help choose between tickets that are close. On their own they did not beat the book prices on 42,000 graded legs, so a 4 of 4 leg can still have a low hit chance; check that column.');
}

export function studsBox(candidates,rows,tickets,state){
  if(!state?.players)return box('Studs tonight','<p class="subtle">GOING’s player projections are not loaded for this slate, so studs cannot be listed yet.</p>');
  const ids=studIds(state), onTicket=new Set(tickets.flatMap(t=>t.legs.map(l=>l.key)));
  const tonight=new Map();
  for(const r of rows)if(r.player?.id&&ids.has(String(r.player.id)))tonight.set(String(r.player.id),r);
  for(const l of candidates)if(ids.has(String(l.player))&&!tonight.has(String(l.player)))tonight.set(String(l.player),{player:{id:l.player,name:l.name,team:l.team},opp:l.opp});
  if(!tonight.size)return box('Studs tonight','<p class="subtle">No stud has props posted for this slate yet.</p>');
  const out=[];
  for(const [id,row] of tonight){
    const legs=candidates.filter(l=>String(l.player)===id&&l.side==='Over');
    const name=row.player.name||state.players[id]?.name, team=row.player.team||state.players[id]?.team;
    if(!legs.length){
      const tag=rows.find(r=>String(r.player?.id)===id&&r.uncertain)?.uncertain;
      out.push([esc(name)+'<br><small>'+esc(team+(row.opp?' vs '+row.opp:''))+'</small>','—','—','—','—',
        esc(tag?'Injury tag: '+tag+'. Left out, because a void disqualifies the entry.':'No current price that passes the hard checks.')]);
      continue;
    }
    const byStat=new Map();
    for(const l of legs){
      const keep=byStat.get(l.stat)||[];
      keep.push(l);byStat.set(l.stat,keep);
    }
    let first=true;
    for(const [stat,list] of byStat){
      // The line nearest an even chance, plus any line on a ticket.
      const shown=[...new Set([list.reduce((a,b)=>Math.abs(b.chance-.5)<Math.abs(a.chance-.5)?b:a),...list.filter(l=>onTicket.has(l.key))])];
      for(const l of shown){
        const m=l.modeled;
        out.push([first?esc(name)+(l.b2b?' '+b2bTag:'')+'<br><small>'+esc(team+' vs '+l.opp)+'</small>':'',esc(l.milestone!=null?l.milestone+'+ '+stat.toLowerCase():l.side+' '+l.line+' '+stat.toLowerCase())+leanNote(l.player,l.stat,l.side),
          bet(slip(l))+(l.provider!=='Fanatics'?'<br><small>about '+esc(oddsText(Math.round(americanFromDecimal(l.decimal))))+' at Fanatics</small>':''),
          m?esc(oddsOf(m.chance)+' ('+pct(m.chance,1)+')')+(m.criteria?.met?'<br><small>meets criteria</small>':''):'—',
          pct(l.chance,1),esc(onTicket.has(l.key)?'On a ticket':'Not on a ticket')+spotCell(l)]);
        first=false;
      }
    }
  }
  return box('Studs tonight','<p class="subtle">Each team’s top two players by projected usage, plus anyone projected for 24+ points. They are never filtered out: form and matchup checks do not apply to them, only the hard checks (no injury tag, a current price, the game not started). Within 2% of the best ticket’s chance, tickets with studs go first, so a stud is off a ticket only when every ticket with him is more than 2% less likely to hit.</p>'+
    table(['Player','Prop','Book odds','GOING odds','Hit chance','Status and tonight’s spot'],out),'GOING odds: the model alone (projected minutes, shots, rebounds and assists, adjusted for teammates out, home and rest). Hit chance: GOING’s best estimate that the leg hits, from the book price and the model together.');
}

export function nbaJackpotAction(act,value){
  if(act==='nbaJackpotNext'){
    const state=draft();
    for(const key of JSON.parse(value))state.skipped[state.source].add(key);
    return true;
  }
  if(act==='nbaJackpotTop'){const state=draft();state.skipped[state.source].clear();return true;}
  const player=act==='nbaJackpotBlockPlayer'||act==='nbaJackpotUnblockPlayer';
  const key=player?playerBlocksKey:legBlocksKey();
  const entries=blocks(key);
  if(act==='nbaJackpotBlockLeg'||act==='nbaJackpotBlockPlayer')entries.set(...JSON.parse(value));
  else if(act==='nbaJackpotUnblockLeg'||act==='nbaJackpotUnblockPlayer')entries.delete(value);
  else if(act==='nbaJackpotClear')entries.clear();
  else return false;
  saveBlocks(key,entries);
  if(act==='nbaJackpotClear')saveBlocks(playerBlocksKey,new Map());
  for(const skip of Object.values(draft().skipped))skip.clear();
  return true;
}

function blockControls(legs,players){
  if(!legs.size&&!players.size)return '';
  const entries=[...legs].map(([key,name])=>btn('Unblock '+esc(name),'nbaJackpotUnblockLeg',key,'outline'))
    .concat([...players].map(([key,name])=>btn('Unblock '+esc(name),'nbaJackpotUnblockPlayer',key,'outline')));
  return box('Blocks',tools(entries.join('')+btn('Clear all blocks','nbaJackpotClear','','outline'))+
    '<p class="subtle">Leg blocks apply to this slate. Player blocks apply to future slates in this browser.</p>');
}

function ticketCard(ticket){
  const shared=ticket.groups.filter(group=>group.n);
  const format=shared.length?(ticket.groups.length===1?'Same-game parlay':'Same-game plus'):'Cross-game parlay';
  const notes=shared.length?'<p class="subtle">'+esc(shared.map(group=>{
    const leg=ticket.legs.find(row=>row.game===group.game);
    if(group.parts?.length)return matchup(leg)+' · '+group.parts.map(part=>part.team+' legs: '+part.hits+'/'+part.n+
      ' prior shared games hit all').join(' · ')+' · the two teams are treated as independent';
    return matchup(leg)+' · '+group.hits+'/'+group.n+' prior shared games hit all these lines';
  }).join(' · '))+'</p>':'';
  const builders=builderCount(ticket.legs);
  const references=ticket.legs.filter(leg=>leg.provider!=='Fanatics').length;
  const value=ticket.chance*ticket.decimal-1;
  const studCount=ticket.legs.filter(l=>l.stud).length, qual=ticket.legs.filter(l=>l.modeled?.criteria?.met).length;
  const swap=ticket.matchupOver?'<p class="subtle">'+esc('Chosen for its players ('+studCount+' studs, '+qual+' legs meeting the data criteria, '+
    ticketMatchup(ticket).toFixed(1)+' of 4 favorable matchup reads a leg; the alternative had '+ticket.matchupOver.studs+', '+ticket.matchupOver.qualified+
    ' and '+ticket.matchupOver.reads.toFixed(1)+') over a ticket within 2% of its chance by GOING’s numbers.')+'</p>':'';
  return swap+grid(4,[metric('Estimated combined odds',american(1/ticket.decimal),
    references?references+' reference '+(references===1?'leg needs':'legs need')+' Fanatics verification':'Fanatics leg prices'),
    metric('Chance this parlay hits',pct(bookChance(ticket),1),'about 1 in '+Math.round(1/bookChance(ticket))+' by the book’s prices · GOING '+pct(ticket.chance,1)),
    metric('Void Risk',pct(voidRisk(ticket.legs),0),'chance a player sits if you bet now · best time to bet: near '+betTime(ticket.legs)),
    metric('Ticket',ticket.legs.length+' legs',format+(builders?' · '+builders+' builder':''))])+notes+
    slipTicket(ticket.legs.map(leg=>({...slip(leg),label:label(leg)})),{books:['Fanatics'],name:'parlay',min:2000,note:'Before you place it, check that the Jackpot promo shows on the slip and that the odds still meet its minimum.'})+
    copyTicket('GOING NBA Jackpot ticket',ticket.legs.map(leg=>label(leg)+', '+matchup(leg)+', '+oddsText(leg.price)+' '+leg.provider))+
    '<ol class="parlay-pool">'+ticket.legs.map(leg=>'<li><div class="parlay-pool-row"><div><strong>'+esc(label(leg))+'</strong>'+(leg.b2b?' '+b2bTag:'')+
      '<div>'+(leg.stud?'<span class="badge g">Stud</span> ':'')+esc(matchup(leg)+' · ')+bet(slip(leg))+esc((isBuilder(leg)?' · Builder milestone':isAlternate(leg)?' · Plus-money alternate':'')+
        (leg.provider!=='Fanatics'?' · No Fanatics price at the last update; about '+oddsText(Math.round(americanFromDecimal(leg.decimal)))+' expected there':''))+'</div></div>'+
      '<strong>'+pct(leg.priceChance??leg.chance,1)+'</strong></div>'+
      leanNote(leg.player,leg.stat,leg.side)+legDetail(leg)+
      tools(legEvidenceButton(leg)+btn('Block leg','nbaJackpotBlockLeg',JSON.stringify([leg.key,label(leg)]),'outline')+
        btn('Block player','nbaJackpotBlockPlayer',JSON.stringify([String(leg.player),leg.name]),'outline'))+'</li>').join('')+'</ol>';
}

// Aim for the target odds first; settle for the promo minimum when nothing reaches them.
function ticketSearch(pool,logs,skip,requiredBook){
  const aimed=searchAt(pool,logs,skip,requiredBook,jackpotTarget);
  if(aimed.tickets.length>=3)return aimed;
  const base=searchAt(pool,logs,skip,requiredBook,jackpotMinimum);
  if(!aimed.tickets.length)return base;
  // A small slate can hold one or two tickets at the target: list tickets nearer +2000 after them.
  const seen=new Set(aimed.tickets.map(t=>nbaJackpotTicketKey(t.legs)));
  return {...aimed,tickets:[...aimed.tickets,...base.tickets.filter(t=>!seen.has(nbaJackpotTicketKey(t.legs)))].slice(0,3)};
}
function searchAt(pool,logs,skip,requiredBook,minimum){
  const search=(legs,l,s,b,range,long=null)=>searchRange(legs,l,s,b,range,long,minimum);
  const banded=search(pool,logs,skip,requiredBook,jackpotLegRange);
  const mixed=search(pool,logs,skip,requiredBook,jackpotLongshot.range,jackpotLongshot.long);
  // A longshot ticket far less likely than the best ticket is not worth showing.
  const longshot=mixed.tickets[0]&&(!banded.tickets[0]||mixed.tickets[0].chance>=.8*banded.tickets[0].chance)?{longshot:mixed.tickets[0]}:{};
  if(banded.tickets.length)return {...banded,...longshot};
  if(mixed.tickets.length)return {...mixed,longshot:null,mixedOnly:true};
  return {...search(pool,logs,skip,requiredBook,null),wide:true};
}
// Show varied tickets: three searches in turn, each leaving out players already on two shown tickets.
function searchRange(pool,logs,skip,requiredBook,legRange,long,minimum){
  // A one-game slate: tickets take legs from both teams when one can reach +2000 that way.
  const oneGame=new Set(pool.map(leg=>leg.game)).size===1;
  if(oneGame){
    const mixed=searchFrom(pool,logs,skip,requiredBook,legRange,long,true,minimum);
    if(mixed.tickets.length)return mixed;
  }
  return searchFrom(pool,logs,skip,requiredBook,legRange,long,false,minimum);
}
// The page draws again whenever live data arrives, often with nothing new for this search. Keep the results for one set
// of legs and history; any change to either starts over.
const searches=new Map(),pools=new WeakMap();
function findTickets(pool,{logs,skip,...rest}){
  let legs=pools.get(pool);
  if(legs===undefined)pools.set(pool,legs=JSON.stringify(pool));
  const key=legs.length+'|'+JSON.stringify(rest)+'|'+[...(skip||[])].sort().join('~');
  const saved=searches.get(key);
  if(saved?.legs===legs&&saved.logs===logs)return saved.result;
  if(searches.size>40)searches.clear();
  const result=findNbaJackpot(pool,{logs,skip,...rest});
  searches.set(key,{legs,logs,result});
  return result;
}
function searchFrom(pool,logs,skip,requiredBook,legRange,long,bothTeams,minimum){
  const first=searchTop(pool,logs,skip,requiredBook,legRange,long,1,bothTeams,minimum);
  const tickets=[...first.tickets], uses=new Map();
  const count=ticket=>{for(const id of new Set(ticket.legs.map(leg=>String(leg.player))))uses.set(id,(uses.get(id)||0)+1);};
  tickets.forEach(count);
  let limited=first.limited;
  while(tickets.length&&tickets.length<3){
    const open=pool.filter(leg=>(uses.get(String(leg.player))||0)<2);
    const shown=new Set([...skip,...tickets.map(ticket=>nbaJackpotTicketKey(ticket.legs))]);
    const next=findTickets(open,{logs,count:1,requiredBook,legRange,long,bothTeams,minimum,skip:shown});
    limited||=next.limited;
    if(!next.tickets.length)break;
    tickets.push(next.tickets[0]);count(next.tickets[0]);
  }
  return {...first,tickets,limited};
}
function searchTop(pool,logs,skip,requiredBook,legRange,long,count,bothTeams,minimum){
  const options={logs,count,requiredBook,legRange,long,bothTeams,minimum};
  // Near-ties go to the stronger matchups: search a few top tickets, then let preferMatchups pick within 2%.
  const top=findTickets(pool,{...options,skip,count:Math.max(count,matchupPool)});
  const result={...top,tickets:preferMatchups(top.tickets).slice(0,count)};
  if(!skip.size||result.tickets.length||result.limited)return result;
  const first=findTickets(pool,options);
  if(first.tickets.length){skip.clear();return {...first,cycled:true};}
  return first;
}

function ticketResults({tickets,limited,cycled,wide,longshot,mixedOnly},skip,{reference=false}={}){
  const [best,...alternatives]=tickets;
  if(!best)return empty(limited?'The search reached its limit before finding a ticket.':
    'No +2000 ticket with at least '+jackpotMinLegs+' player props was found with the current prices and blocks.');
  const controls=tools(btn(reference?'Find more reference tickets':'Find more tickets',
    'nbaJackpotNext',JSON.stringify([...tickets,...(longshot?[longshot]:[])].map(ticket=>nbaJackpotTicketKey(ticket.legs))),'outline')+
    (skip.size?btn('Back to top tickets','nbaJackpotTop','','outline'):''));
  const otherTickets=alternatives.map(ticket=>'<details class="details"><summary>'+esc(ticket.legs.length+' legs · '+
    american(1/ticket.decimal)+' · '+pct(bookChance(ticket),1)+' chance it hits by the book’s prices')+'</summary>'+ticketCard(ticket)+'</details>').join('');
  const range=wide?'<p role="status" class="subtle">No ticket reached +2000 with every leg priced from -400 to +400, so these tickets allow any leg price.</p>':
    mixedOnly?'<p role="status" class="subtle">No ticket reached +2000 with every leg priced from -400 to +400, so each of these has one longer leg.</p>':'';
  const mix=longshot?'<h3>With one longshot</h3><p class="subtle">One leg from +400 to +1500, the rest from -400 to +400.</p>'+
    '<details class="details"><summary>'+esc(longshot.legs.length+' legs · '+american(1/longshot.decimal)+' · '+
      pct(bookChance(longshot),1)+' chance it hits by the book’s prices')+'</summary>'+ticketCard(longshot)+'</details>':'';
  const notice=cycled?'<p role="status" class="subtle">No further tickets met +2000. Showing the top tickets again.</p>':
    limited?'<p role="status" class="subtle">Search limit reached. Showing the best results found.</p>':'';
  return controls+range+notice+ticketCard(best)+mix+(otherTickets?'<h3>Alternative tickets</h3>'+otherTickets:'');
}

const relaxedNote=show=>show?'<p role="status" class="subtle">No +2000 ticket passed the full Suggested Parlays form and matchup checks '+
  'on this slate, so these tickets use only the promo rules (3 or more player props, +2000 or longer) and the hard checks: '+
  'no injury tag (a voided leg disqualifies the entry), a current price, the game not started and at least 5 game logs. Leg chances still come from market prices.</p>':'';

export function nbaJackpotPage({rows,alternates,logs,referenceRows},now=Date.now()){
  const legs=blocks(legBlocksKey()),players=blocks(playerBlocksKey),state=draft();
  const pool=relaxed=>{
    const candidates=jackpotProps(rows,alternates,logs,now,referenceRows,{relaxed,opportunity:S.opportunity,situations:S.nbaSituations,games:S.nbaGames||[]});
    const props=candidates.filter(leg=>!legs.has(leg.key)&&!players.has(String(leg.player)));
    return {relaxed,candidates,props,dk:props.filter(leg=>leg.provider!=='Fanatics')};
  };
  // Full Suggested Parlays checks first. When they leave no +2000 ticket (common on one- or two-game slates),
  // rebuild with only the promo rules and the hard checks.
  const full=pool(false);
  let chosen=full, fanaticsResult=ticketSearch(full.props,logs,state.skipped.Fanatics,'Fanatics'), relaxedPool=null;
  if(!fanaticsResult.tickets.length){
    relaxedPool=pool(true);
    const relaxedResult=ticketSearch(relaxedPool.props,logs,state.skipped.Fanatics,'Fanatics');
    if(relaxedResult.tickets.length){chosen=relaxedPool;fanaticsResult=relaxedResult;}
  }
  const {candidates,props}=chosen;
  const fanatics=props.filter(leg=>leg.provider==='Fanatics').length;
  let dk=chosen.dk, dkRelaxed=chosen.relaxed, dkResult=null;
  const showReferences=!fanaticsResult.tickets.length&&(full.dk.length>=jackpotMinLegs||relaxedPool?.dk.length>=jackpotMinLegs);
  if(showReferences){
    dkResult=ticketSearch(full.dk,logs,state.skipped.DraftKings);
    if(!dkResult.tickets.length&&relaxedPool){
      const relaxedResult=ticketSearch(relaxedPool.dk,logs,state.skipped.DraftKings);
      if(relaxedResult.tickets.length){dk=relaxedPool.dk;dkRelaxed=true;dkResult=relaxedResult;}
    }
  }
  state.source=showReferences?'DraftKings':'Fanatics';
  const builders=builderCount(props), plus=props.filter(isAlternate).length-builders;
  const summary='<p class="subtle">'+esc(props.length+' eligible player props · '+builders+' builder lines · '+plus+
    ' plus-money alternates · '+fanatics+' Fanatics quotes · '+dk.length+' DraftKings and Kalshi references')+'</p>'+
    (dk.length?'<p class="subtle">'+esc('Fanatics prices are posted for '+fanatics+' of '+props.length+' eligible legs. The rest use the Kalshi or DraftKings price and count at their estimated Fanatics price (usually shorter), so tickets still reach +2000 at Fanatics. Confirm the combined odds in the betslip.')+'</p>':'');
  const header='<h1>Fanatics NBA Jackpot</h1>'+slate({navOnly:true,date:true})+
    tools(btn('Check for updates','nbaParlayCheck',''))+
    '<p class="subtle">One goal: hit a +2000 player-prop parlay. GOING finds the parlays of '+jackpotMinLegs+' or more player props at +2000 or longer that are most likely to hit. '+
    'Fanatics is the promo sportsbook. DraftKings and Kalshi fill in lines Fanatics has not posted, as references. '+
    'Tickets aim for about +2200, so a small price move does not drop them under +2000. Check the total on the Fanatics betslip: if it shows less than +2000, use another ticket.</p>'+rulesNote();
  const explanation='<p class="subtle">How the parlay is chosen: each leg starts from the sharpest price for that line (Kalshi or DraftKings, margin removed). '+
    'GOING then moves it a little toward its own projection of the player (minutes, usage, teammates out, rest), and lowers it for the chance he sits: a voided leg disqualifies the entry, and on the second night of a back-to-back a player is about three times as likely to sit. '+
    'So back-to-back players are mostly left off tickets early in the day and can return in the last hour. When a teammate is ruled out and Fanatics has not moved its price yet, that leg ranks higher because the sharper books already have. '+
    'When two tickets are within 2% of each other, one with Unders goes first: most entries are probably Overs, so a winning Under ticket should share the prize with fewer people. '+
    'The spread, the total, the weekday and rest were tested on nine seasons and did not beat the price, so they are not used. Recent hit rates, matchup reads and stud status were tested and did not add to the price, so they break near-ties only. '+
    'The search picks the legs that reach +2000 with the highest chance of all hitting: cross-game, one leg per player. '+
    'The chance shown is the book’s: on past slates, tickets picked by GOING’s numbers hit less often than GOING said, while the book’s chance held up. '+
    'Same-game parlays count for the promo, but different players in the same game hit together no more often than their prices imply (0.94 to 0.99 of it), so tickets take one leg per game and use same-game legs only when a small slate leaves no other way to +2000. '+
    'Even the best five entries hit about 1 night in 5 or 6, so playing all '+jackpotRules.entries+', with no player shared, is the biggest lever.</p>';
  const unavailable=candidates.some(leg=>leg.provider==='Fanatics')?'Your blocks excluded every eligible Fanatics leg.':
    rows.some(row=>fanaticsQuoteRecent(row.quote.capturedAt,now))?'No current Fanatics props passed the Jackpot filters.':
      'No current Fanatics prop quotes match this slate. Fanatics prices older than 90 minutes are not used, because tickets built on them often fall under +2000 at the betslip. Check back after the next update.';
  const main=fanatics?relaxedNote(chosen.relaxed&&fanaticsResult.tickets.length)+ticketResults(fanaticsResult,state.skipped.Fanatics):empty(unavailable);
  const reference=showReferences?box('DraftKings and Kalshi reference tickets',
    '<p class="subtle">These estimates use DraftKings and Kalshi prices only. Verify each exact line, the combined odds and promo eligibility in Fanatics.</p>'+
    relaxedNote(dkRelaxed&&dkResult.tickets.length)+ticketResults(dkResult,state.skipped.DraftKings,{reference:true})):'';
  // Five entries: the best tickets with disjoint players, from -400 to +400 legs when possible.
  let plan=null;
  if(fanatics&&fanaticsResult.tickets.length){
    plan=nightPlan(props,{logs,requiredBook:'Fanatics'});
  }
  const shownTickets=[...fanaticsResult.tickets,...(fanaticsResult.longshot?[fanaticsResult.longshot]:[]),...(plan?.tickets||[])];
  // The deploy freezes these entries from the published page (scripts/nba-jackpot-freeze.mjs opens it with ?freeze=1).
  // That capture also builds the book-only entries the change is graded against, from the same legs at the same minute.
  let baseline=null;
  if(plan?.tickets.length&&typeof location!=='undefined'&&/[?&]freeze=1/.test(location.search)){
    const bookPool=props.map(l=>({...l,chance:l.priceChance??l.chance}));
    baseline=nightPlan(bookPool,{logs,requiredBook:'Fanatics'});
  }
  const wrap=(name,html)=>html?fold(name,html):'';
  return header+blockControls(legs,players)+box('Best estimated +2000 parlay',summary+main+explanation)+entryPlanBox(plan)+entryPlanData(plan,baseline,now)+wrap('Studs on the slate',studsBox(candidates,rows,shownTickets,S.opportunity))+
    wrap('Matchup board',matchupBoard(props,new Set(shownTickets.flatMap(t=>t.legs.map(l=>l.key)))))+reference+
    wrap('Running test',forwardBox(S.jackpotRecord?.nbaForward))+wrap('Past slates',jackpotRecordBox(S.jackpotRecord,{sport:'nba'}));
}
