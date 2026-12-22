import {action,box,btn,current as S,dialog,esc,et,local,toast,store} from './ui.mjs';
import {href} from './config.mjs';
import {amendSettings,canPlace,confirmWagerPrice,easternInput,easternTime,fairCeiling,goalBalance,newLadder,outcomes,
  payout,pendingOf,stakeChoices,recordWager,resolveWager,settleWager,validateSettings,wagerDay,weekendPreset} from './going-ladders-core.mjs';
import {collectGoingOffers,gradeGoingWager,loadGoingOffers,markets,sports,standardBooks} from './going-ladders-data.mjs';
import {eligibleOffers,planLadder,prefersWait} from './going-ladders-plan.mjs';
export {loadGoingOffers};

const storage='going-ladders-v1';
const ledger=()=>local(storage,{runs:[],active:null});
const active=book=>book.runs.find(x=>x.id===book.active);
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=cents=>dollars.format(cents/100);
const price=p=>p>0?'+'+p:String(p);
const stamp=t=>wagerDay(t)+' · '+et({iso:new Date(t).toISOString()})+' ET';
const chance=p=>!Number.isFinite(p)?'—':p===0?'0% in this scenario':p<0.0001?'<0.01%':(100*p).toFixed(2).replace(/\.?0+$/,'')+'%';
const textInput=(name,type,value,attrs='')=>`<input name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`;
const cashInput=(name,value,min=0)=>textInput(name,'number',(value/100).toFixed(2),`min="${min}" step=".01" required`);
const option=(key,name,current)=>`<option value="${esc(key)}"${key===current?' selected':''}>${esc(name)}</option>`;
const select=(key,options,value)=>`<select name="${key}">${Object.entries(options).map(([k,label])=>option(k,label,value)).join('')}</select>`;
const field=(label,input)=>`<label class="going-ladder-field"><span>${label}</span>${input}</label>`;
const titleCase=s=>s.toUpperCase();
const asDollars=v=>Math.round(Number(v)*100);
const protectionLabels={none:'No automatic protection','profit-fixed':'Fixed cash from profit','profit-percent':'Percentage of profit',
  'return-percent':'Percentage of entire payout',recover:'Recover the original bankroll'};
const statusText={reached:'Target reached by the deadline.',unconfirmed:'The winning result came in, but ESPN did not report when the game ended, so it is not yet confirmed whether the target was reached before the deadline. Check when your book credited it.',pending:'Waiting for the recorded wager to settle.',expired:'This ladder’s deadline has passed.',
  noFunds:'No available balance remains. Protected cash stays set aside.',
  noPath:'No credible path to the target in the current priced menu and settlement windows.'};

function save(book,run,message){
  const runs=book.runs.some(l=>l.id===run.id)?book.runs.map(l=>l.id===run.id?run:l):[...book.runs,run];
  store(storage,{active:run.id,runs});
  if(message){S.f.laddersChange=message;toast(message);}
}

function filters(title,key,values,selected){
  return `<fieldset class="going-ladder-checks"><legend>${title}</legend><span class="subtle">Leave blank to include all.</span>
    <div>${Object.entries(values).map(([id,label])=>`<label><input type="checkbox" name="${key}" value="${esc(id)}"${selected.includes(id)?' checked':''}> ${esc(label)}</label>`).join('')}</div></fieldset>`;
}

