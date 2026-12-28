import {bet,ticket as slipTicket} from './bet-slip.mjs';
import {current as S,copyTicket,action,box,btn,dialog,empty,esc,grid,keep,local,metric,slate,table,tools} from './ui.mjs';
import {pct,round} from './math.mjs';
import {fromAmerican,slipLeg,timeLabel,toAmerican} from './parlay-ui.mjs';
import {tdMarkets,yardMarkets} from './nfl-parlay-engine.mjs';
import {findTargetTicket,reachesTarget,targetAmerican,targetProps,targetReplacements,targetSlateKey,targetSlates,targetTicket} from './nfl-target-odds.mjs';
import {upcomingNflGames} from './nfl-availability.mjs';
import {quarterbackBoard,quarterbackEvidence,quarterbackRushEvidence} from './nfl-quarterback-ui.mjs';

const odds=n=>n>0?'+'+n:String(n);
const label=leg=>leg.name+' · '+(tdMarkets.has(leg.stat)?leg.stat+' '+(leg.side==='Over'?'Yes':'No'):
  leg.side+' '+leg.line+' '+leg.stat+(yardMarkets.has(leg.stat)?' yds':'')+(leg.alternate?' · Alt over':''));
const ticketOdds=ticket=>odds(toAmerican(ticket.decimal));
const button=(name,act,key,cls='outline')=>btn(name,'parlayTarget'+act,key,cls);

function state(){
  const period=S.year+'-'+S.week;
  if(S.f.nflTargetDraft?.period!==period){
    const stored=local('nfl-target-blocks:'+period,[]);
    S.f.nflTargetDraft={period,target:null,keys:[],slates:null,started:false,message:'',
      blocked:new Map(Array.isArray(stored)?stored.filter(row=>Array.isArray(row)&&row.length===2):[]),removed:new Map()};
  }
  return S.f.nflTargetDraft;
}

function options(data,draft,now){
  const seen=new Set(upcomingNflGames(data.games||[],now).filter(g=>!draft.slates||draft.slates.has(targetSlateKey(g))).map(g=>g.id));
  const candidates=targetProps(data.rows.filter(r=>seen.has(r.game.id)),now,{includeAlternates:S.f.nflTargetAlternates!==false});
  const available=candidates.filter(leg=>!draft.blocked.has(leg.key)&&!draft.removed.has(leg.key));
  const byKey=new Map(available.map(leg=>[leg.key,leg]));
  const legs=draft.keys.map(key=>byKey.get(key)).filter(Boolean);
  if(legs.length<draft.keys.length){
    draft.keys=legs.map(leg=>leg.key);
    draft.message='An earlier leg lost its quote or stopped qualifying. The rest of your draft is still here.';
  }
  return {available,legs,seen};
}

function saveBlocks(draft){
  try{keep('nfl-target-blocks:'+draft.period,[...draft.blocked]);}
  catch{return false;}
  return true;
}

function build(draft,available,keepLegs=[]){
  const {ticket,limited}=findTargetTicket(available,fromAmerican(draft.target),{keep:keepLegs});
  draft.keys=(ticket?.legs??keepLegs).map(leg=>leg.key);
  draft.started=true;
  draft.message=limited?'Search limit reached. Showing the best qualifying result found so far.':ticket?'':
    'No combination reaches '+odds(draft.target)+' with the current prices and exclusions.'+
      (keepLegs.length?' Try Build best parlay to reconsider the full pool.':' Try a lower target or restore a leg.');
}

function showSwaps(draft,old,available,legs,notice=''){
  const selection=legs.find(leg=>leg.key===old);
  if(!selection)return false;
  const choices=targetReplacements(legs,old,available,fromAmerican(draft.target),{allowBelow:true});
  dialog('Swap '+selection.name,(notice?'<p role="status">'+esc(notice)+'</p>':'')+
    '<p class="subtle">The rest of your draft stays in place. Swaps that meet your target appear first.</p>'+
    table(['Replacement','Reference price','Ticket odds','Estimated hit chance',''],choices.map(({leg,ticket,meetsTarget})=>[
      esc(label(leg)),bet(slipLeg(leg)),ticketOdds(ticket)+' · '+(meetsTarget?'Meets target':'Below target'),pct(ticket.chance,1),
      button('Use '+esc(leg.name),'Use',JSON.stringify([old,leg.key]))]),
      {wrap:'box',cls:'compact',empty:'No eligible replacement. You can remove a leg and refill or rebuild the ticket.'}),true);
  return false;
}

