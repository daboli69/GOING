import {current as S,action,box,btn,dateAdd,dateKey,dateLabel,dialog,esc,et,local,keep,pct,select,table,tools,toast} from './ui.mjs';
import {readMarkets,readMarketModels} from './market-watch.mjs';
import {readJson,readSnapshot} from './pro-refresh.mjs';
import {americanNumber} from './track-core.mjs';
import {signed} from './math.mjs';
import {christmasLadder,href} from './config.mjs';
import {ladderBoardProps,ladderLegBookAllowed,ladderNbaAlternateQuotes,ladderPriceAllowed,ladderPropQuoteRecent,ladderScoringMilestone} from './christmas-ladder-alts.mjs';
import {
  alternateDeadline,alternateLadderPace,alternateStart,bandOf,defaultGoalCents,editLadderBalance,ladderEnd,ladderEntryPriceAllowed,
  ladderFightGrade,ladderGrade,ladderOptions,ladderPace,ladderSports,ladderStart,ladderStatus,
  ladderNflGrade,ladderParlayGrade,ladderPickId,lastLadderPick,lastLadderRestart,parseLadderAmount,restartLadder,saveLadderPick,
  settleLadderPick,startCents,updateLadderPrice
} from './christmas-ladder-core.mjs';

const storage='christmas-ladder-2026';
const targetStorage=storage+'-target';
const modeStorage=storage+'-mode';
const ladderMode=()=>(S.f.christmasMode??local(modeStorage,'original'))==='alternate'?'alternate':'original';
const ledgerKey=mode=>mode==='alternate'?storage+'-alternate':storage;
const history=(mode=ladderMode())=>local(ledgerKey(mode),[]);
const targetKey=(rows,mode)=>{
  if(mode==='alternate')return ledgerKey(mode)+'-target';
  const restart=lastLadderRestart(rows);
  return restart?targetStorage+':'+restart.at:targetStorage;
};
const target=(rows=history(),mode=ladderMode())=>{
  const fallback=mode==='alternate'?defaultGoalCents:lastLadderRestart(rows)?.goal??defaultGoalCents;
  const cents=local(targetKey(rows,mode),fallback);
  return Number.isSafeInteger(cents)&&cents>0?cents:fallback;
};
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100===0?0:2}).format(cents/100);
const odds=price=>(price>0?'+':'')+price;
const bookLabel=book=>book==='Kalshi'?'Kalshi exchange':book;
const paceOdds=multiple=>multiple?odds(multiple>=2?Math.ceil((multiple-1)*100):-Math.floor(100/(multiple-1))):'—';
const legLabel=leg=>leg.name+' '+(/ TD$/.test(leg.market)?leg.market+' · '+(leg.side==='Under'?'No':'Yes'):
  (leg.milestone!=null?leg.milestone+'+':(leg.side||'Over')+' '+leg.line)+' '+leg.market.toLowerCase());
const pickLabel=pick=>pick.legs?.length?pick.legs.map(legLabel).join(' · '):pick.team+' ML';
const gameTime=iso=>et({iso})+' ET';
const results={won:'Won',lost:'Lost',push:'Push',void:'Void'};
const units=Object.entries(ladderSports);
const scoreEndpoint='https://site.web.api.espn.com/apis/site/v2/sports';
const save=(rows,mode=ladderMode())=>{
  try{keep(ledgerKey(mode),rows);return true;}
  catch{toast('This browser could not save the ladder.');return false;}
};

function editAmount(kind){
  const editingBalance=kind==='balance';
  if(editingBalance&&ladderMode()==='alternate')return;
  const {balance,pending}=ladderStatus(history());
  if(editingBalance&&pending){toast('Settle or remove the pending pick before editing the balance.');return;}
  dialog(editingBalance?'Rollover balance':'Christmas payout target',`<form data-christmas-amount-form="${kind}">
    <p class="subtle">${editingBalance?'Enter the amount available for your next pick. This adds an adjustment to your rollover log.':
      'Choose the total balance you want by Christmas.'}</p>
    <label class="field">${editingBalance?'Balance in dollars':'Target in dollars'}
      <input name="amount" type="number" inputmode="decimal" min="${editingBalance?'0':'0.01'}" step="0.01"
        value="${(editingBalance?balance:target())/100}" required autofocus></label>
    <p><button class="pill primary" type="submit">${editingBalance?'Update balance':'Update target'}</button></p>
  </form>`);
}

export function saveLadderAmount(kind,value,now=Date.now()){
  const mode=ladderMode();
  if(kind!=='target'&&(kind!=='balance'||mode==='alternate'))return false;
  const editingBalance=kind==='balance';
  const cents=parseLadderAmount(value,{allowZero:editingBalance});
  if(cents==null){toast('Enter a valid dollar amount with up to two decimal places.');return false;}
  if(editingBalance){
    const rows=history(),updated=editLadderBalance(rows,cents,now);
    if(!updated){toast('Settle or remove the pending pick before editing the balance.');return false;}
    return updated===rows||save(updated);
  }
  try{keep(targetKey(history(mode),mode),cents);return true;}
  catch{toast('This browser could not save the payout target.');return false;}
}