function settingsForm(settings,books,editing){
  const s=settings;
  return `<form data-going-ladder="settings" data-edit="${editing}" class="going-ladder-form">
    <div class="going-ladder-fields">
      ${field('Ladder name',textInput('name','text',s.name,'required maxlength="60"'))}
      ${field('Starting bankroll ($)',editing?`<output>${money(s.initial)}</output>`:cashInput('initial',s.initial,.01))}
      ${field('Cash target ($)',cashInput('goal',s.goal,.01))}
      ${field('Start (Eastern)',textInput('from','datetime-local',easternInput(s.from),'required'))}
      ${field('Deadline (Eastern)',textInput('until','datetime-local',easternInput(s.until),'required'))}
      ${field('Wager pacing',select('frequency',{daily:'One wager per Eastern day',sequential:'Multiple, after each settles'},s.frequency))}
      ${field('Offers the plan may use',select('offers',{evidence:'Evidence-backed only',market:'Also market-priced offers (no GOING edge)'},s.offers??'evidence'))}
    </div>
    <p class="subtle">Evidence-backed offers are rare, often one or two a day. Market-priced offers use the sportsbook’s own odds as the win chance, which matched results on GOING’s graded bets, so the plan can still pace stakes toward your goal. They carry no edge.</p>
    <h3>Stakes and cash protection</h3>
    <div class="going-ladder-fields">
      ${field('Stake rule',select('stakeMode',{full:'Full rollover',fixed:'Fixed dollar stake',percent:'Percentage of available cash'},s.stakeMode))}
      ${field('Stake amount ($ or %)',textInput('stakeValue','number',s.stakeMode==='fixed'?s.stakeValue/100:s.stakeValue,'min="0" step=".01" required'))}
      ${field('Protect upfront ($)',editing?`<output>${money(s.upfront)}</output>`:cashInput('upfront',s.upfront))}
      ${field('After a win',select('protectMode',protectionLabels,s.protectMode))}
      ${field('Protection amount ($ or %)',textInput('protectValue','number',s.protectMode==='profit-fixed'?s.protectValue/100:s.protectValue,'min="0" step=".01" required'))}
      ${field('Count protected cash toward goal',select('countProtected',{yes:'Yes, count all cash',no:'No, count available cash'},s.countProtected?'yes':'no'))}
    </div>
    <div class="risk-preview" role="status"></div>
    <p class="subtle">The amount field applies to fixed-dollar and percentage rules. Recover bankroll sets aside the rest of the original principal after a win can cover it. Saved cash stays out of future stakes.</p>
    ${filters('Sportsbook preferences','books',Object.fromEntries(books.map(b=>[b,b])),s.books)}
    ${filters('Sports','sports',Object.fromEntries(Object.entries(sports).map(([key,x])=>[key,x.label])),s.sports)}
    ${filters('Markets','markets',markets,s.markets)}
    <div class="tools"><button type="submit" class="pill primary">${editing?'Save settings':'Create ladder'}</button>
      ${editing||ledger().runs.length?btn('Cancel','laddersCancel',''):''}</div>
  </form>`;
}

// Preview only. Reuse the planner's cents, stake caps and rounding, without writing a wager.
export function riskPreview(settings,bank){
  const message=validateSettings(settings);
  if(message)return esc(message);
  const [stake=0]=stakeChoices(bank.available,settings);
  const after=bank.available-stake;
  return `<strong>At the full selected stake</strong>
    <div class="risk-bar" aria-hidden="true" style="--risk:${100*stake/(bank.available+bank.protected||1)}%;--cash:${100*bank.available/(bank.available+bank.protected||1)}%"></div>
    ${metrics([['At risk',money(stake)],['Unstaked',money(after)],['Protected',money(bank.protected)]])}
    <p>If this wager loses, you keep <strong>${money(after+bank.protected)}</strong> including protected cash.</p>`;
}

export function setupLadderForm(form){
  if(!form)return;
  const run=form.dataset.edit==='true'?active(ledger()):null;
  const show=()=>{
    for(const key of ['stake','protect']){
      const mode=form.elements[key+'Mode'].value,input=form.elements[key+'Value'];
      const label=input.closest('label'),percent=mode.endsWith('percent');
      label.hidden=input.disabled=!percent&&!mode.endsWith('fixed');
      label.querySelector('span').textContent=(key==='stake'?'Stake':'Protection')+(percent?' (%)':' ($)');
      input.step=percent?'1':'.01';
      input.min=key==='stake'?(percent?'1':'.01'):'0';
      input.max=percent?'100':'1000000';
    }
    const settings=settingsFrom(form,run?.settings);
    const preview=form.querySelector('.risk-preview');
    if(run&&pendingOf(run))preview.textContent='A wager is pending. Updated rules apply to future stakes.';
    else preview.innerHTML=riskPreview(settings,run?.bank??{available:settings.initial-settings.upfront,protected:settings.upfront});
  };
  form.oninput=show;
  show();
}

function settingsFrom(form,base){
  const f=new FormData(form), take=k=>f.get(k), editing=form.dataset.edit==='true';
  return {name:String(take('name')).trim(),initial:editing?base.initial:asDollars(take('initial')),goal:asDollars(take('goal')),
    from:easternTime(take('from')),until:easternTime(take('until'))+59999,frequency:take('frequency'),
    stakeMode:take('stakeMode'),stakeValue:take('stakeMode')==='fixed'?asDollars(take('stakeValue')):Number(take('stakeValue')),
    upfront:editing?base.upfront:asDollars(take('upfront')),protectMode:take('protectMode'),
    protectValue:take('protectMode')==='profit-fixed'?asDollars(take('protectValue')):Number(take('protectValue')),
    countProtected:take('countProtected')==='yes',books:f.getAll('books'),sports:f.getAll('sports'),markets:f.getAll('markets'),
    offers:take('offers')==='market'?'market':'evidence'};
}