export function nflTargetAction(act,value,data,now=Date.now()){
  const draft=state();
  if(act==='parlayTargetSlate'){
    if(value==='all')draft.slates=null;
    else if(targetSlates(data.games||[]).some(window=>window.key===value)){
      if(!draft.slates)draft.slates=new Set([value]);
      else if(draft.slates.has(value))draft.slates.delete(value);
      else draft.slates.add(value);
    }
    if(draft.target!=null)build(draft,options(data,draft,now).available);
    return true;
  }
  if(act==='parlayTargetAlternates'){
    S.f.nflTargetAlternates=S.f.nflTargetAlternates===false;
    if(draft.target!=null)build(draft,options(data,draft,now).available);
    return true;
  }
  if(act==='parlayTargetBuild'){
    const target=targetAmerican(value);
    S.f.nflTargetInput=value;
    if(target==null){draft.message='Enter American odds such as +500 or -150.';return true;}
    draft.target=target;
    build(draft,options(data,draft,now).available);
    return true;
  }
  if(act==='parlayTargetUnblock'||act==='parlayTargetUndo'){
    const blocked=act==='parlayTargetUnblock';
    (blocked?draft.blocked:draft.removed).delete(value);
    draft.message='Leg restored to the available pool.';
    if(blocked&&!saveBlocks(draft))draft.message+=' Browser storage is unavailable for this change.';
    return true;
  }
  const {available,legs}=options(data,draft,now);
  if(draft.target==null)return false;
  if(act==='parlayTargetRefill'){build(draft,available,legs);return true;}
  if(act==='parlayTargetSwap')return showSwaps(draft,value,available,legs);
  if(act==='parlayTargetUse'){
    const [old,next]=JSON.parse(value);
    if(!legs.some(leg=>leg.key===old)){
      dialog('Draft changed',empty('That leg left the draft. Open Swap on a current leg.'));
      return false;
    }
    const choice=targetReplacements(legs,old,available,fromAmerican(draft.target),{allowBelow:true}).find(x=>x.leg.key===next);
    if(!choice)return showSwaps(draft,old,available,legs,'That quote no longer qualifies. The replacements have been refreshed.');
    draft.keys=choice.ticket.legs.map(leg=>leg.key);
    draft.message='Swapped in '+choice.leg.name+'.'+(choice.meetsTarget?'':' The draft is below your target.');
    document.querySelector('#dialog')?.close();
    return true;
  }
  if(act!=='parlayTargetRemove'&&act!=='parlayTargetBlock')return false;
  const leg=legs.find(x=>x.key===value);
  if(!leg)return true;
  const remaining=legs.filter(x=>x!==leg);
  draft.keys=remaining.map(x=>x.key);
  if(act==='parlayTargetRemove'){
    draft.removed.set(leg.key,label(leg));
    draft.message='Leg removed from this draft.';
    return true;
  }
  draft.blocked.set(leg.key,label(leg));
  const saved=saveBlocks(draft);
  build(draft,available.filter(x=>x!==leg),remaining);
  if(!draft.message)draft.message='Leg blocked. The draft was checked against the target again.';
  if(!saved)draft.message+=' Blocks apply for this visit. Browser storage is unavailable.';
  return true;
}

