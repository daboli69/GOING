import {bet,priceNow,pricesFor,ticket as slipTicket} from './bet-slip.mjs';
import {per100} from './plain-chance.mjs';
import {current as S,copyTicket,box,btn,cell,dateLabel,dialog,empty,esc,grid,keep,local,person,select,slate,table,team,toast,tools} from './ui.mjs';
import {american,pct,round,signed} from './math.mjs';
import {impliedChance} from './nfl-td.mjs';
import {nflTeams} from './config.mjs';
import {compareJackpotTickets,jackpotCandidates,jackpotExposure,jackpotExposureDefault,jackpotSetChance,pickJackpotSet,jackpotSlates,jackpotKey,jackpotLegKey,jackpotLegs,jackpotPrice,jackpotReplacements,
  jackpotTicketKey,makeJackpotTicket,nextJackpotDay,tdChance,tdDefenseMetrics,tdDefenseProfile} from './nfl-td-jackpot.mjs';
import {restWarning} from './season.mjs';
import {jackpotRecordBox} from './jackpot-record-view.mjs';
import {tdFirstRound,tdForwardStart} from './jackpot-forward.mjs';
import {fitTdCoScoring} from './nfl-td-jackpot-estimates.mjs';

// Where the estimates stand: the first forward test failed, the model was corrected, and the second test is under way.
export function jackpotFailures(r){
  const f=r?.nfl?.forward;if(!f||f.start<tdForwardStart)return '';
  const bad=[['TD chances',f.legs],['players scoring together',f.sameGame]].filter(([,x])=>x?.status==='Fail').map(([n])=>n), a=tdFirstRound;
  if(bad.length)return `<p class="callout"><strong>These estimates are failing their second test: ${esc(bad.join(' and '))}.</strong> Treat the chances as rough guides. The numbers are in Track Record below.</p>`;
  if(f.legs?.status==='Pass'&&f.sameGame?.status==='Pass')return '';
  return `<p class="callout"><strong>Refit December 23. The new version has not proved itself yet.</strong> The first test failed: players scored ${pct(a.actual,1)} of the time against ${pct(a.stated,1)} stated. TD chances now use Kalshi’s price as it is, which fixes part of that. The rest looks like two high-scoring weeks. The new test counts games from December 24 (${f.legs?.games||0} of 40 so far).</p>`;
}
const odds=value=>value>0?'+'+value:String(value);
const slip=row=>({sport:'nfl',at:'Fanatics',player:row.p.name,market:'Anytime TD',day:row.game?.date,game:row.game?row.game.a+'@'+row.game.h:null});
const priceText=quote=>quote?odds(Number(quote.over)):'—';
let profileMemo;
function defense(){
  if(profileMemo?.data!==S.data||profileMemo.week!==S.week||profileMemo.year!==S.year){
    profileMemo={data:S.data,week:S.week,year:S.year,value:tdDefenseProfile(S.data.schedule||[],S.data.events,S.data.players,S.year,S.week)};
  }
  return profileMemo.value;
}
function reasons(row,profile){
  const rush=row.counts.in5>=2||row.rushShare>=row.recShare;
  const pass=row.role!=='QB'&&(row.counts.ez>=2||row.recShare>=row.rushShare);
  const usage=[];
  if(rush&&row.counts.in5)usage.push(row.counts.in5+' carries from the 5 or closer');
  if(pass&&row.counts.ez)usage.push(row.counts.ez+' end-zone targets');
  if(!usage.length&&row.counts.t10)usage.push(row.counts.t10+' targets from the 10 or closer');
  const relevant=[...(rush?['goalLine','rush']:[]),...(pass?[row.role,'redZonePass','pass']:[])];
  const defense=profile.teams.get(row.opp);
  const spots=relevant.filter(key=>defense?.metrics[key]?.rank!=null&&defense.metrics[key].adjusted>profile.league[key])
    .sort((a,b)=>defense.metrics[a].rank-defense.metrics[b].rank);
  const key=spots[0];
  const matchup=key?row.opp+' allows '+round(defense.metrics[key].rate,2)+' '+tdDefenseMetrics[key].toLowerCase()+'/game, No. '+defense.metrics[key].rank+' of '+profile.ranked+' most allowed':
    defense?.games>=3?'No above-average TD allowance for the player’s primary scoring routes':'Limited defensive sample';
  const context=[row.goalLine?'Goal-line lead':null,row.rzShare!=null?pct(row.rzShare)+' red-zone share':null,
    row.snaps!=null?pct(row.snaps)+' recent offensive snaps':null,
    row.scoring?.fromLines?round(row.scoring.implied,1)+' implied team points':null,
    row.scoring?.badWeather?'Wind or rain shifts the TD Board toward rushing':null];
  const recent=row.recentTD?.games?row.recentTD.hits+'/'+row.recentTD.games+' recent tracked games with a TD':null;
  const missing=row.availability?.missing?.map(x=>x.name)||[];
  if(missing.length)context.push('Teammates out with shared usage: '+missing.join(', '));
  const defenseOut=row.availability?.defenseOut||[];
  if(defenseOut.length)context.push(row.opp+' out: '+defenseOut.map(x=>x.name+' ('+x.pos+')').join(', '));
  if(row.status)context.push(row.status);
  else if(!row.availability?.hasReport)context.push('Team injury report unavailable');
  if(row.availability?.inactivesPosted)context.push('Game-day inactives checked');
  return [...usage,matchup,recent,row.td+' TDs in '+row.games+' tracked games',...context].filter(Boolean);
}