function metrics(entries){
  return `<dl class="going-ladder-metrics">${entries.map(([key,value])=>`<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
}

function playCard(choice,label,placeable){
  const {offer:o,win,loss,stake}=choice;
  const reasons=o.leg?.reasons?.slice(0,4)??[];
  return `<article class="going-ladder-option">
    <span class="subtle">${esc(label)} · ${esc(titleCase(o.sport)+' · '+o.book+' '+price(o.price))}</span>
    <h3>${esc(o.label)}</h3>
    <p class="subtle">${esc(o.matchup??'')} · ${esc(stamp(o.tip))}</p>
    ${metrics([['Stake',money(stake)],['Gross return if won',money(win.returned)],['Set aside on win',money(win.saved)],
      ['Cash remaining on loss',money(loss.available+loss.protected)],['Estimated win chance',chance(o.probability)],
      ['Modeled ladder completion',chance(choice.chance)]])}
    ${o.marketOnly?'<p class="subtle">Market price only. GOING has no evidence of an edge on this offer; the win chance is the price’s own.</p>':''}
    <p class="subtle">${esc(o.source)} · Quote ${esc(stamp(o.checked))} · Expected settlement by ${esc(stamp(o.settle))}
      ${o.rawProbability>o.probability?` · Raw forecast ${chance(o.rawProbability)} · Market benchmark ${chance(o.benchmark)}`:''}</p>
    ${o.quality?`<p class="subtle">${esc(o.quality.label)} · ${o.quality.wins}/${o.quality.n} historical wins${o.quality.slates?` across ${o.quality.slates} slates`:''}</p>`:''}
    ${reasons.length?`<details><summary>Why this line</summary><ul>${reasons.map(r=>`<li>${esc(r)}</li>`).join('')}</ul></details>`:''}
    ${placeable?btn('Record wager','laddersRecord',JSON.stringify([o.key,stake]),'primary'):''}
  </article>`;
}

function pendingCard(run,plan,now){
  const wager=pendingOf(run), {offer,stake}=wager;
  const win=resolveWager(run.bank,wager,'won',wager.rules);
  return box('Pending wager',`<h3>${esc(offer.label)}</h3><p>${esc(offer.book+' '+price(wager.price))} · ${esc(stamp(offer.tip))}</p>
    ${metrics([['Stake pending',money(stake)],['Potential cash return',money(win.returned)],['Set aside on win',money(win.saved)],
      ['Cash remaining on loss',money(run.bank.available+run.bank.protected)],['Estimated win chance',chance(offer.probability)],['Modeled ladder completion',chance(plan.bestChance)]])}
    <div class="tools">${offer.tip>now?btn('Confirm a price change','laddersPrice',''):''}${btn('Record result','laddersResult','')}</div>
    <p class="subtle">Automatic grading checks the saved exact line. The stake and protection rule for this wager were locked when you recorded it.</p>`);
}

function history(run){
  if(!run.wagers.length)return box('Wager history','<p class="subtle">Your recorded wagers and results will appear here.</p>');
  return box('Wager history',`<div class="going-ladder-history">${[...run.wagers].reverse().map(w=>`<article>
    <strong>${esc(w.offer.label)}</strong><span>${esc(w.offer.book+' '+price(w.price))} · ${money(w.stake)} · ${esc(stamp(w.at))}</span>
    <span>${w.result?`${outcomes[w.result]} · ${money(w.returned)} returned · ${money(w.saved)} protected · ${esc(w.source)} · ${esc(stamp(w.settled))}${w.settled>run.settings.until?(w.settledFrom==='Time checked'?' · End time not reported, so the deadline is unconfirmed':' · After deadline'):''}`:'Pending'}</span>
    ${w.priceChanges?.length?`<small>Confirmed price previously ${w.priceChanges.map(p=>price(p.previous)).join(', ')}</small>`:''}
  </article>`).join('')}</div>`);
}