function showRestart(now){
  const rows=history(), {pending}=ladderStatus(rows), day=dateKey(new Date(now));
  if(day<ladderStart||day>ladderEnd){
    dialog('Restart Christmas Ladder','<p class="subtle">New runs are available December 1–25.</p>');
    return;
  }
  if(pending){
    dialog('Restart Christmas Ladder','<p class="subtle">Wait for your current pick to settle before starting a new run.'+
      (Date.parse(pending.iso)>now?' You can also remove the pick from the rollover log before it starts.':'')+'</p>');
    return;
  }
  dialog('Restart Christmas Ladder',`<form data-christmas-restart-form>
    <p class="subtle">Begin a new run with your own starting balance and Christmas goal. Your earlier picks stay in the rollover log.</p>
    <label class="field">Starting balance in dollars
      <input name="balance" type="number" inputmode="decimal" min="0.01" step="0.01" value="${startCents/100}" required autofocus></label>
    <label class="field">Christmas goal in dollars
      <input name="goal" type="number" inputmode="decimal" min="0.01" step="0.01" value="${target(rows)/100}" required></label>
    <p><button class="pill primary" type="submit">Start new run</button></p>
  </form>`);
}

export function saveLadderRestart(balance,goal,now=Date.now()){
  if(ladderMode()==='alternate')return false;
  const x=parseLadderAmount(balance), y=parseLadderAmount(goal);
  if(x==null||y==null||y<=x){toast('Enter a positive starting balance and a larger Christmas goal.');return false;}
  const rows=restartLadder(history(),x,y,now);
  if(!rows){toast('A new run requires a settled Ladder during the Christmas window.');return false;}
  return save(rows);
}

export async function loadLadder(prior={}){
  const day=dateKey(), previous=prior.nbaBoard?.day===day?prior.nbaBoard:null;
  const [entries,tracker,alternates,fights,fanatics,nba]=await Promise.all([
    Promise.all(units.filter(([,x])=>x.path).map(async ([sport,{tool}])=>{
      const saved=prior.inputs?.[sport];
      const [market,model]=await Promise.all([readMarkets(sport),tool?readMarketModels(sport):null]);
      const newer=market&&(!saved?.market||Date.parse(market.checked)>=Date.parse(saved.market.checked));
      return [sport,{market:newer?market:saved?.market,model:model??saved?.model}];
    })),
    readSnapshot('tracker/christmas-ladder.json'),
    readSnapshot('tracker/christmas-ladder-alternates.json'),
    readSnapshot('fights/board.json'),
    readSnapshot('market-watch/ladder-fanatics-nba.json'),
    day>=ladderStart&&day<=ladderEnd?Promise.all(['slate-nba','nba-dk-alternate-lines','nba-alternate-lines']
      .map(file=>readSnapshot('live/'+file+'-'+day+'.json'))):[]
  ]);
  const inputs=Object.fromEntries(entries);
  inputs.nba.fanatics=fanatics??prior.inputs?.nba?.fanatics;
  const [games,draftkings,kalshi]=nba;
  const nbaBoard={day,games:games??previous?.games??[],sources:[draftkings??previous?.sources[0],kalshi??previous?.sources[1]]};
  return {inputs,tracker:tracker??prior.tracker??{},alternates:alternates??prior.alternates,fights:fights??prior.fights,nbaBoard};
}

export async function refreshLadderResult(now=Date.now(),read=readJson,snapshot=readSnapshot,mode=ladderMode()){
  const {pending}=ladderStatus(history(mode),mode==='alternate');
  if(!pending||!Object.hasOwn(ladderSports,pending.sport)||Date.parse(pending.iso)>now)return;
  const path=ladderSports[pending.sport].path;
  const summary=id=>read(scoreEndpoint+'/'+path+'/summary?event='+encodeURIComponent(id));
  let grade;
  if(pending.sport==='ufc')grade={result:ladderFightGrade(pending,await snapshot('fights/board.json')),resultSource:'GOING FIGHTS final'};
  else if(pending.sport==='nfl'&&pending.legs){
    const leg=pending.legs[0];
    const finished=await snapshot('tracker/christmas-ladder-nfl-results.json');
    grade=finished?.[leg.trackerKey];
    if(!grade?.result&&leg.fixture?.espn)grade=ladderNflGrade(leg,await summary(leg.fixture.espn),now);
  }else if(pending.legs)grade=ladderParlayGrade(pending,await Promise.all(pending.legs.map(leg=>
    Date.parse(leg.iso)<=now?summary(leg.id):null)),now);
  else grade={result:ladderGrade(pending,await summary(pending.id)),resultSource:'ESPN final'};
  const updated=settleLadderPick(history(mode),ladderPickId(pending),grade,now);
  return !!updated&&save(updated,mode);
}

export async function refreshLadderResults(){
  const outcomes=await Promise.all(['original','alternate'].map(mode=>refreshLadderResult(Date.now(),readJson,readSnapshot,mode)));
  return outcomes.some(Boolean);
}