const limit=4, blockKey='td-jackpot-blocks';
const sourceNames={fanatics:'Fanatics price tickets',reference:'Kalshi reference tickets',thursday:'Top Thursday TD parlays'};
const slateDay=()=>Object.hasOwn(jackpotSlates,S.f.jackpotDay)?S.f.jackpotDay:(S.f.jackpotDay=nextJackpotDay(S.games||[],Date.now()));
const slateMinimum=()=>jackpotSlates[slateDay()].minimumOdds;
const emptyLog=[];
let scoringMemo;
const exposureCap=()=>{const n=Number(S.f.jackpotExposure);return n>=1&&n<=4?n:jackpotExposureDefault;};
function ticketOptions(source,rows){
  const minimumOdds=slateMinimum(),maxPerPlayer=exposureCap();
  if(source!=='thursday')return {minimumOdds,maxPerPlayer};
  const log=S.tdLog?.live??emptyLog, before=rows.map(r=>r.game.date).sort()[0]??'';
  if(scoringMemo?.log!==log||scoringMemo.before!==before)scoringMemo={log,before,fit:fitTdCoScoring(log,before,Date.now())};
  return {minimumOdds,maxPerPlayer,coScoring:scoringMemo.fit};
}
function ticketPool(rows,source,prefs){
  return source==='thursday'?jackpotLegs(rows,'reference',{...prefs,exactAsk:true}):jackpotLegs(rows,source,{...prefs,asFanatics:source==='reference'});
}
const timeLabel=value=>Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('en-US',{
  timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'
}).format(new Date(value)):null;

