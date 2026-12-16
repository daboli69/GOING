import {current as S,box,empty,esc,grid,metric,slate,tools,btn,local,keep,toast,table} from './ui.mjs';
import {american,pct} from './math.mjs';
import {timeLabel} from './parlay-ui.mjs';
import {legEvidenceButton} from './nba-evidence-view.mjs';
import {jackpotRecordBox} from './jackpot-record-view.mjs';
import {studIds} from './nba-jackpot-players.mjs';
import {fanaticsQuoteRecent,findNbaJackpot,jackpotEntryPlan,jackpotEntryValue,jackpotLegRange,jackpotLongshot,jackpotMinLegs,jackpotProps,jackpotRules,matchupPool,matchupReads,nbaJackpotTicketKey,preferMatchups,ticketLegRatio,ticketMatchup,ticketPreference} from './nba-jackpot-engine.mjs';

const oddsText=price=>Number(price)>0?'+'+Number(price):String(price);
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


const money=x=>(x<0?'−$':'$')+Math.abs(x).toFixed(2);
const count=n=>n>=1e6?'over a million':Math.round(n).toLocaleString('en-US');
const legShort=leg=>leg.name+(leg.side==='Under'?' under ':' ')+(leg.milestone!=null?leg.milestone+'+':leg.line)+' '+leg.stat.toLowerCase();
export function rulesNote(){
  const R=jackpotRules;
  return '<p class="subtle"><strong>Promo rules used here</strong> '+esc(R.minLegs+'+ player props at '+R.minOdds+' or longer, $'+R.minStake+
    '+ cash, opted in on the betslip, up to '+R.entries+' entries a night. Each Jackpot Night splits $'+R.pool.toLocaleString('en-US')+' '+R.currency+
    ' among winning entries, on top of the parlay’s own payout. A voided leg, including a Fair Play void, disqualifies the entry. '+
    'Published for '+R.window+'; confirm the promo is running tonight and its current terms in the Fanatics app.')+'</p>';
}
export function entryPlanBox(plan,record){
  if(!plan?.tickets.length)return '';
  const R=jackpotRules, {ratio,n}=ticketLegRatio(record), value=t=>jackpotEntryValue(t,{legRatio:ratio}), v=value(plan.tickets[0]);
  const rows=plan.tickets.map((t,i)=>{const e=value(t);return ['Entry '+(i+1),esc(t.legs.map(legShort).join(' · ')),
    american(1/t.decimal),pct(t.chance,1)+(ratio<1?'<br><small>'+pct(e.chance,1)+' after the record</small>':''),
    e.breakeven===Infinity?'any number, if the estimate holds':'under '+count(e.breakeven)];});
  return box('Tonight’s '+plan.tickets.length+' '+(plan.tickets.length===1?'entry':'entries'),
    '<p class="subtle">The jackpot pays per winning entry, not per dollar, so each entry is worth the most at the $'+R.minStake+
    ' minimum. These are the best tickets with no player in common, so one scratch or one cold night cannot sink several entries.</p>'+
    grid(3,[metric('Entries',plan.tickets.length+' of '+R.entries,plan.tickets.length<R.entries?'no more tickets without repeating a player':'no shared players'),
      metric('Chance at least one hits',pct(1-plan.tickets.reduce((a,t)=>a*(1-value(t).chance),1),1),'after the record · entries treated as independent'),
      metric('Entry 1 at $'+R.minStake,money(v.parlay)+' cash',
        'expected from the parlay · plus '+money(v.shareAt(100))+' '+R.currency+' if 100 entries win, '+money(v.shareAt(1000))+' if 1,000')])+
    table(['Entry','Legs','Odds','Hit chance','Worth it if winning entries are'],rows)+
    (ratio<1?'<p class="tiny">Values use each ticket’s chance lowered by GOING’s record: past ticket legs hit '+pct(ratio,1)+' as often as estimated ('+n+' legs), applied once per leg, because the search favors legs whose estimates look best.</p>':'')+
    '<p class="tiny">Expected '+R.currency+' per entry is its hit chance × $'+R.pool.toLocaleString('en-US')+' ÷ the number of winning entries, which Fanatics does not publish. '+
    'The last column is where that '+R.currency+' outweighs the parlay’s expected cash loss. '+R.currency+' is not cash: it is spent at Fanatics and expires.</p>');
}