function modeSwitch(mode){
  return '<div class="christmas-mode" role="group" aria-label="Choose Ladder mode">'+
    [['original','Original Ladder'],['alternate','Alternate Ladder']].map(([key,label])=>
      `<button type="button" class="pill christmas-target-button" ${action('christmasMode',key)} aria-pressed="${mode===key}">${label}</button>`).join('')+'</div>';
}

function historyPanel(rows,now,alternate=false){
  if(!rows.length)return '';
  const {pending}=ladderStatus(rows,alternate), last=rows.at(-1);
  const actions=last.kind?'':tools((pending?btn('Edit saved odds','christmasPrice',ladderPickId(last),'outline'):'')+
    btn(pending?'Mark result':'Correct result','christmasResult',ladderPickId(last),'outline')+
    (pending&&Date.parse(pending.iso)>now?btn('Remove saved pick','christmasRemove',ladderPickId(last),'outline'):''));
  return box('Rollover log',table(['Day','Pick','Odds','Staked','Result','Balance'],
    rows.map(r=>r.kind==='balance'||r.kind==='restart'?[esc(dateLabel(r.day,true)),
      r.kind==='restart'?'New run · '+money(r.goal)+' goal':'Balance adjustment','—','—','—',money(r.balance)]:
      [esc(dateLabel(r.day,true)),r.legs?r.legs.map(leg=>esc(legLabel(leg))).join('<br>'):
      esc(r.team)+' <span class="muted">ML</span>',esc(odds(r.price))+(r.priceSource==='user-entered'?'<br><small>Entered odds</small>':''),
      money(r.stake),(results[r.result]||'Pending')+(r.resultSource?'<br><small>'+esc(r.resultSource)+'</small>':'')+
        (r.cashReturn!=null?'<br><small>Cash return '+money(r.cashReturn)+'</small>':''),
      r.result==='won'?money(r.payout):r.result==='lost'?money(0):r.result?money(r.stake):'—']),{wrap:'box'})+actions+
    (pending?'<p class="subtle">GOING checks the final result automatically. You can also mark the result here to update your balance.</p>':''),
  '', 'christmas-log');
}

function cards(options,state,tracker,alternate=false){
  return `<div class="christmas-options">${options.map(o=>{
    const tracked=o.modelChance>=.5?tracker?.[o.sport]?.[bandOf(o.modelChance)]:null;
    const note=o.modelChance==null?'GOING forecast unavailable':`GOING forecast ${pct(o.modelChance,1)}`;
    const sample=tracked?.n?` · Tracker ${tracked.won}/${tracked.n} wins for similar model favorites`:'';
    const details=o.legs?`<ul class="christmas-leg-list">${o.legs.map(leg=>`<li><strong>${esc(legLabel(leg))}</strong>
      <span>${esc(odds(leg.price))} · ${gameTime(leg.iso)} · ${pct(leg.probability)} estimate</span>
      ${leg.profile?.type&&leg.profile.type!=='—'?`<span>GOING UP Type ${esc(leg.profile.type)} · ${esc(leg.profile.position)}</span>`:''}
      ${leg.profile?.roleMinutes!=null?`<span>Recent role ${signed(leg.profile.roleMinutes)} minutes${leg.profile.roleAttempts!=null?
        ' · '+signed(leg.profile.roleAttempts)+' field-goal attempts':''}</span>`:''}
      <span>${leg.form.hits}/${leg.form.n} exact-line hits · ${leg.calibration?
        esc(leg.calibration.provider)+' tracker held out '+leg.calibration.testWins+'/'+leg.calibration.testN+' wins':
        (o.sport==='nfl'?'GOING LONG':'GOING UP')+' estimate · Ladder sample pending'}</span></li>`).join('')}</ul>`:
      `<p class="subtle">vs. ${esc(o.opponent)}</p>`;
    const reasons=o.legs?.filter(leg=>leg.reasons?.length)||[];
    const pace=o.onPace?'On pace':'Below equal-payout pace';
    return `<article class="christmas-option">
      <div class="christmas-option-title"><p class="tiny">${esc(ladderSports[o.sport].label)} · ${gameTime(o.iso)}</p>
        <h3>${esc(o.team)}${o.legs?'':' <span class="muted">ML</span>'}</h3>${details}</div>
      <div class="christmas-option-numbers"><div><small>${alternate?(o.marketBased?'Market estimate':'GOING context'):
        o.estimatedPrice?'Conservative estimate':'Est. win chance'}</small><strong>${pct(o.probability,1)}</strong></div>
        <div><small>${o.estimatedPrice?'Est. combined odds':esc(bookLabel(o.book))}</small><strong>${esc(odds(o.price))}</strong></div>
        <div><small>${o.estimatedPrice?'Est. win returns':'Win returns'}</small><strong>${money(o.payout)}</strong></div></div>
      <p class="christmas-option-note tiny">${o.estimatedPrice?esc(o.book)+' legs · Confirm combined odds in your bet slip · ':
        o.legs||alternate?'':esc(note+sample)+' · '}${gameTime(o.checked)} snapshot</p>
      ${reasons.length?`<details data-christmas-matchup="${esc(o.key)}"><summary>Matchup evidence</summary>${reasons.map(leg=>
        `<p class="tiny"><strong>${esc(leg.name)}</strong> · ${esc(leg.reasons.join(' · '))}</p>`).join('')}</details>`:''}
      <div class="christmas-option-actions"><span class="${o.onPace?'good':'muted'}">${pace}</span>${state.canSave?btn(alternate?'Use single':'Save pick','christmasPick',o.key,'primary'):''}</div>
    </article>`;
  }).join('')}</div>`;
}

