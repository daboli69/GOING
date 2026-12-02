import {current as S,box,btn,dateAdd,dateKey,dateLabel,dialog,esc,et,local,keep,pct,select,table,tools,toast} from './ui.mjs';
import {readMarkets,readMarketModels} from './market-watch.mjs';
import {readJson,readSnapshot} from './pro-refresh.mjs';
import {americanNumber} from './track-core.mjs';
import {signed} from './math.mjs';
import {christmasLadder} from './config.mjs';
import {ladderBoardProps,ladderLegBookAllowed,ladderNbaAlternateQuotes,ladderPriceAllowed,ladderPropQuoteRecent,ladderScoringMilestone} from './christmas-ladder-alts.mjs';
import {
  bandOf,defaultGoalCents,editLadderBalance,ladderEnd,ladderFightGrade,ladderGrade,ladderOptions,ladderPace,ladderSports,ladderStart,ladderStatus,
  ladderParlayGrade,lastLadderPick,lastLadderRestart,parseLadderAmount,restartLadder,saveLadderPick,startCents
} from './christmas-ladder-core.mjs';

const storage='christmas-ladder-2026';
const targetStorage=storage+'-target';
const history=()=>local(storage,[]);
const targetKey=rows=>{
  const restart=lastLadderRestart(rows);
  return restart?targetStorage+':'+restart.at:targetStorage;
};
const target=(rows=history())=>{
  const fallback=lastLadderRestart(rows)?.goal??defaultGoalCents;
  const cents=local(targetKey(rows),fallback);
  return Number.isSafeInteger(cents)&&cents>0?cents:fallback;
};
const money=cents=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:cents%100===0?0:2}).format(cents/100);
const odds=price=>(price>0?'+':'')+price;
const bookLabel=book=>book==='Kalshi'?'Kalshi exchange':book;
const paceOdds=multiple=>multiple?odds(multiple>=2?Math.ceil((multiple-1)*100):-Math.floor(100/(multiple-1))):'—';
const legLabel=leg=>leg.name+' '+(leg.milestone!=null?leg.milestone+'+':(leg.side||'Over')+' '+leg.line)+' '+leg.market.toLowerCase();
const gameTime=iso=>et({iso})+' ET';
const results={won:'Won',lost:'Lost',push:'Push',void:'Void'};
const units=Object.entries(ladderSports);
const scoreEndpoint='https://site.web.api.espn.com/apis/site/v2/sports';
const save=rows=>{
  try{keep(storage,rows);return true;}
  catch{toast('This browser could not save the ladder.');return false;}
};