const americanFromDecimal=d=>d>=2?100*(d-1):-100/(d-1);
const oddsOf=p=>american(p);
export function modelLine(leg){
  const m=leg.modeled;
  if(!m)return '<p class="subtle">'+(leg.side==='Over'?'GOING model: no projection for this player yet.':'GOING model odds are shown for Overs only.')+'</p>';
  const s=m.sched, sched=[s.home?'Home':'Away',s.b2b?'second night of a back-to-back (studs sit more often; check the injury report)':s.rest!=null?s.rest+' days of rest':null].filter(Boolean).join(' · ');
  const gap=m.chance-leg.priceChance;
  return '<p><strong>GOING odds</strong> '+esc(oddsOf(m.chance)+' ('+pct(m.chance,1)+', projects '+m.mean.toFixed(1)+')'+
      ' · book '+oddsText(leg.price)+' '+leg.provider+' ('+pct(leg.priceChance,1)+' after its margin)'+
      ' · '+(Math.abs(gap)<.01?'model agrees with the price':'model '+(gap>0?'higher':'lower')+' by '+pct(Math.abs(gap),1))+
      ' · used '+pct(leg.chance,1))+'</p>'+
    '<p class="subtle">'+esc((m.criteria?(m.criteria.met?'Meets the data criteria: ':'Below the data criteria: ')+m.criteria.text:'')+
      (sched?' · '+sched:'')+(m.outs.length?' · teammates out: '+m.outs.join(', '):''))+'</p>';
}

// Studs are never left off the page: every stud on tonight's slate is listed with GOING's odds beside the book's.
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
        out.push([first?esc(name)+'<br><small>'+esc(team+' vs '+l.opp)+'</small>':'',esc(l.milestone!=null?l.milestone+'+ '+stat.toLowerCase():l.side+' '+l.line+' '+stat.toLowerCase()),
          esc(oddsText(l.price)+' '+l.provider)+(l.provider!=='Fanatics'?'<br><small>about '+esc(oddsText(Math.round(americanFromDecimal(l.decimal))))+' at Fanatics</small>':''),
          m?esc(oddsOf(m.chance))+'<br><small>'+pct(m.chance,1)+(m.criteria?.met?' · meets criteria':'')+'</small>':'—',
          pct(l.chance,1),esc(onTicket.has(l.key)?'On a ticket':'Not on a ticket')]);
        first=false;
      }
    }
  }
  return box('Studs tonight','<p class="subtle">Each team’s top two players by projected usage, plus anyone projected for 24+ points. They are never filtered out: form and matchup checks do not apply to them, only the hard checks (no injury tag, a current price, the game not started). Within 2% of the best ticket’s chance, tickets with studs go first, so a stud is off a ticket only when every ticket with him is more than 2% less likely to hit.</p>'+
    table(['Player','Prop','Book odds','GOING odds','Chance used','Status'],out),'GOING odds: the model alone (projected minutes, shots, rebounds and assists, adjusted for teammates out, home and rest). Chance used: the blend of the book price and the model that ranks tickets.');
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
    ' and '+ticket.matchupOver.reads.toFixed(1)+') over a ticket at '+pct(ticket.matchupOver.chance,1)+', within 2% of its chance.')+'</p>':'';
  return swap+grid(3,[metric('Estimated combined odds',american(1/ticket.decimal),
    references?references+' reference '+(references===1?'leg needs':'legs need')+' Fanatics verification':'Fanatics leg prices'),
    metric('Estimated hit chance',pct(ticket.chance,1),'Fair odds '+american(ticket.chance)+' · pays '+
      (value>=0?pct(value,1)+' more':pct(-value,1)+' less')+' than fair'),
    metric('Ticket',ticket.legs.length+' legs',format+(builders?' · '+builders+' builder':''))])+notes+
    '<ol class="parlay-pool">'+ticket.legs.map(leg=>'<li><div class="parlay-pool-row"><div><strong>'+esc(label(leg))+'</strong>'+
      '<div>'+(leg.stud?'<span class="badge good">Stud</span> ':'')+esc(matchup(leg)+' · '+oddsText(leg.price)+' '+leg.provider+
        (isBuilder(leg)?' · Builder milestone':isAlternate(leg)?' · Plus-money alternate':'')+
        (leg.provider!=='Fanatics'?' · Fanatics has not posted this price; about '+oddsText(Math.round(americanFromDecimal(leg.decimal)))+' expected there':''))+'</div></div>'+
      '<strong>'+pct(leg.chance,1)+'</strong></div>'+
      '<p class="subtle">'+esc('Estimate from the '+leg.basis+' price · hit-rate model '+pct(leg.modelChance,1)+
        ' · Season '+leg.form.season.hits+'/'+leg.form.season.n+' · L10 '+
        leg.form.last10.hits+'/'+leg.form.last10.n+' · Quoted '+timeLabel(leg.capturedAt))+'</p>'+
      modelLine(leg)+
      '<p><strong>Matchup</strong> '+esc((r=>r.length?r.length+' of 4 favorable: '+r.join(', '):'no favorable reads')(matchupReads(leg)))+'</p>'+
      '<p><strong>Why this leg</strong> '+esc(leg.reasons.join(' · '))+'</p>'+
      (leg.flags.length?'<p class="subtle">'+esc(leg.flags.join(' · '))+'</p>':'')+
      tools(legEvidenceButton(leg)+btn('Block leg','nbaJackpotBlockLeg',JSON.stringify([leg.key,label(leg)]),'outline')+
        btn('Block player','nbaJackpotBlockPlayer',JSON.stringify([String(leg.player),leg.name]),'outline'))+'</li>').join('')+'</ol>';
}