function todaySuggestions(options,state,tracker,sport,type,hasPool){
  if(type)return options.length?cards(options.slice(0,10),state,tracker):'';
  const playerProps=options.filter(o=>o.legs?.length===1);
  const other=options.filter(o=>o.legs?.length!==1);
  const limit=playerProps.length&&other.length?5:10;
  const group=(title,items,empty='')=>'<div class="christmas-suggestions"><h3 class="section-label">'+title+'</h3>'+
    (items.length?cards(items.slice(0,limit),state,tracker):empty)+'</div>';
  const showPlayerProps=playerProps.length||state.canSave&&!hasPool&&(!sport||sport==='nba'||sport==='nfl');
  const main=playerProps.filter(o=>!o.legs[0].alternate), builders=playerProps.filter(o=>o.legs[0].builder);
  const propGroups=main.length&&builders.length?
    group('Player prop suggestions',main)+group('Builder leg suggestions',builders):
    group('Player prop suggestions',playerProps,'<p class="subtle">No eligible player prop suggestions for the upcoming games.</p>');
  return (showPlayerProps?propGroups:'')+
    (other.length?group(other.some(o=>o.estimatedPrice)?'Game lines and parlays':'Game lines',other):'');
}

function fanaticsPropBoard(props){
  const marketLabel=label=>label.replace(/_(1q|first3min)$/,' ($1)').replace('1q','first quarter')
    .replace('first3min','first 3 minutes').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
  const rows=props.map(q=>[esc(q.a+' @ '+q.h),esc(q.player),esc(marketLabel(q.market)),
    q.market==='double_double'||q.market==='triple_double'?'—':esc(q.line+(q.kind==='milestone'?'+':'')),
    esc(Object.entries(q.prices).map(([side,price])=>side+' '+odds(price)).join(' · ')),
    esc(gameTime(q.checked))]);
  return box('Fanatics NBA player props',
    '<p class="subtle">Pregame quotes from GOING’s odds provider. Ladder picks require a matching GOING suggestion and an eligible current price.</p>'+
    (rows.length?'<details><summary>Every price ('+rows.length.toLocaleString('en-US')+')</summary>'+table(['Game','Player','Market','Line','Fanatics odds','Quote updated'],rows,{wrap:'box',sort:'christmas-fanatics-props',limit:50})+'</details>':
      '<p class="subtle">No current Fanatics NBA player props at −400 or longer.</p>'));
}

function alternatePropBoard(props,onlyAlternates){
  const games=new Map(), times=new Map();
  for(const q of props){
    const label=q.a+' @ '+q.h;
    if(!games.has(label))games.set(label,[]);
    if(!times.has(q.capturedAt))times.set(q.capturedAt,gameTime(q.capturedAt));
    games.get(label).push([esc(q.player),esc(q.market),esc(q.milestone+'+'),
      esc(q.provider==='Kalshi'?'Kalshi exchange':q.provider),esc(odds(q.over)),esc(times.get(q.capturedAt))]);
  }
  const boards=[...games].map(([game,rows],i)=>
    '<details '+(onlyAlternates&&i===0?'open':'')+'><summary>'+esc(game)+' · '+rows.length+' quotes</summary>'+
    table(['Player','Market','Milestone','Source','Odds','Quote updated'],rows,{wrap:'box',sort:'christmas-nba-alts-'+i,limit:50})+'</details>').join('');
  return box('NBA alternate player props',
    '<p class="subtle">Fanatics when available. DraftKings and Kalshi fill gaps at the same milestone. Kalshi prices are exchange quotes before fees.</p>'+
    (boards||'<p class="subtle">No current NBA alternate props at −400 or longer.</p>'));
}

function suggestionPool(options,state,now,alternate=false){
  const query=(S.f.christmasSearch||'').trim().toLowerCase();
  const limit=S.f.christmasPoolLimit||24;
  const matches=options.filter(o=>!query||[legLabel(o.legs[0]),o.team,o.legs[0].team,o.book].join(' ').toLowerCase().includes(query));
  if(!alternate)matches.sort((a,b)=>b.probability-a.probability||a.iso.localeCompare(b.iso));
  const visible=matches.slice(0,limit);
  const list=visible.map(o=>{
    const leg=o.legs[0], kind=leg.builder?'Builder leg':leg.alternate?'Alternate':'Standard line';
    const quote=ladderPropQuoteRecent(leg.checked,now)?'Quoted '+gameTime(leg.checked):'Last quoted '+gameTime(leg.checked);
    return `<li class="christmas-pool-row"><div>
      <strong>${esc(legLabel(leg))}</strong>
      <small>${esc(ladderSports[o.sport].label+' · '+kind+' · '+gameTime(o.iso))}</small></div>
      <div><strong>${esc(odds(o.price))} <span class="muted">${esc(bookLabel(o.book))}</span></strong>
      <small>${esc(quote)} · ${pct(o.probability,1)} GOING estimate</small></div>
      ${state.canSave?btn('Use leg','christmasPick',o.key,'primary'):''}</li>`;
  }).join('');
  return '<div id="christmas-prop-pool">'+box('Full player prop pool',tools(`<input type="search" data-field="christmasSearch"
      aria-label="Search Ladder props" placeholder="Search player, market, or book" value="${esc(S.f.christmasSearch||'')}">
      <span class="subtle">${visible.length} of ${matches.length} legs</span>`)+
    '<p class="subtle">Browse the GOING UP and GOING LONG suggestion lists. Choose a leg and confirm the price you got.</p>'+
    (list?'<ul class="christmas-pool">'+list+'</ul>':'<p class="subtle">No upcoming player props match these filters.</p>')+
    (matches.length>limit?tools(btn('Show more legs','christmasMore','','outline')):''))+'</div>';
}