function editAmount(kind){
  const editingBalance=kind==='balance';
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
  const editingBalance=kind==='balance';
  const cents=parseLadderAmount(value,{allowZero:editingBalance});
  if(cents==null){toast('Enter a valid dollar amount with up to two decimal places.');return false;}
  if(editingBalance){
    const rows=history(),updated=editLadderBalance(rows,cents,now);
    if(!updated){toast('Settle or remove the pending pick before editing the balance.');return false;}
    return updated===rows||save(updated);
  }
  try{keep(targetKey(history()),cents);return true;}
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

export async function refreshLadderResult(now=Date.now(),read=readJson){
  const {pending}=ladderStatus(history());
  if(!pending||!Object.hasOwn(ladderSports,pending.sport)||Date.parse(pending.iso)>now)return;
  const path=ladderSports[pending.sport].path;
  const summary=id=>read(scoreEndpoint+'/'+path+'/summary?event='+encodeURIComponent(id));
  let grade;
  if(pending.sport==='ufc')grade={result:ladderFightGrade(pending,await readSnapshot('fights/board.json'))};
  else if(pending.sport==='nfl'&&pending.legs){
    const finished=await readSnapshot('tracker/christmas-ladder-nfl-results.json');
    grade=finished?.[pending.legs[0].trackerKey];
  }else if(pending.legs)grade=ladderParlayGrade(pending,await Promise.all(pending.legs.map(leg=>
    Date.parse(leg.iso)<=now?summary(leg.id):null)),now);
  else grade={result:ladderGrade(pending,await summary(pending.id))};
  if(!grade?.result)return;
  const rows=history(), last=rows.at(-1);
  if(!last||last.result||last.key!==pending.key||last.day!==pending.day||last.iso!==pending.iso)return;
  return save([...rows.slice(0,-1),{...last,...grade}]);
}

function historyPanel(rows,now){
  if(!rows.length)return '';
  const {pending}=ladderStatus(rows);
  return box('Rollover log',table(['Day','Pick','Odds','Staked','Result','Balance'],
    rows.map(r=>r.kind==='balance'||r.kind==='restart'?[esc(dateLabel(r.day,true)),
      r.kind==='restart'?'New run · '+money(r.goal)+' goal':'Balance adjustment','—','—','—',money(r.balance)]:
      [esc(dateLabel(r.day,true)),r.legs?r.legs.map(leg=>esc(legLabel(leg))).join('<br>'):
      esc(r.team)+' <span class="muted">ML</span>',esc(odds(r.price)),money(r.stake),
      results[r.result]||'Pending',r.result==='won'?money(r.payout):r.result==='lost'?money(0):r.result?money(r.stake):'—']),{wrap:'box'})+
    (pending&&Date.parse(pending.iso)>now?tools(btn('Remove saved pick','christmasRemove','')):'')+
    (pending?'<p class="subtle">The balance can be edited after this pick settles. Results are checked against ESPN finals.</p>':''),
  '', 'christmas-log');
}

function cards(options,state,tracker){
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
      <div class="christmas-option-numbers"><div><small>${o.estimatedPrice?'Conservative estimate':'Est. win chance'}</small><strong>${pct(o.probability,1)}</strong></div>
        <div><small>${o.estimatedPrice?'Est. combined odds':esc(bookLabel(o.book))}</small><strong>${esc(odds(o.price))}</strong></div>
        <div><small>${o.estimatedPrice?'Est. win returns':'Win returns'}</small><strong>${money(o.payout)}</strong></div></div>
      <p class="christmas-option-note tiny">${o.estimatedPrice?esc(o.book)+' legs · Confirm combined odds in your bet slip · ':
        o.legs?'':esc(note+sample)+' · '}${gameTime(o.checked)} snapshot</p>
      ${reasons.length?`<details data-christmas-matchup="${esc(o.key)}"><summary>Matchup evidence</summary>${reasons.map(leg=>
        `<p class="tiny"><strong>${esc(leg.name)}</strong> · ${esc(leg.reasons.join(' · '))}</p>`).join('')}</details>`:''}
      <div class="christmas-option-actions"><span class="${o.onPace?'good':'muted'}">${pace}</span>${state.canSave?btn('Save pick','christmasPick',o.key,'primary'):''}</div>
    </article>`;
  }).join('')}</div>`;
}

function todaySuggestions(options,state,tracker,sport,type){
  if(type)return options.length?cards(options.slice(0,10),state,tracker):'';
  const playerProps=options.filter(o=>o.legs?.length===1);
  const other=options.filter(o=>o.legs?.length!==1);
  const limit=playerProps.length&&other.length?5:10;
  const group=(title,items,empty='')=>'<div class="christmas-suggestions"><h3 class="section-label">'+title+'</h3>'+
    (items.length?cards(items.slice(0,limit),state,tracker):empty)+'</div>';
  const showPlayerProps=playerProps.length||state.canSave&&(!sport||sport==='nba'||sport==='nfl');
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
    '<p class="subtle">Pregame quotes reported by BALLDONTLIE. Ladder picks require a matching GOING suggestion and an eligible current price.</p>'+
    (rows.length?table(['Game','Player','Market','Line','Fanatics odds','Quote updated'],rows,{wrap:'box',sort:'christmas-fanatics-props'}):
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
    table(['Player','Market','Milestone','Source','Odds','Quote updated'],rows,{wrap:'box',sort:'christmas-nba-alts-'+i})+'</details>').join('');
  return box('NBA alternate player props',
    '<p class="subtle">Fanatics when available. DraftKings and Kalshi fill gaps at the same milestone. Kalshi prices are exchange quotes before fees.</p>'+
    (boards||'<p class="subtle">No current NBA alternate props at −400 or longer.</p>'));
}

function mainLineReference(source,day,now){
  if(source?.date!==day)return '';
  const rows=(source.referenceMain??[]).filter(l=>Date.parse(l.iso)>now&&ladderPropQuoteRecent(l.checked,now)&&
    ladderPriceAllowed(l.price)).sort((a,b)=>b.probability-a.probability).slice(0,10);
  if(!rows.length)return '';
  return box('GOING UP main-line suggestions',
    '<p class="subtle">DraftKings prices for reference. A standard NBA leg can be saved when Fanatics offers the same line and side.</p>'+
    table(['Player prop','DraftKings','GOING UP estimate','Tip'],rows.map(l=>
      [esc(legLabel(l)),esc(odds(l.price)),pct(l.probability,1),esc(gameTime(l.iso))]),{wrap:'box'}));
}

export function ladderPage(data,now=Date.now()){
  const day=dateKey(new Date(now)), rows=history(), {balance,pending}=ladderStatus(rows);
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
    <div class="christmas-intro"><p class="christmas-date">December 1–25, 2026 · Eastern time · Fanatics first for NBA</p><h1>Christmas Ladder</h1>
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
        btn('Refresh','christmasRefresh','')):''}</div>
    ${status?`<p class="christmas-status">${esc(status)}</p>`:''}
    ${staleNba?`<p class="subtle">NBA player prop quotes last checked at ${esc(gameTime(staleNba))}. Waiting for fresh prices.</p>`:''}
    ${todaySuggestions(options,state,data.tracker,sport,type)}
    ${showPropBoard?mainLineReference(data.alternates,day,now):''}
    ${showAlternates?alternatePropBoard(alternateProps,type==='alts'):''}
    ${showPropBoard?fanaticsPropBoard(props):''}
    ${active?`<details class="subtle christmas-method"><summary>How picks qualify</summary>
      <p>NBA moneylines and standard props use Fanatics. NBA alternate props can also use DraftKings or Kalshi. Other sports use available sportsbooks. Singles, parlay legs, and confirmed parlay odds must be −400 or longer.</p>
      <p>Props use GOING’s matchup and lineup checks. NFL props require posted inactives. Cards show whether a chance comes from validated tracker results or the original GOING estimate.</p>
    </details>`:''}
  </section>
  ${historyPanel(rows,now)}
  <p class="tiny christmas-foot">The rollover log stays in this browser. Each saved pick uses the full available balance. A loss leaves a $0 balance.</p>`;
}

export function ladderAction(act,key,data,now=Date.now(),confirmedOdds=null){
  if(act==='christmasAmount'){editAmount(key);return;}
  if(act==='christmasRestart'){showRestart(now);return;}
  if(act==='christmasRemove'){
    const rows=history(),last=rows.at(-1);
    if(!last||last.kind==='balance'||last.result||!(Date.parse(last.iso)>now))return;
    save(rows.slice(0,-1));
    return;
  }
  const rows=history(),{balance}=ladderStatus(rows),day=dateKey(new Date(now)),goal=target();
  const option=ladderOptions(data.inputs,day,balance,now,goal,data.alternates,data.fights).find(o=>o.key===key);
  if(option?.estimatedPrice&&confirmedOdds===null){
    const {multiple}=ladderPace(day,balance,goal);
    dialog('Confirm parlay odds',`<form data-christmas-parlay-form>
      <p class="subtle">${option.legs.map(leg=>esc(legLabel(leg))).join(' · ')}. Estimated combined odds ${odds(option.price)}.</p>
      <p class="subtle">Enter the combined price from ${esc(option.book)}. Today’s equal-payout reference is ${paceOdds(multiple)}.</p>
      <input name="key" type="hidden" value="${esc(key)}">
      <label class="field">Combined American odds <input name="price" placeholder="+125 or -350" required autofocus></label>
      <p><button class="pill primary" type="submit">Save parlay</button></p>
    </form>`);
    return;
  }
  const price=confirmedOdds===null?option?.price:americanNumber(confirmedOdds);
  if(confirmedOdds!==null&&(!/^[+-]?\d+$/.test(confirmedOdds.trim())||!Number.isSafeInteger(price))){
    toast('Enter valid combined American odds.');return false;
  }
  if(confirmedOdds!==null&&!ladderPriceAllowed(price)){
    toast('Combined odds must be '+christmasLadder.shortestPrice+' or better.');return false;
  }
  const updated=saveLadderPick(rows,option&&{...option,price,estimatedPrice:false,
    priceSource:confirmedOdds===null?'single-quote':'user-entered'},now,goal);
  if(updated)return save(updated);
  toast('This pick is no longer available. Check today’s updated options.');
  return false;
}