function legCard(leg){
  const {form,context}=leg, w=context.weather;
  const formName=context.formSource==='same-quarterback'?'Same QB':context.formSource==='qb-starts'?'Prior starts':
    context.formSource==='comparable-role'?'Comparable role':context.formSource==='teammate-out'?'Teammate out':'Season';
  const history=formName+' '+form.season.hits+'/'+form.season.n+
    ' · L8 '+form.last8.hits+'/'+form.last8.n;
  const conditions=[Number.isFinite(context.total)?'Game total '+round(context.total,1):null,
    Number.isFinite(context.script)?leg.team+' projected margin '+(context.script>0?'+':'')+round(context.script,1):null,
    w?w.roof==='dome'?'Dome':[w.wind!=null?w.wind+' mph wind':'',w.rain?w.rain+' in rain forecast':''].filter(Boolean).join(', '):'Weather unavailable'];
  const evidence=[...leg.reasons,...leg.flags].filter(Boolean);
  return '<li><div class="parlay-pool-row"><div><strong>'+esc(label(leg))+'</strong><div>'+esc(leg.team+' vs '+leg.opp+
    ' · '+timeLabel(leg.tip))+' · '+bet(slipLeg(leg))+'</div></div><strong>'+pct(leg.chance,1)+'</strong></div>'+
    '<p class="subtle">'+esc(history+' · Quote '+timeLabel(leg.capturedAt)+(leg.alternate?' · Reference line '+leg.referenceLine:''))+'</p>'+
    '<details><summary>Why this leg</summary><p>'+esc(conditions.filter(Boolean).join(' · '))+'</p>'+
      '<p class="subtle">'+esc(evidence.join(' · '))+'</p></details>'+quarterbackEvidence(context.quarterback)+
    quarterbackRushEvidence(context.qbRush)+
    teammateEvidence(leg)+
    tools(button('Swap','Swap',leg.key)+button('Remove','Remove',leg.key)+button('Block leg','Block',leg.key))+'</li>';
}

function teammateEvidence(leg){
  const {absences,combinedAbsence}=leg.context;
  if(!absences?.length)return '';
  const samples=combinedAbsence?[combinedAbsence,...absences]:absences;
  const compare=(avg,n,prior)=>n?round(avg,1)+' ('+n+(prior?', '+prior+' prior season':'')+')':'—';
  return '<details class="details" data-nfl-target-detail="'+esc(leg.key)+'"><summary>Teammate-out splits</summary>'+
    table(['Teammate absent','With (games)','Without (games)'],samples.map(s=>[
      esc(s.name),compare(s.withAvg,s.withN,s.priorWith),compare(s.withoutAvg,s.n,s.priorWithout)]),{wrap:'box',cls:'compact'})+
    '<p class="subtle">Historical per-game averages for '+esc(leg.stat)+'. GOING needs at least two games in each group to adjust a projection.</p></details>';
}

function injuryBoard(updates){
  if(!updates.length)return '';
  const time=status=>status.date?timeLabel(status.date):'—';
  const rows=updates.flatMap(g=>g.status.map(status=>[g.team,status])).sort((a,b)=>
    (b[1].date||'').localeCompare(a[1].date||''));
  return '<details class="panel details" data-nfl-target-detail="injuries"><summary>Injury updates · '+rows.length+' listed</summary>'+
    table(['Team','Player','Status','Reported'],rows.map(([team,r])=>[esc(team),esc(r.name),esc(r.status),esc(time(r))]),
      {wrap:'box',cls:'compact'})+'</details>';
}