// After Christmas the page is a record: the final balance, the log and a way on to the year-round version.
// A pick still waiting on its result keeps the normal page, so it can be settled.
function closedPage(mode,now){
  const rows=history(mode), {balance}=ladderStatus(rows,mode==='alternate'), goal=target(rows,mode);
  const count=result=>rows.filter(r=>!r.kind&&r.result===result).length, won=count('won'), lost=count('lost');
  return `<section class="christmas-hero">
    <div class="christmas-intro">${modeSwitch(mode)}<p class="christmas-date">December ${mode==='alternate'?2:1} to 25, 2026</p>
      <h1>${mode==='alternate'?'Alternate Christmas Ladder':'Christmas Ladder'}</h1>
      <p class="lede">This ladder has finished. ${rows.length?'Your log is saved in this browser.':'No picks were saved in this browser.'}</p>
      <div class="christmas-edit-controls"><a class="pill primary" href="${href('ladders/')}">Start a GOING Ladder</a></div></div>
    ${rows.length?`<div class="christmas-board">
      <div><small>Final balance</small><strong>${money(balance)}</strong></div>
      <div><small>Goal</small><strong>${money(goal)}</strong></div>
      <div><small>Picks won and lost</small><strong>${won}–${lost}</strong></div>
      <progress max="100" value="${Math.min(100,balance/goal*100)}" aria-label="Progress toward ${esc(money(goal))}"></progress>
    </div>`:''}
  </section>
  ${historyPanel(rows,now,mode==='alternate')}`;
}

function alternatePage(data,now){
  const day=dateKey(new Date(now)), rows=history('alternate');
  const {balance,pending}=ladderStatus(rows,true);
  if(now>=alternateDeadline&&!pending)return closedPage('alternate',now);
  const last=lastLadderPick(rows);
  const goal=target(rows,'alternate'), complete=last?.day===day&&!pending;
  const {days,rungs,multiple}=alternateLadderPace(complete?dateAdd(day,1):day,balance,goal);
  const active=day>=alternateStart&&now<alternateDeadline&&balance>0&&balance<goal;
  const state={canSave:active&&!pending&&!complete};
  const sport=S.f.christmasSport||'', type=S.f.christmasType||'';
  const all=state.canSave?ladderOptions(data.inputs,day,balance,now,goal,data.alternates,data.fights,true):[];
  const options=all.filter(o=>(!sport||o.sport===sport)&&
    (!type||(type==='moneylines'?!o.legs:type==='props'?!!o.legs:!!o.legs?.[0]?.builder)));
  const props=options.filter(o=>o.legs?.length);
  const current=options.filter(o=>!o.referenceOnly);
  let status='';
  if(pending)status=now>=alternateDeadline?'Deadline passed. The saved pick can still be settled in the log.':'Pick saved. Your next rung opens after settlement and on a new day.';
  else if(balance>=goal)status=!last?'Your starting balance already meets this target.':
    Date.parse(last.settledAt)<alternateDeadline?'Target reached by Christmas.':'Target balance recorded after the deadline.';
  else if(balance===0)status='This $20 run ended with a loss.';
  else if(now>=alternateDeadline)status='The Christmas deadline has passed.';
  else if(day<alternateStart)status='The Alternate Ladder opens December 2.';
  else if(complete)status='Today’s rung is settled. The next one opens tomorrow.';
  else if(!current.length)status=props.length?'Only earlier prop quotes are available. Enter a current price or skip today.':
    'No current singles match these filters. You can skip today.';
  else if(days===1&&!current.some(o=>o.payout>=goal))status='None of the current prices reaches the target in one win.';
  return `<section class="christmas-hero">
    <div class="christmas-intro">${modeSwitch('alternate')}
      <p class="christmas-date">December 2–25, 2026 · Eastern time</p><h1>Alternate Christmas Ladder</h1>
      <p class="lede">One $20 run toward ${money(goal)}. Singles only, with the option to skip any day.</p>
      <div class="christmas-edit-controls">${btn('Edit payout target','christmasAmount','target','christmas-target-button')}</div>
      <p class="christmas-restart-note">A loss ends this run. No deposits or restarts. Cash must settle by the end of December 25 Eastern time.</p>
    </div>
    <div class="christmas-board">
      <div><small>Rollover balance</small><strong>${money(balance)}</strong></div>
      <div><small>Planned wins left</small><strong>${rungs||'—'}</strong></div>
      <div><small>Reference odds</small><strong>${esc(paceOdds(multiple))}</strong></div>
      <progress max="100" value="${Math.min(100,balance/goal*100)}" aria-label="Progress toward ${esc(money(goal))}"></progress>
      <p class="tiny">${days} day${days===1?'':'s'} in the plan. The reference adjusts to your target, balance, and days left.</p>
    </div>
  </section>
  <section class="christmas-slate">
    <div class="christmas-slate-head"><h2>${state.canSave?'Today’s singles':'Ladder status'}</h2>
      ${active||pending?tools((state.canSave?select('Sport','christmasSport',[['','All sports'],...units.map(([key,v])=>[key,v.label])])+
        select('Bet type','christmasType',[['','All singles'],['moneylines','Moneylines'],['props','Player props'],['alts','Builder legs']])+
        (props.length?btn('Browse prop singles','christmasPool','','outline'):''):'')+btn('Refresh','christmasRefresh','')):''}</div>
    ${status?`<p class="christmas-status" role="status">${esc(status)}</p>`:''}
    ${current.length?cards(current.slice(0,6),state,data.tracker,true):''}
    ${props.length?suggestionPool(props,state,now,true):''}
    <details class="subtle christmas-method"><summary>How the alternate plan works</summary>
      <p>The plan starts near even money and adjusts to the settled balance and days remaining. Ranking uses paired market prices where available, plus a modeled margin and a larger penalty for long odds. GOING prop estimates are shown for context.</p>
      <p>For the $20 to $10,000 example, nine near-even wins had a modeled chance of about 0.126%, or 1 in 793. Actual chances depend on your goal and available quotes. Enter confirmed cash odds, or the total cash returned on a win if using an eligible boost.</p>
    </details>
  </section>
  ${historyPanel(rows,now,true)}
  <p class="tiny christmas-foot">The two Ladder logs are saved separately in this browser. The Alternate Ladder uses the full settled balance for each saved single.</p>`;
}