function ticketSearch(pool,logs,skip,requiredBook){
  const banded=search(pool,logs,skip,requiredBook,jackpotLegRange);
  const mixed=search(pool,logs,skip,requiredBook,jackpotLongshot.range,jackpotLongshot.long);
  // A longshot ticket far less likely than the best ticket is not worth showing.
  const longshot=mixed.tickets[0]&&(!banded.tickets[0]||mixed.tickets[0].chance>=.8*banded.tickets[0].chance)?{longshot:mixed.tickets[0]}:{};
  if(banded.tickets.length)return {...banded,...longshot};
  if(mixed.tickets.length)return {...mixed,longshot:null,mixedOnly:true};
  return {...search(pool,logs,skip,requiredBook,null),wide:true};
}
// Show varied tickets: three searches in turn, each leaving out players already on two shown tickets.
function search(pool,logs,skip,requiredBook,legRange,long=null){
  // A one-game slate: tickets take legs from both teams when one can reach +2000 that way.
  const oneGame=new Set(pool.map(leg=>leg.game)).size===1;
  if(oneGame){
    const mixed=searchFrom(pool,logs,skip,requiredBook,legRange,long,true);
    if(mixed.tickets.length)return mixed;
  }
  return searchFrom(pool,logs,skip,requiredBook,legRange,long,false);
}
function searchFrom(pool,logs,skip,requiredBook,legRange,long,bothTeams){
  const first=searchTop(pool,logs,skip,requiredBook,legRange,long,1,bothTeams);
  const tickets=[...first.tickets], uses=new Map();
  const count=ticket=>{for(const id of new Set(ticket.legs.map(leg=>String(leg.player))))uses.set(id,(uses.get(id)||0)+1);};
  tickets.forEach(count);
  let limited=first.limited;
  while(tickets.length&&tickets.length<3){
    const open=pool.filter(leg=>(uses.get(String(leg.player))||0)<2);
    const shown=new Set([...skip,...tickets.map(ticket=>nbaJackpotTicketKey(ticket.legs))]);
    const next=findNbaJackpot(open,{logs,count:1,requiredBook,legRange,long,bothTeams,skip:shown});
    limited||=next.limited;
    if(!next.tickets.length)break;
    tickets.push(next.tickets[0]);count(next.tickets[0]);
  }
  return {...first,tickets,limited};
}
function searchTop(pool,logs,skip,requiredBook,legRange,long,count,bothTeams){
  const options={logs,count,requiredBook,legRange,long,bothTeams};
  // Near-ties go to the stronger matchups: search a few top tickets, then let preferMatchups pick within 2%.
  const top=findNbaJackpot(pool,{...options,skip,count:Math.max(count,matchupPool)});
  const result={...top,tickets:preferMatchups(top.tickets).slice(0,count)};
  if(!skip.size||result.tickets.length||result.limited)return result;
  const first=findNbaJackpot(pool,options);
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
    american(1/ticket.decimal)+' projected · '+pct(ticket.chance,1)+' estimated hit chance')+'</summary>'+ticketCard(ticket)+'</details>').join('');
  const range=wide?'<p role="status" class="subtle">No ticket reached +2000 with every leg priced from -400 to +400, so these tickets allow any leg price.</p>':
    mixedOnly?'<p role="status" class="subtle">No ticket reached +2000 with every leg priced from -400 to +400, so each of these has one longer leg.</p>':'';
  const mix=longshot?'<h3>With one longshot</h3><p class="subtle">One leg from +400 to +1500, the rest from -400 to +400.</p>'+
    '<details class="details"><summary>'+esc(longshot.legs.length+' legs · '+american(1/longshot.decimal)+' projected · '+
      pct(longshot.chance,1)+' estimated hit chance')+'</summary>'+ticketCard(longshot)+'</details>':'';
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
    const candidates=jackpotProps(rows,alternates,logs,now,referenceRows,{relaxed,opportunity:S.opportunity});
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
    '<p class="subtle">GOING ranks parlays with '+jackpotMinLegs+' or more player props at +2000 or longer by estimated hit chance, with every leg priced from -400 to +400 when possible, plus one ticket that mixes in a single longshot. '+
    'Fanatics is the promo sportsbook. DraftKings and Kalshi fill in lines Fanatics has not posted, as references. '+
    'Confirm each reference line, the +2000 minimum and promo eligibility in the Fanatics betslip.</p>'+rulesNote();
  const explanation='<p class="subtle">Player legs must pass Suggested Parlays’ matchup, type, form and lineup checks. '+
    'Each leg’s hit chance comes from the Kalshi or DraftKings price for the same line, less a small margin, because on graded legs that predicted results better than season hit rates. '+
    'The leg uses its own price when no other book has the line. The hit-rate model is shown for reference. '+
    'Matchups break near-ties: among tickets within 2% of the best chance, the one with the most favorable matchup reads goes first. They do not outrank a clearly likelier ticket, because on 42,000 graded legs no matchup or form read beat the sharper prices, which already include them. '+
    'Same-game player combinations use prior shared games to estimate how often the lines hit together. '+
    'A +2000 ticket hits about 1 time in 21 before the book’s margin, so the best edge is a Fanatics price longer than the fair price.</p>';
  const unavailable=candidates.some(leg=>leg.provider==='Fanatics')?'Your blocks excluded every eligible Fanatics leg.':
    rows.some(row=>fanaticsQuoteRecent(row.quote.capturedAt,now))?'No current Fanatics props passed the Jackpot filters.':
      'No current Fanatics prop quotes match this slate. Quotes expire after 6 hours.';
  const main=fanatics?relaxedNote(chosen.relaxed&&fanaticsResult.tickets.length)+ticketResults(fanaticsResult,state.skipped.Fanatics):empty(unavailable);
  const reference=showReferences?box('DraftKings and Kalshi reference tickets',
    '<p class="subtle">These estimates use DraftKings and Kalshi prices only. Verify each exact line, the combined odds and promo eligibility in Fanatics.</p>'+
    relaxedNote(dkRelaxed&&dkResult.tickets.length)+ticketResults(dkResult,state.skipped.DraftKings,{reference:true})):'';
  // Five entries: the best tickets with disjoint players, from -400 to +400 legs when possible.
  let plan=null;
  if(fanatics&&fanaticsResult.tickets.length){
    plan=jackpotEntryPlan(props,{logs,requiredBook:'Fanatics',legRange:jackpotLegRange});
    if(!plan.tickets.length)plan=jackpotEntryPlan(props,{logs,requiredBook:'Fanatics'});
  }
  return header+blockControls(legs,players)+box('Best estimated +2000 parlay',summary+main+explanation)+entryPlanBox(plan,S.jackpotRecord)+studsBox(candidates,rows,[...fanaticsResult.tickets,...(fanaticsResult.longshot?[fanaticsResult.longshot]:[]),...(plan?.tickets||[])],S.opportunity)+reference+
    jackpotRecordBox(S.jackpotRecord,{sport:'nba'});
}