// Fanatics' prices now, by game and player. The saved ones can be 15 minutes old or more, so a ticket built on them could fall under the
// minimum, or hold a leg that is gone, by the time its button is tapped.
export const live={by:new Map(),at:null,tried:0,busy:false,failed:false};
const savedPrice=row=>row.fanatics?Number(row.fanatics.over):null;
const liveMs=5*60000, mostAsked=240, againMs=2*60000;
export function withLive(rows,now=Date.now()){
  return rows.map(row=>{
    const x=row.fanatics?.entered?null:live.by.get(jackpotKey(row));
    if(!x||now-x.at>liveMs||x.price===savedPrice(row))return row;
    return {...row,fanatics:x.price==null?null:{provider:'Fanatics',...row.fanatics,over:x.price}};
  });
}
export async function checkPrices(rows,{read=pricesFor,now=Date.now}={}){
  live.busy=true;live.tried=now();
  try{
    const got=await read(rows.map(slip));
    live.failed=!got.some(Boolean);
    // No answer about a game says nothing about its prices, so the saved one stays.
    rows.forEach((row,i)=>{if(got[i])live.by.set(jackpotKey(row),{price:jackpotPrice(got[i].f),at:now()});});
    if(!live.failed)live.at=now();
  }catch{live.failed=true;}
  finally{live.busy=false;}
}
let open=[];
const here=()=>S.route?.id==='nfl-td-jackpot'&&!document.hidden;
const redraw=()=>{if(here()&&!document.activeElement?.matches?.('#main input,#main select'))document.dispatchEvent(new Event('going:render'));};
function keepChecking(){
  if(!here()||live.busy||!open.length||Date.now()-live.tried<(live.failed?30000:againMs))return;
  checkPrices(open).then(redraw);
}
if(typeof document!=='undefined'&&typeof window!=='undefined'){
  setInterval(keepChecking,15000);document.addEventListener('visibilitychange',keepChecking);
  // The slip buttons ask on their own once a minute. A price they find changes the ticket too, so the two never disagree.
  document.addEventListener('going:prices',()=>{
    if(!here()||live.busy)return;
    let moved=false;
    for(const row of open){
      const x=priceNow(slip(row)), key=jackpotKey(row), have=live.by.get(key);
      if(!x?.now||have&&have.at>=x.at)continue;
      const price=jackpotPrice(x.now.f);
      moved||=price!==(have?have.price:savedPrice(row));
      live.by.set(key,{price,at:x.at});
    }
    if(moved)redraw();
  });
}