export function ladderPage(data,now=Date.now()){
  if(ladderMode()==='alternate')return alternatePage(data,now);
  const day=dateKey(new Date(now)), rows=history(), {balance,pending}=ladderStatus(rows);
  if(day>ladderEnd&&!pending)return closedPage('original',now);
  const lastPick=lastLadderPick(rows), goal=target(rows), todayComplete=lastPick?.day===day&&!pending;
  const lostRun=day>=ladderStart&&day<=ladderEnd&&balance===0&&!pending&&lastPick?.result==='lost';
  const {days,multiple}=ladderPace(todayComplete?dateAdd(day,1):day,balance,goal);
  const active=day>=ladderStart&&day<=ladderEnd&&balance>0&&balance<goal;
  const state={canSave:active&&!pending&&!todayComplete};
  const sport=S.f.christmasSport||'', type=S.f.christmasType||'';
  const all=active&&!todayComplete?ladderOptions(data.inputs,day,balance,now,goal,data.alternates,data.fights):[];
  const options=all.filter(o=>(!sport||o.sport===sport)&&
    (!type||(type==='props'?o.legs?.length===1:type==='alts'?o.legs?.length===1&&o.legs[0].builder:
      (o.estimatedPrice?'parlay':'single')===type)));
  const pool=options.filter(o=>o.confirmPrice);
  const featured=options.filter(o=>!o.confirmPrice);
  const showPool=active&&!todayComplete&&(!sport||sport==='nba'||sport==='nfl')&&
    (!type||['props','alts','single'].includes(type))&&Array.isArray(data.alternates?.pool);
  const showPropBoard=active&&(!sport||sport==='nba')&&(!type||type==='props');
  const showAlternates=showPropBoard||active&&(!sport||sport==='nba')&&type==='alts';
  const fanatics=data.inputs.nba?.fanatics;
  const props=showPropBoard?ladderBoardProps(fanatics,day,now).filter(q=>!ladderScoringMilestone(q)):[];
  const alternateProps=showAlternates&&data.nbaBoard?.day===day?
    ladderNbaAlternateQuotes(fanatics,data.nbaBoard.games,data.nbaBoard.sources,day,now):[];
  const pace=paceOdds(multiple);
  const progress=Math.min(100,balance/goal*100);
  const upcomingNba=state.canSave&&(!sport||sport==='nba')&&data.alternates?.date===day?
    (data.alternates.legs||[]).filter(leg=>leg.sport==='nba'&&ladderLegBookAllowed('nba',leg)&&
      Date.parse(leg.iso)>now&&dateKey(new Date(leg.iso))===day&&Date.parse(leg.checked)<=now):[];
  const staleNba=upcomingNba.length&&!upcomingNba.some(leg=>ladderPropQuoteRecent(leg.checked,now))
    ?upcomingNba.reduce((latest,leg)=>Date.parse(leg.checked)>Date.parse(latest)?leg.checked:latest,upcomingNba[0].checked):null;
  let status='';
  if(pending)status='Pick saved. The rollover balance is pending.';
  else if(balance>=goal)status='Target reached.';
  else if(lostRun)status='This run ended with a loss. Use Restart Ladder to set your new balance and goal.';
  else if(balance===0)status='The rollover balance is $0. Edit it to record funds for a future pick.';
  else if(day>ladderEnd)status='The Christmas window has closed.';
  else if(day<ladderStart)status='The ladder opens December 1.';
  else if(!state.canSave)status='Today’s rung is complete. The next one opens tomorrow.';
  else if(!options.length)status=(type==='props'||type==='alts')&&(props.length||alternateProps.length)?'No NBA player prop has qualified as a Ladder pick yet.':
    sport||type?'No current Ladder picks match these filters.':'No eligible Ladder picks right now.';
  else if(!options[0].onPace)status=day===ladderEnd?'No available option reaches the target in one win.':
    'Today’s options are below the equal-payout pace.';
  return `<section class="christmas-hero">
    <div class="christmas-intro">${modeSwitch('original')}<p class="christmas-date">December 1–25, 2026 · Eastern time</p><h1>Christmas Ladder</h1>
      <p class="lede">Roll your balance toward ${money(goal)}. One single or parlay per day.</p>
      <div class="christmas-edit-controls">${btn('Restart Ladder','christmasRestart','','christmas-restart-button')}
        ${lostRun?'':btn('Edit rollover balance','christmasAmount','balance','christmas-target-button')+
        btn('Edit payout target','christmasAmount','target','christmas-target-button')}</div>
      ${pending?'<p class="christmas-restart-note">Restart is available once your current pick settles.</p>':''}</div>
    <div class="christmas-board">
      <div><small>Rollover balance</small><strong>${money(balance)}</strong></div>
      <div><small>Days left</small><strong>${days}</strong></div>
      <div><small>${todayComplete?'Next pace reference':'Equal-payout pace'}</small><strong>${esc(pace)}</strong></div>
      <progress max="100" value="${progress}" aria-label="Progress toward ${esc(money(goal))}"></progress>
      <p class="tiny">Equal payouts give a reference. Actual odds can vary each day.</p>
    </div>
  </section>
  <section class="christmas-slate">
    <div class="christmas-slate-head"><h2>${active?'Today’s options':'Ladder status'}</h2>
      ${active||pending?tools((active?select('Sport','christmasSport',[['','All sports'],...units.map(([key,v])=>[key,v.label])])+
        select('Bet type','christmasType',[['','All types'],['single','Singles'],['props','Player props'],['alts','Builder legs'],['parlay','NBA parlays']]):'')+
        (showPool?btn('Browse full prop pool','christmasPool','','outline'):'')+btn('Refresh','christmasRefresh','')):''}</div>
    ${status?`<p class="christmas-status">${esc(status)}</p>`:''}
    ${staleNba?`<p class="subtle">NBA player prop quotes last checked at ${esc(gameTime(staleNba))}. Waiting for fresh prices.</p>`:''}
    ${todaySuggestions(featured,state,data.tracker,sport,type,pool.length>0)}
    ${showPool?suggestionPool(pool,state,now):''}
    ${showAlternates?alternatePropBoard(alternateProps,type==='alts'):''}
    ${showPropBoard?fanaticsPropBoard(props):''}
    ${active?`<details class="subtle christmas-method"><summary>How picks qualify</summary>
      <p>The full pool includes standard and builder legs from GOING UP and GOING LONG. Each row shows the quote source and time. The price you confirm must be −400 or longer and controls your rollover.</p>
      <p>Featured picks use additional Ladder filters. The full pool uses the original GOING estimates and filters.</p>
    </details>`:''}
  </section>
  ${historyPanel(rows,now)}
  <p class="tiny christmas-foot">The rollover log stays in this browser. Each saved pick uses the full available balance. A loss leaves a $0 balance.</p>`;
}