function planPanel(run,plan,coverage,now){
  if(plan.status==='pending')return pendingCard(run,plan,now);
  const {best,less,wait,menu,choices}=plan, placeable=canPlace(run,now);
  const later=wait?.time!=null;
  const waitBetter=prefersWait(wait,best);
  const before=now<run.settings.from;
  const leading=best?.chance>0?playCard(best,waitBetter?'Best qualifying wager now':before?'Best wager at your start':'Top qualifying ladder path',placeable):'';
  const comparison=best===less?plan.configured:less;
  const alternative=comparison?playCard(comparison,best===less?'Configured stake comparison':'Smaller stake comparison',placeable):'';
  const waitNote=later?`<p class="subtle">${waitBetter?'Waiting leads in this scenario. ':''}Wait until ${esc(stamp(wait.time))} · ${chance(wait.chance)} modeled completion at the prices in this snapshot.</p>`:
    '<p class="subtle">Waiting leaves this balance untouched. A later priced window is still unconfirmed.</p>';
  const next=plan.usedDay?'<p class="subtle">Today’s wager slot is used. The next possible action is on a later Eastern date.</p>':'';
  const limit=S.f.laddersLimit??20;
  const canReview=['path','noPath'].includes(plan.status);
  const displayed=[...new Set(choices.map(c=>c.offer.key))].slice(0,limit);
  const ranked=new Map([...choices].reverse().map(c=>[c.offer.key,c]));
  const ceiling=fairCeiling(run.bank,run.settings.goal);
  const reality=plan.status!=='reached'&&ceiling<1?`<p class="subtle">Goal check · Even at fair odds with no sportsbook margin, no betting plan turns ${money(run.bank.available+run.bank.protected)} into ${money(run.settings.goal)} more than ${chance(ceiling)} of the time. Each bet’s margin lowers that further.</p>`:'';
  return box('Ladder plan',`<p class="subtle">NBA first, then NFL. Other sports require strong agreement from the model, two books, and recorded results.${run.settings.offers==='market'?' Market-priced offers are included at their own odds.':''}</p>
    ${reality}
    ${S.f.laddersChange?`<p class="subtle">${esc(S.f.laddersChange)}</p>`:''}
    ${canReview&&!menu.length?`<p class="subtle">No offers met the evidence and timing requirements for your settings.${run.settings.offers==='market'?'':' Edit settings to include market-priced offers.'}</p>`:''}
    ${statusText[plan.status]?`<p class="going-ladder-status">${statusText[plan.status]}</p>`:''}
    ${before?`<p class="subtle">Scheduled to start ${esc(stamp(run.settings.from))}. Offers can change before then.</p>`:''}
    ${next}
    ${plan.unprotected!=null?`<p class="subtle">Configured cash protection · ${chance(plan.bestChance)}. Without the new protection sweeps${run.wagers.length?' (cash already protected stays set aside)':' or upfront reserve'} · ${chance(plan.unprotected)}.</p>`:''}
    ${canReview?`<div class="going-ladder-options">${leading}${alternative}</div>${waitNote}`:''}
    ${canReview?`<details data-ladders-pool><summary>Review qualified offers · ${menu.length}</summary>
      <p class="subtle">Showing one row per exact offer ready in this decision window. Later settlement windows enter the wait comparison.</p>
      <div class="going-ladder-history">${displayed.map(key=>ranked.get(key)).map(c=>
        `<article><strong>${esc(c.offer.label)}</strong><span>${esc(titleCase(c.offer.sport)+' · '+c.offer.book+' '+price(c.offer.price))} · ${chance(c.offer.probability)} win · ${chance(c.chance)} completion${c.offer.marketOnly?' · market price only':''}</span>
        ${placeable?btn('Record','laddersRecord',JSON.stringify([c.offer.key,c.stake])):''}</article>`).join('')}</div>
      ${new Set(choices.map(c=>c.offer.key)).size>limit?btn('Show more offers','laddersMore',''):''}</details>`:''}
    <details><summary>How the estimate works</summary>
      <p>NBA and NFL player props need to pass the matchup and availability screen and have later-slate results for the same book, market, side, and line type. Moneylines need current model and market agreement plus a comparable recorded winner cohort. Other sports require at least 82% agreement from the model and two books, with at least 50 historical games across 12 slates and a conservative historical win-rate check.</p>
      <p>NBA prop estimates start from the price, less a small margin, because on GOING’s graded legs prices matched results better than season hit rates. The win estimate uses the lowest of that estimate, the market benchmark, and the observed comparable rate. Market-priced offers, when you include them, use the benchmark alone. The plan considers up to ${plan.steps??3} sequential wagers in the posted menu. Later quote availability, game duration, and independence across sequential outcomes are modeling assumptions.</p>
      <p>Prices expire after 45 minutes. NBA and NHL settlement windows use three hours, NFL and MLB four, and UFC uses six hours from the card start. Whole-number spreads and totals are excluded from recommendations when the feed cannot estimate push probability. Recorded pushes and voids return the stake. Auto-grading uses the first verified final time when an official end time is unavailable.</p>
      <p>${coverage.props?'GOING’s published prop snapshot is available.':'GOING’s published prop snapshot is unavailable.'}
        ${coverage.stale} stale rows and ${coverage.unpriced} rows without paired prices excluded. ${coverage.integerGameLines} whole-number game lines excluded.
        ${coverage.evidenceExcluded} priced offers excluded by the evidence rules.
        ${coverage.missingBooks.length?'Game-quote snapshots unavailable for '+esc(coverage.missingBooks.map(titleCase).join(', '))+'. ':''}
        Verified full-ticket parlay prices available in these feeds: ${coverage.verifiedTickets}.</p>
    </details>`);
}