function inputs(data){
  const entered=slateDay()==='Sunday'?Object.fromEntries(Object.entries(S.f).filter(([key])=>key.startsWith('jackpotPrice:'))
    .map(([key,value])=>[key.slice(13),value])):{};
  const saved=jackpotCandidates(data.rows,[...(S.odds||[]),...(S.fanaticsTd||[])],entered,Date.now(),slateDay());
  // The saved list can be missing (the day's requests for it run out), so players with only a Kalshi price are asked for too.
  open=slateDay()==='Sunday'?saved.filter(row=>!row.fanatics?.entered&&(row.fanatics||row.reference)).map(row=>[tdChance(row).chance,row]).sort((a,b)=>b[0]-a[0]).slice(0,mostAsked).map(x=>x[1]):[];
  const rows=withLive(saved);
  const kept=S.f.jackpotBlocks??local(blockKey,[]);
  const blocks=new Map((Array.isArray(kept)?kept:[]).filter(x=>Array.isArray(x)&&typeof x[0]==='string'&&typeof x[1]==='string'));
  return {rows,blocks,prefs:{blocked:new Set(blocks.keys()),minimum:Number(S.f.jackpotMinChance)/100||0,questionable:S.f.jackpotQuestionable==='Yes'}};
}
function state(){
  // Changing the player cap starts a fresh set, since saved drafts were built under the old cap.
  const period=S.year+'-'+S.week+'|'+exposureCap();
  if(S.f.jackpotState?.period!==period)S.f.jackpotState={period,slates:{}};
  return S.f.jackpotState.slates[slateDay()]??={drafts:{},messages:{}};
}
const cardKey=ticket=>jackpotTicketKey(ticket.legs);
function remember(source,tickets){
  state().drafts[source]=tickets.map(ticket=>ticket.legs.map(jackpotLegKey));
}
function currentTickets(source,eligible,options){
  const {minimumOdds,coScoring}=options, saved=state();
  const byKey=new Map(eligible.map(leg=>[jackpotLegKey(leg),leg])), prior=saved.drafts[source]||[];
  const kept=prior.map(keys=>makeJackpotTicket(keys.map(key=>byKey.get(key)),minimumOdds,coScoring)).filter(Boolean);
  const skip=new Set(kept.map(cardKey));
  if(source==='thursday'){
    for(const key of saved.thursdaySkip||[])skip.add(key);
    const fresh=pickJackpotSet(eligible,{...options,limit:limit-kept.length,kept,skip});
    const tickets=[...kept,...fresh];
    const enough=tickets.length>=limit?[]:pickJackpotSet(eligible,
      {...options,limit:limit-tickets.length,kept:tickets});
    remember(source,kept);
    return [...tickets,...enough];
  }
  const tickets=[...kept,...pickJackpotSet(eligible,{...options,limit:limit-kept.length,kept,skip})];
  if(kept.length<prior.length)saved.messages[source]='Rechecked your drafts and removed unavailable legs and tickets below '+odds(minimumOdds)+'.';
  remember(source,tickets);
  return tickets;
}
const nextAction=(label,act,values,cls='outline')=>btn(label,act,JSON.stringify(values),cls);
function saveBlocks(blocks){
  const entries=[...blocks];
  S.f.jackpotBlocks=entries;
  try{keep(blockKey,entries);}catch{toast('Player blocks apply for this visit. Browser storage is unavailable.');}
}
function priceEdge(chance,price){
  return per100(chance-impliedChance(price))+' against what the price needs';
}
const basisText=basis=>basis==='market'?'from the Kalshi price':'from the TD model, cut for having no Kalshi price';
export function tdJackpotAction(act,value,data){
  if(!['tdJackpotBlock','tdJackpotUnblock','tdJackpotClear','tdJackpotRegenerate','tdJackpotSwap','tdJackpotChoose'].includes(act))return false;
  const {rows,blocks,prefs}=inputs(data);
  if(act==='tdJackpotBlock'){
    const row=rows.find(row=>String(row.id)===value);
    if(row){blocks.set(value,row.p.name);saveBlocks(blocks);}
    return true;
  }
  if(act==='tdJackpotUnblock'||act==='tdJackpotClear'){
    if(act==='tdJackpotClear')blocks.clear();else blocks.delete(value);
    saveBlocks(blocks);
    return true;
  }

  const [source,key,oldLeg,newLeg]=JSON.parse(value);
  const thursday=source==='thursday';
  if(!Object.hasOwn(sourceNames,source)||thursday!==(slateDay()==='Thursday'))return false;
  const options=ticketOptions(source,rows), minimumLabel=odds(options.minimumOdds);
  const eligible=ticketPool(rows,source,prefs), current=currentTickets(source,eligible,options);
  const saved=state(), messages=saved.messages;
  if(act==='tdJackpotRegenerate'){
    const alternatives=pickJackpotSet(eligible,{...options,limit,skip:new Set(current.map(cardKey))});
    if(alternatives.length){
      if(thursday){saved.thursdaySkip=current.map(cardKey);remember(source,[]);}
      else remember(source,[...alternatives,...current].slice(0,limit));
    }
    messages[source]=alternatives.length?alternatives.length+' different '+(alternatives.length===1?'ticket':'tickets')+' generated.':
      'No different tickets meet the current prices, player rules and '+minimumLabel+' minimum.';
    return true;
  }

  const ticket=current.find(t=>cardKey(t)===key);
  if(!ticket){
    dialog('Ticket updated',empty('This ticket changed or stopped qualifying. Open Swap on a current ticket.'));
    return true;
  }
  const profile=defense();
  const replacements=jackpotReplacements(ticket,oldLeg,eligible,options.minimumOdds,options.coScoring);
  const choice=replacements.find(x=>jackpotLegKey(x.leg)===newLeg);
  if(act==='tdJackpotChoose'&&choice){
    const swapped=cardKey(choice.ticket);
    const drafts=current.filter(t=>cardKey(t)!==swapped).map(t=>t===ticket?choice.ticket:t);
    if(thursday){
      const pinned=new Set((saved.drafts[source]||[]).map(keys=>keys.slice().sort().join('~')));
      pinned.add(swapped);
      saved.thursdaySkip=[...new Set([...(saved.thursdaySkip||[]),key])];
      remember(source,drafts.filter(t=>pinned.has(cardKey(t))));
    }else remember(source,drafts);
    messages[source]='Swapped in '+choice.leg.row.p.name+'. The other two legs stayed in place.';
    document.querySelector('#dialog')?.close();
    return true;
  }
  const previous=ticket.legs.find(l=>jackpotLegKey(l)===oldLeg);
  if(!previous)return false;
  const note=act==='tdJackpotChoose'?'<p role="status">That replacement is no longer available. The list has been updated.</p>':'';
  const swapNote='The other two legs stay in place. Replacements keep the estimated ticket at '+minimumLabel+' or higher.';
  dialog('Swap '+previous.row.p.name,note+'<p class="subtle">'+swapNote+'</p>'+
    table(['Player','Price','Ticket odds','TD chance','Matchup',''],replacements.map(({leg,ticket:next})=>{
      const row=leg.row;
      return [esc(row.p.name+' · '+row.team),bet({...slip(row),book:source==='fanatics'?'Fanatics':'Kalshi',price:leg.price}),american(1/next.decimal),pct(leg.chance,1),esc(reasons(row,profile).slice(0,4).join(' · ')),
        nextAction('Use '+esc(row.p.name),'tdJackpotChoose',[source,key,oldLeg,jackpotLegKey(leg)])];
    }),{wrap:'box',empty:'No new replacement meets the current prices, player rules and '+minimumLabel+' minimum.'}),true);
  return true;
}