function confirmedLadderPrice(value,alternate){
  const price=/^[+-]?\d+$/.test(String(value).trim())?americanNumber(value):null;
  if(!ladderEntryPriceAllowed(price,alternate)){
    toast(alternate?'Enter valid American odds.':'Enter American odds of '+christmasLadder.shortestPrice+' or longer.');
    return null;
  }
  return price;
}

function priceDialog(pick,mode,alternate=false,now=Date.now()){
  const editing=mode==='saved', parlay=pick.legs?.length>1;
  const title=editing?'Edit saved odds':parlay?'Confirm parlay odds':'Confirm pick odds';
  const key=editing?ladderPickId(pick):pick.key;
  const earlier=alternate&&!editing&&pick.legs?.length&&!ladderPropQuoteRecent(pick.checked,now);
  const prefill=!earlier&&!pick.estimatedPrice&&ladderEntryPriceAllowed(pick.price,alternate)?odds(pick.price):'';
  dialog(title,`<form data-christmas-price-form="${mode}">
    <p><strong>${esc(pickLabel(pick))}</strong></p>
    <p class="subtle">${esc((editing?'Saved odds':pick.estimatedPrice?'Combined estimate':bookLabel(pick.book)+' reference')+' '+odds(pick.price))}.
      ${earlier?'This quote is from earlier today. ':''}Enter the price you got${alternate?'':' at −400 or longer'}. This sets the payout used for your rollover.</p>
    <input name="key" type="hidden" value="${esc(key)}">
    <label class="field">American odds
      <input name="price" value="${esc(prefill)}" placeholder="+125 or -350" required autofocus></label>
    ${alternate?`<label class="field">Total cash return if won (optional)
      <input name="cashReturn" type="number" inputmode="decimal" min="0.01" step="0.01" value="${pick.cashReturn==null?'':pick.cashReturn/100}">
      </label><p class="tiny">Use the exact cash return, including stake, if the bet slip shows a capped boost or adjusted payout.</p>`:''}
    <p><button class="pill primary" type="submit">${editing?'Update odds':'Save pick'}</button></p>
  </form>`);
}