export function nflTargetPage(data,now=Date.now()){
  const draft=state(), {available,legs,seen}=options(data,draft,now);
  const minimum=draft.target==null?null:fromAmerican(draft.target);
  const ticket=targetTicket(legs);
  const hits=minimum!=null&&reachesTarget(ticket,minimum);
  const input=S.f.nflTargetInput??(draft.target==null?'':odds(draft.target));
  const includeAlt=S.f.nflTargetAlternates!==false;
  const building=S.f.nflTargetBuilding===true;
  const altControl='<button type="button" class="pill '+(includeAlt?'on':'outline')+'" aria-pressed="'+includeAlt+'" '+
    action('parlayTargetAlternates','')+'>Include easier alt overs</button>';
  const form='<form class="tools" data-nfl-target-form><label class="field">Target American odds '+
    '<input type="text" name="odds" data-field="nflTargetInput" placeholder="+500" value="'+esc(input)+'" autocomplete="off"></label>'+
    '<button type="submit" class="pill primary" '+(building?'disabled':'')+'>'+(building?'Checking injury updates…':'Build best parlay')+'</button>'+altControl+
    btn('Check for updates','nflParlayCheck','','outline')+'</form>';
  const upcoming=new Set(upcomingNflGames(data.games||[],now).map(g=>g.id));
  const windows=targetSlates(data.games||[]).filter(w=>w.games.some(g=>upcoming.has(g.id))||draft.slates?.has(w.key));
  const slateButton=(name,key,on)=>
    '<button type="button" class="pill '+(on?'on':'outline')+'" aria-pressed="'+on+'" '+action('parlayTargetSlate',key)+'>'+esc(name)+'</button>';
  const slatePicker=windows.length?'<fieldset class="parlay-slates"><legend>Kickoff windows</legend>'+
    tools(slateButton('All slates','all',!draft.slates)+windows.map(w=>
      slateButton(w.label,w.key,!!draft.slates?.has(w.key))).join(''))+'</fieldset>':'';
  const scope=available.length?available.length+' eligible priced props across '+new Set(available.map(l=>l.game)).size+' games'+
    (includeAlt?' · '+available.filter(l=>l.alternate).length+' easier alt overs':''):
    'No eligible priced props right now. Kalshi posts NFL player props on game morning and takes them down once a game starts, so this fills in before the next kickoff window. Check back then.';
  const target=draft.target==null?'':odds(draft.target);
  const extras=[...draft.blocked].map(([key,name])=>button('Unblock '+esc(name),'Unblock',key))
    .concat([...draft.removed].map(([key,name])=>button('Restore '+esc(name),'Undo',key)));
  const status=draft.message?'<p class="subtle" role="status">'+esc(draft.message)+'</p>':'';
  const body=legs.length?grid(3,[metric('Target',target,''),metric('Reference odds',ticketOdds(ticket),
    hits?'Meets target':legs.length<2?'Needs at least two legs':'Below target'),
    metric('Estimated hit chance',pct(ticket.chance,1),legs.length+(legs.length===1?' leg':' legs'))])+
    (hits?'':tools(button('Refill to target','Refill','','primary')))+
    slipTicket(legs.map(leg=>({...slipLeg(leg),label:label(leg)})),{name:'parlay'})+copyTicket('GOING ticket',legs.map(leg=>label(leg)+', '+leg.team+' vs '+leg.opp+', '+odds(Number(leg.price))+' '+leg.provider))+
    '<ol class="parlay-pool">'+legs.map(legCard).join('')+'</ol>':
    empty(draft.started?'No complete qualifying draft is available.':'Enter the minimum odds you want to reach.');
  const report=S.nflAvailability?.reportAt?timeLabel(S.nflAvailability.reportAt):null;
  const checked=S.nflAvailability?.checkedAt?timeLabel(S.nflAvailability.checkedAt):null;
  return '<h1>Target Odds Parlay</h1>'+slate({navOnly:true})+form+slatePicker+
    '<p class="subtle">'+esc(scope+(report?' · ESPN injury report '+report:'')+
      (!seen.size?' · No upcoming games in these windows':''))+
    '<span data-nfl-target-checked>'+(checked?' · Last checked '+esc(checked):'')+'</span>'+
    '. GOING ranks combinations by the market’s chance (bookmaker’s margin removed) after the NFL Suggested Parlays matchup, workload, injury and weather checks.</p>'+
    box('Your draft',status+body+'<p class="subtle">The builder uses one player prop per game and multiplies the available reference prices. '+
    'Alt overs use quoted Kalshi thresholds below its reference line. Your sportsbook’s lines and combined price can differ.</p>')+
    injuryBoard((data.injuryUpdates||[]).filter(group=>seen.has(group.game)))+
    quarterbackBoard((data.quarterbacks||[]).filter(qb=>seen.has(qb.game)))+(extras.length?box('Excluded legs',tools(extras.join(''))+
      '<p class="subtle">Blocks are saved for this week in this browser. Removed legs stay out of the current draft until restored.</p>'):'');
}