function tickets(rows,source,profile,prefs){
  const eligible=ticketPool(rows,source,prefs), options=ticketOptions(source,rows);
  const picks=currentTickets(source,eligible,options);
  const fanatics=source==='fanatics', thursday=source==='thursday', label=sourceNames[source];
  const active=state().messages[source];
  const action=thursday?'Next tickets':fanatics?'Regenerate Fanatics tickets':'Regenerate Kalshi tickets';
  const count=eligible.length+' eligible priced players · '+new Set(eligible.map(leg=>leg.row.game.id)).size+' games';
  const controls=tools(nextAction(action,'tdJackpotRegenerate',[source])+'<span class="subtle">'+count+'</span>')+
    (active?'<p class="subtle" role="status">'+esc(active)+'</p>':'');
  const minimum=odds(options.minimumOdds);
  if(!picks.length){
    const message=thursday?'No Thursday ticket reaches '+minimum+' at the estimated odds with the current prices and filters.':
      fanatics?'No ticket qualifies at these prices and filters. Enter Fanatics Anytime TD prices across at least three Sunday games.':
        'No three-game ticket reaches '+minimum+' using current Kalshi reference prices and filters.';
    return box(label,controls+empty(message));
  }
  const fit=options.coScoring;
  const note=thursday?'The hit estimate multiplies the three TD chances, then adjusts for how often players in the same game score together in graded games: teammates less often, opponents more often. Combined odds use Kalshi leg prices, with a conservative same-game adjustment. '+
    (Object.keys(fit.factors).length?'Same-game history covers '+fit.games+' graded games. ':'Only cross-game tickets have enough data right now. ')+
    'Fanatics sets the actual betslip price.':
    (fanatics?(live.at&&!live.failed?'Prices checked at Fanatics at '+timeLabel(new Date(live.at).toISOString())+'.':'Fanatics’ live prices are not answering, so these are the last saved ones.')+' Confirm the combined odds in the Fanatics betslip.':
      'Fanatics prices are not available right now, so these tickets use Kalshi prices, with each leg counted at its expected Fanatics price (about 5% to 20% less, estimated from Fanatics’ NBA props against Kalshi) so the ticket still reaches +1000 at Fanatics. Enter Fanatics prices to use the real ones.')+
    ' The estimate multiplies the three TD chances. Each comes from the Kalshi price, which predicted graded TDs better than the TD model; players without a Kalshi price use the model.';
  const exposure=jackpotExposure(picks),setChance=jackpotSetChance(picks);
  const summary='<p class="jackpot-set"><strong>'+pct(setChance,1)+'</strong> estimated chance at least one of these '+picks.length+
    ' tickets hits · '+exposure.size+' different players · no player on more than '+options.maxPerPlayer+' '+(options.maxPerPlayer===1?'ticket':'tickets')+'</p>';
  return box(label,controls+summary+'<p class="subtle">'+esc(note)+'</p>'+grid(2,picks.map(ticket=>'<div class="card"><h3>'+
    american(1/ticket.decimal)+(thursday?' projected odds · '+esc(ticket.format):source==='reference'?' expected at Fanatics':' estimated combined odds')+'</h3>'+
    (source==='reference'&&!thursday?'<p class="subtle">'+esc('Kalshi prices combine to '+american(1/ticket.legs.reduce((v,l)=>v*(l.kalshiDecimal||l.decimal),1))+'; Fanatics usually pays less, so the ticket is built to reach +1000 at the expected Fanatics price.')+'</p>':'')+
    '<p class="subtle">'+pct(ticket.chance,1)+' estimated chance all three score'+
      (Number.isFinite(ticket.added)&&ticket.added<ticket.chance-1e-6?' ('+pct(ticket.added,1)+' not already covered by the tickets above)':'')+' · fair odds '+american(ticket.chance)+
      ' · pays '+(ticket.chance*ticket.decimal>=1?pct(ticket.chance*ticket.decimal-1,1)+' more':pct(1-ticket.chance*ticket.decimal,1)+' less')+' than fair</p>'+
    '<ul class="jackpot-legs">'+ticket.legs.map(({row,price,chance,basis})=>'<li><strong>'+esc(row.p.name)+'</strong> '+bet({...slip(row),book:source==='fanatics'?'Fanatics':'Kalshi',price})+' · '+esc(row.team+' vs '+row.opp)+
      '<br><small>'+esc([pct(chance,1)+' TD chance '+basisText(basis),'TD model '+pct(row.anytime,1),priceEdge(chance,price),...reasons(row,profile)].join(' · '))+'</small>'+
      tools(nextAction('Swap '+esc(row.p.name),'tdJackpotSwap',[source,cardKey(ticket),jackpotKey(row)])+
        btn('Block '+esc(row.p.name),'tdJackpotBlock',String(row.id),'outline'),'tight')+'</li>').join('')+'</ul>'+
    slipTicket(ticket.legs.map(({row})=>({...slip(row),label:row.p.name+' anytime TD'})),{books:['Fanatics'],name:'parlay',min:1000,note:'Before you place it, check that the Jackpot promo shows on the slip and that the odds still meet its minimum.'})+
    copyTicket('GOING TD Jackpot ticket',ticket.legs.map(({row,price})=>row.p.name+' anytime TD, '+row.team+' vs '+row.opp+', '+odds(price)))+'</div>')));
}