export function saveLadderResult(key,result,now=Date.now()){
  const updated=settleLadderPick(history(),key,{result},now,true);
  if(updated)return save(updated);
  toast('Only the latest saved pick can be marked or corrected.');
  return false;
}

export function saveLadderOdds(key,value,cash=''){
  const alternate=ladderMode()==='alternate';
  const price=confirmedLadderPrice(value,alternate);
  if(price==null)return false;
  const cashReturn=alternate&&cash!==''?parseLadderAmount(cash):null;
  if(alternate&&cash!==''&&cashReturn==null){toast('Enter a valid total cash return.');return false;}
  const updated=updateLadderPrice(history(),key,price,alternate,cashReturn);
  if(updated)return save(updated);
  toast('The saved odds can be edited while the pick is pending.');
  return false;
}

export function ladderAction(act,key,data,now=Date.now(),confirmedOdds=null,cash=''){
  const alternate=ladderMode()==='alternate';
  if(act==='christmasMode'){
    if(!['original','alternate'].includes(key))return;
    Object.assign(S.f,{christmasMode:key,christmasType:'',christmasSearch:'',christmasPoolLimit:24,christmasSelection:null});
    try{keep(modeStorage,key);}catch{/* The current page still retains the choice. */}
    return;
  }
  if(act==='christmasAmount'){if(key==='target'||key==='balance'&&!alternate)editAmount(key);return;}
  if(act==='christmasRestart'){if(!alternate)showRestart(now);return;}
  if(act==='christmasMore'){S.f.christmasPoolLimit=(S.f.christmasPoolLimit||24)+24;return;}
  if(act==='christmasPrice'||act==='christmasResult'){
    const last=history().at(-1);
    if(!last||last.kind||ladderPickId(last)!==key)return;
    if(act==='christmasPrice'&&!last.result){priceDialog(last,'saved',alternate);return;}
    if(act==='christmasResult')dialog(last.result?'Correct Ladder result':'Mark Ladder result',
      `<form data-christmas-result-form>
        <p><strong>${esc(pickLabel(last))}</strong></p>
        <p class="subtle">Use the result from your bet slip. This result updates the rollover balance.</p>
        <input name="key" type="hidden" value="${esc(key)}">
        <label class="field">Result <select name="result" required>
          <option value="">Choose result</option>${Object.entries(results).map(([value,label])=>
            `<option value="${value}" ${last.result===value?'selected':''}>${label}</option>`).join('')}
        </select></label>
        <p><button class="pill primary" type="submit">Save result</button></p>
      </form>`);
    return;
  }
  if(act==='christmasRemove'){
    const rows=history(),last=rows.at(-1);
    if(!last||last.kind||ladderPickId(last)!==key||last.result||!(Date.parse(last.iso)>now))return;
    save(rows.slice(0,-1));
    return;
  }
  if(act!=='christmasPick')return false;
  const rows=history(),{balance}=ladderStatus(rows,alternate),day=dateKey(new Date(now)),goal=target(rows);
  const selection=S.f.christmasSelection;
  const option=confirmedOdds!==null&&selection?.key===key?selection:
    ladderOptions(data.inputs,day,balance,now,goal,data.alternates,data.fights,alternate).find(o=>o.key===key);
  if(option&&(alternate||option.legs?.length)&&confirmedOdds===null){
    S.f.christmasSelection=option;
    priceDialog(option,'new',alternate,now);
    return;
  }
  const price=confirmedOdds===null?option?.price:confirmedLadderPrice(confirmedOdds,alternate);
  if(confirmedOdds!==null&&price==null)return false;
  const cashReturn=alternate&&cash!==''?parseLadderAmount(cash):null;
  if(alternate&&cash!==''&&!(cashReturn>balance)){toast('Total cash return must be greater than the stake.');return false;}
  const updated=saveLadderPick(rows,option&&{...option,price,quotedPrice:option.price,estimatedPrice:false,
    ...(alternate?{cashReturn}:{}),priceSource:confirmedOdds===null?'single-quote':'user-entered'},now,goal,alternate);
  if(updated&&save(updated)){delete S.f.christmasSelection;return true;}
  if(updated)return false;
  toast('This pick is no longer available. Check today’s updated options.');
  return false;
}