export function goingLaddersPage(data,now=Date.now()){
  const book=ledger(), run=active(book), {offers,coverage}=collectGoingOffers(data,now);
  const shops=[...new Set([...standardBooks,...offers.map(o=>o.book),...(run?.settings.books??[])])].sort();
  const editing=S.f.laddersForm==='edit'&&run, create=!run||S.f.laddersForm==='new';
  const summary=run?.settings;
  const plan=run&&!editing&&!create?planLadder(run,offers,now):null;
  return `<div class="going-ladders"><header class="going-ladder-hero">
    <div><h1>GOING Ladders</h1><p>Set a cash goal and deadline. Track every wager and decide how much to keep out of play.</p></div>
    <div class="tools"><a class="pill" href="${href('christmas-ladder/')}">Christmas Ladder history</a>${run?btn('New ladder','laddersNew','','primary'):''}</div>
  </header>
  ${book.runs.length?`<form class="going-ladder-switch tools" data-going-ladder="switch">${field('Saved ladders',`<select name="id">${book.runs.map(l=>option(l.id,l.settings.name,book.active)).join('')}</select>`)}<button type="submit" class="pill">Open</button></form>`:''}
  ${create||editing?box(editing?'Edit ladder':'Create a ladder',settingsForm(editing?summary:weekendPreset(now),shops,!!editing)):
    box(esc(summary.name),`<p class="subtle">${esc(stamp(summary.from))} to ${esc(stamp(summary.until))} · ${summary.frequency==='daily'?'One wager per Eastern day':'Sequential wagers'}</p>
      <label class="goal-meter"><span>Progress toward ${money(summary.goal)}</span><progress max="${summary.goal}" value="${Math.min(summary.goal,goalBalance(run.bank,summary))}"></progress></label>
      ${metrics([['Available balance',money(run.bank.available)],['Protected cash',money(run.bank.protected)],
        ['Pending wagers',money(pendingOf(run)?.stake??0)],['Settled cash toward goal',money(goalBalance(run.bank,summary))+' / '+money(summary.goal)]])}
      <div class="tools">${btn('Edit settings','laddersEdit','')}${btn('Refresh offers and results','laddersRefresh','')}</div>`)+planPanel(run,plan,coverage,now)+history(run)}
  </div>`;
}