// research/td-jackpot-trends: 63 games, November 27 to December 26, 2026; Fanatics prices of +350 or shorter.
// [hours before kickoff, chance one of three players sits, chance a +1000 ticket hits]
export const betTimes=[[120,.25,.049],[72,.18,.057],[48,.15,.059],[24,.09,.064],[6,.09,.067],[1.5,.06,.066],[.5,.03,.069]];
const whenToBet=thursday=>box('When to Bet','<p><strong>'+(thursday?'Bet Thursday night, after the inactive lists come out 90 minutes before kickoff.':'Bet on Sunday, after the 1 PM games post their inactive lists around 11:30 AM ET.')+
  '</strong> Early prices were no better, and early tickets more often had a player who ended up sitting.</p>'+
  table(['Before Kickoff','One of Three Sits','+1000 Ticket Hits'],betTimes.map(([h,sits,hits])=>[h>=24?h/24+(h===24?' day':' days'):h===1.5?'90 minutes':h===.5?'30 minutes':h+' hours',pct(sits,0),pct(hits,1)]),{cls:'compact'})+
  '<p class="subtle">The one case for betting early: a backup running back when the starter might not play. When the starter did sit, prices from two days before paid far more than they should, but when he played they were poor bets. That comes from a few games, so it is an idea to watch, not a rule.</p>'+
  '<p class="subtle">Players on teams expected to score 24 or more, and running backs on big favorites, do score more often. The prices already include it, so tickets do not get extra credit for it.</p>'+
  '<p class="tiny">From 63 games, November 27 to December 26, 2026, at Fanatics prices of +350 or shorter. Matchup trends come from nine seasons. Check the contest’s rules for what happens when a player on your ticket sits.</p>');