export function goingLaddersAction(act,value,data,now=Date.now()){
  const run=active(ledger());
  if(act==='laddersNew'||act==='laddersEdit'||act==='laddersCancel'){
    S.f.laddersForm={laddersNew:'new',laddersEdit:'edit',laddersCancel:null}[act];return true;
  }
  if(act==='laddersMore'){S.f.laddersLimit=(S.f.laddersLimit??20)+20;return true;}
  if(!run)return false;
  const pending=pendingOf(run);
  if(act==='laddersRecord'){
    const [key,stake]=JSON.parse(value);
    const offer=eligibleOffers(collectGoingOffers(data,now).offers,run.settings,now).find(o=>o.key===key);
    if(!offer||!canPlace(run,now)||wagerDay(offer.tip)!==wagerDay(now)){toast('That offer is outside the current ladder window.');return true;}
    dialog('Record an existing wager',`<p>${esc(offer.label)} · ${esc(offer.book)} · ${money(stake)} stake</p>
      <form data-going-ladder="record"><input type="hidden" name="offer" value="${esc(key)}">
      <input type="hidden" name="stake" value="${stake}"><input type="hidden" name="shown" value="${offer.price}">
      ${field('Your confirmed American odds',textInput('price','text',price(offer.price),'required'))}
      <p class="subtle">Enter the price the book gave you. Recording a wager is for tracking.</p>
      <button type="submit" class="pill primary">Record wager</button></form>`);
  }else if(act==='laddersResult'&&pending){
    dialog('Record the settled result',`<form data-going-ladder="result">
      ${field('Result',select('result',outcomes,'won'))}
      ${field('Actual settlement time (Eastern)',textInput('settled','datetime-local',easternInput(now),'required'))}
      <button type="submit" class="pill primary">Save result</button></form>`);
  }else if(act==='laddersPrice'&&pending){
    dialog('Confirm the recorded price',`<form data-going-ladder="price">
      ${field('Confirmed American odds',textInput('price','text',price(pending.price),'required'))}
      <button type="submit" class="pill primary">Save confirmed price</button></form>`);
  }
  return !['laddersRecord','laddersResult','laddersPrice'].includes(act);
}

export function goingLaddersSubmit(form,data,now=Date.now()){
  const book=ledger(), run=active(book), f=new FormData(form);
  const type=form.dataset.goingLadder;
  let next,message;
  if(type==='settings'){
    const editing=form.dataset.edit==='true', settings=settingsFrom(form,run?.settings);
    const error=validateSettings(settings);
    if(error){toast(error);return false;}
    next=editing?amendSettings(run,settings,now):newLadder(settings,now,globalThis.crypto.randomUUID());
    message=editing?'Updated the deadline, cash goal, and risk rules for future wagers.':'Started a new ladder with the saved bankroll and rules.';
  }else if(type==='switch'){
    const chosen=book.runs.find(l=>l.id===f.get('id'));
    if(!chosen)return false;
    save(book,chosen);S.f.laddersForm=null;S.f.laddersChange=null;return true;
  }else if(type==='record'&&run){
    const offer=eligibleOffers(collectGoingOffers(data,now).offers,run.settings,now).find(o=>o.key===f.get('offer'));
    if(!offer||String(offer.price)!==f.get('shown')||wagerDay(offer.tip)!==wagerDay(now)){
      toast('The displayed quote changed. Close this dialog and review the refreshed offer.');return false;
    }
    next=recordWager(run,offer,Number(f.get('stake')),f.get('price'),now);
    message='Wager recorded. Its stake is pending and unavailable for other bets.';
  }else if(type==='price'&&run){
    next=confirmWagerPrice(run,pendingOf(run)?.id,f.get('price'),now);
    message='Confirmed price updated. The potential return and ladder estimate were recalculated.';
  }else if(type==='result'&&run){
    const pending=pendingOf(run), result=f.get('result');
    const entered=easternTime(f.get('settled')), settled=Math.min(now,entered+59999);
    if(pending&&(result==='void'||settled>=pending.offer.tip)&&entered<=now)
      next=settleWager(run,pending.id,result,now,'Manual result',settled);
    message='Settled the wager and recalculated the ladder from your updated balance.';
  }
  if(!next){toast('Check the recorded odds, balance, and settlement time.');return false;}
  save(book,next,message);
  S.f.laddersForm=null;
  return true;
}

export async function gradeGoingLadders(now=Date.now()){
  const book=ledger();
  const candidates=book.runs.map(run=>[run,pendingOf(run)]).filter(([,w])=>w&&w.offer.tip<=now);
  const grades=await Promise.all(candidates.map(async ([run,wager])=>[run.id,wager,await gradeGoingWager(wager,now)]));
  const latest=ledger();
  const byRun=new Map(grades.filter(([,w,grade])=>w&&grade).map(([id,w,grade])=>[id,{w,grade}]));
  let changed=false;
  const runs=latest.runs.map(run=>{
    const item=byRun.get(run.id);
    if(!item)return run;
    const {w,grade}=item, updated=settleWager(run,w.id,grade.result,now,grade.source,grade.settled??now,grade.settledFrom);
    if(updated)changed=true;
    return updated??run;
  });
  if(changed){
    store(storage,{...latest,runs});
    S.f.laddersChange='An official result was recorded. The plan uses your updated settled balance.';
  }
  return changed;
}