// Tickets priced from Kalshi stand in only while Fanatics has too few prices for a ticket.
function sundayTickets(rows,profile,prefs){
  const priced=new Set(rows.filter(row=>row.fanatics).map(row=>row.game.id)).size>=3;
  if(open.length&&typeof document!=='undefined'){
    if(!live.tried)checkPrices(open).then(redraw);
    if(!live.at&&!live.failed)return box(sourceNames.fanatics,empty('Checking prices at Fanatics now.'));
    keepChecking();
  }
  return tickets(rows,'fanatics',profile,prefs)+(priced?'':tickets(rows,'reference',profile,prefs));
}
export function tdJackpotPage(data){
  const {rows,blocks,prefs}=inputs(data);
  const profile=defense();
  const opponents=Object.keys(nflTeams).sort();
  const keys=Object.keys(tdDefenseMetrics),metric=tdDefenseMetrics[S.f.jackpotDefense]?S.f.jackpotDefense:'rush';
  const day=slateDay(), thursday=day==='Thursday';
  const games=new Set(rows.map(({game})=>game.id));
  const header='<h1>Fanatics TD Jackpot</h1>'+slate({navOnly:true})+tools(
    select('Game day','jackpotDay',Object.keys(jackpotSlates))+btn('Check for updates','nflParlayCheck',''))+
    (thursday?'<p class="subtle">Three Thursday anytime TD scorers at +1000 or higher in projected odds. Includes SGP and SGPx automatically.</p>':
      '<p class="subtle">Three different anytime TD scorers from three Sunday games, with combined odds of +1000 or higher. Winning entries share the jackpot under the terms in your Fanatics app.</p>');
  const asOf=timeLabel(S.nflAvailability?.reportAt);
  const options=box('Ticket filters',tools(select('Minimum TD chance','jackpotMinChance',
    [['0','Any'],['15','15%'],['20','20%'],['25','25%'],['30','30%']])+select('Allow questionable players','jackpotQuestionable',['No','Yes'])+
    select('Tickets per player','jackpotExposure',[['1','1 (no repeats)'],['2','Up to 2'],['3','Up to 3'],['4','No limit']]))+
    '<p class="subtle">'+esc(asOf?'Injury report updated '+asOf+'.':'Injury report timestamp unavailable.')+
    ' Players listed out, inactive or doubtful are held out of tickets.</p>'+
    (blocks.size?'<h3>Blocked players</h3>'+tools([...blocks].map(([id,name])=>btn('Unblock '+esc(name),'tdJackpotUnblock',id,'outline')).join('')+
      btn('Clear blocks','tdJackpotClear','','outline')):'<p class="subtle">Block a player on a ticket or on the scorer board. Blocks are saved in this browser.</p>'));
  const dates=[...new Set(rows.map(row=>row.game.date))];
  const visible=rows.filter(row=>(!S.f.jackpotOpp||row.opp===S.f.jackpotOpp)&&(!S.f.search||row.p.name.toLowerCase().includes(S.f.search.toLowerCase())));
  const candidates=rows.length?box(day+' scorers · '+esc(dates.map(date=>dateLabel(date,true)).join(' / ')),
    tools(select('Opponent','jackpotOpp',[['','All defenses'],...opponents])+
      '<input type="search" data-field="search" aria-label="Find a scorer" placeholder="Find a scorer" value="'+esc(S.f.search||'')+'">')+
    table(['Player','Opponent','TD chance','TD model','Matchup and usage','Kalshi',...(thursday?[]:['Fanatics price']),'Ticket pool'],visible.map(row=>{
      const estimate=tdChance(row);
      const blocked=blocks.has(String(row.id)), cells=[person(row.p),team(row.opp),
        cell(pct(estimate.chance,1)+(estimate.basis==='market'?'':'<br><small class="muted">model</small>')),pct(row.anytime,1),
        esc(reasons(row,profile).join(' · ')),priceText(row.reference)];
      if(!thursday){
        const key=jackpotKey(row),raw=S.f['jackpotPrice:'+key]||'',invalid=raw&&jackpotPrice(raw)==null;
        const input='<input class="jackpot-price" type="text" inputmode="text" placeholder="'+esc(priceText(row.fanatics))+
          '" data-field="jackpotPrice:'+esc(key)+'" value="'+esc(raw)+'" aria-label="Fanatics price for '+esc(row.p.name)+'"'+(invalid?' aria-invalid="true"':'')+'>'+
          (invalid?'<small>Enter American odds, such as +180.</small>':'')+(row.status?'<small>'+esc(row.status)+'</small>':'');
        cells.push(cell(input,'jackpot-edit'));
      }
      return [...cells,btn((blocked?'Unblock ':'Block ')+esc(row.p.name),blocked?'tdJackpotUnblock':'tdJackpotBlock',String(row.id),'outline')];
    }),{wrap:'box',limit:25,sort:'td-jackpot-scorers',empty:'No scorers match this filter.'})+
    (thursday?'':'<p class="subtle">Enter Fanatics Anytime TD odds from your betslip. Prices stay on this page until you leave. Questionable and doubtful players remain visible for research.</p>')):
    box(day+' scorers',empty('No pregame '+day+' scorers are available for this week. Try another game day or week.'));
  const defenses=box('Defensive weaknesses',
    tools(select('Sort by','jackpotDefense',keys.map(key=>[key,tdDefenseMetrics[key]])))+
    table(['Defense','Games',...keys.map(key=>tdDefenseMetrics[key]+' / game')],opponents.sort((a,b)=>
      (profile.teams.get(a)?.metrics[metric].rank??Infinity)-(profile.teams.get(b)?.metrics[metric].rank??Infinity)||a.localeCompare(b))
      .map(code=>{
        const teamStats=profile.teams.get(code);
        return [team(code),teamStats?.games??'—',...keys.map(key=>{
          const m=teamStats?.metrics[key];
          return m?cell(round(m.rate,2),m.rank!=null&&m.rank<=8&&m.adjusted>profile.league[key]?'bad heat':''):'—';
        })];
      }),{wrap:'box'})+
    '<p class="subtle">Prior completed games with play-by-play this season. Ranks start after three games and pull small samples toward the league average. Red-zone receiving TDs use the snap location.</p>');
  const ticketPanels=thursday?tickets(rows,'thursday',profile,prefs):
    games.size>=3?sundayTickets(rows,profile,prefs):
      games.size?box('Ticket builder',empty('Building a ticket requires three pregame Sunday games. Browse the scorers below.')):'';
  const failed=restWarning(S.week)+(S.week>18?'<p class="callout"><strong>Playoffs:</strong> a Sunday ticket needs players from three Sunday games. Later rounds have only one or two, so tickets run out here until next season, and the test of these estimates picks up again then.</p>':'')+jackpotFailures(S.jackpotRecord);
  return header+failed+options+ticketPanels+whenToBet(thursday)+candidates+defenses+jackpotRecordBox(S.jackpotRecord,{sport:'nfl'});
}
