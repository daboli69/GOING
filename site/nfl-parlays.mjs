// GOING LONG Suggested Parlays: the shared parlay page (parlay-ui.mjs) with the NFL engine and filters.
import {nflWeekName} from './season.mjs';
import {current as S,slate,tools,btn,esc,box,local,playCheck,table,round,teamName,today,dialog,select,store} from './ui.mjs';
import {href} from './config.mjs';
import {nflInjuryContext} from './nfl-availability.mjs';
import {nflOut} from './nfl-workload.mjs';
import {buildNflTicket,defaults,evaluate,nflBuilderLegs,markets,weights,ticketRules,warnings,PRIOR,ticketChance} from './nfl-parlay-engine.mjs';
import {createParlays,parlayPool,parlayPoolSummary} from './parlay-ui.mjs';
import {legKey} from './parlay-core.mjs';
import {nflFairChain} from './nfl-opportunity.mjs';
import {pct} from './math.mjs';
import {quarterbackBoard} from './nfl-quarterback-ui.mjs';
import {scorecard,evidenceCell,whyButton,whyPanel,findRow,nflLegText,milestoneGrid,MILESTONES} from './nfl-leg-evidence.mjs';

// Legs drawn on the page, so Why this leg? opens the same assessment the page shows.
const shown=new Map();
const why=leg=>{shown.set(JSON.stringify([leg.player,leg.stat,leg.side,leg.line,leg.game]),leg);return whyButton(leg);};

const legText=nflLegText;
// Model fair price (C1-NFL, research/nfl-opportunity): the projection's chance at this line, recalibrated, its fair
// odds and the edge at the listed price (after Kalshi's fee). Validated stats only beat recent averages; none beat
// Kalshi's price out of sample, so this is a reference price, never a ranking input or a bet signal.
const fairLine=leg=>{
  const st=S.nflOpportunity,p=st?.players?.[leg.player];
  if(!p||leg.line==null)return '';
  const over=leg.side!=='Under',paired=leg.pairedPrice??null;
  const f=nflFairChain(p,leg.stat,leg.line,{over:over?leg.price:paired,under:over?paired:leg.price,provider:leg.provider},st.params);
  if(!f)return '';
  const side=over?'over':'under',e=f.edge[side];
  return `<p class="subtle"><strong>Model fair price</strong> ${pct(f.fair[side],1)} (${esc(f.fairOdds[side]||'—')}) · projection ${round(f.mean,1)}`+
    (f.market?` · no-vig ${pct(f.market[side],1)}`:'')+(e!=null?` · ${e>=0?'+':''}${pct(e,1)} at ${esc(leg.price)}${leg.provider==='Kalshi'?' after fee':''}`:'')+
    `. ${f.validated?'Beat recent averages out of sample but trails Kalshi’s price, so it is a reference, not a bet signal.':'Not validated for this stat; reference only.'}</p>`;
};
const fullList=(data,report,ticket)=>parlayPool(report,ticket,{data,
  why:leg=>scorecard(leg,data)+fairLine(leg),actions:why,
  chance:ticketChance,legText,tag:leg=>leg.context.role,
  form:({form:{season,last8},context})=>`${context.formSource==='same-quarterback'?'Same QB':context.formSource==='qb-starts'?'Prior starts':context.formSource==='comparable-role'?'Comparable role':context.formSource==='teammate-out'?'Teammate out':'Season'} ${season.hits}/${season.n} · Last 8 ${last8.hits}/${last8.n}`,
  note:'Every qualifying leg appears here, including legs left off the ticket. Small samples are adjusted toward 50%, or toward the quoted chance for touchdown legs.'+
    ' ✓ backs the leg, ✕ works against it, • is neutral.'
});
const builderRanges={core:[-300,-200],wider:[-400,-150],heavier:[-500,-300]};
const builderKey='nfl-builder-range';
function builderPool(data,cfg,taken){
  const saved=local(builderKey,'core'), range=Object.hasOwn(builderRanges,saved)?saved:'core';
  const [minPrice,maxPrice]=builderRanges[range];
  const report=nflBuilderLegs(data.alternates,cfg,{minPrice,maxPrice,taken});
  const controls=tools(Object.entries(builderRanges).map(([key,[min,max]])=>
    btn(min+' to '+max,'parlayNflBuilderRange',key,key===range?'on':'')).join(''));
  return '<div id="nfl-builder-legs" tabindex="-1">'+parlayPool(report,[],{data,
    title:'Builder Legs',chance:ticketChance,legText,tag:leg=>'Reference '+leg.referenceLine,why:leg=>scorecard(leg,data),
    form:leg=>'Current role '+leg.form.season.hits+'/'+leg.form.season.n+' · Last 8 '+leg.form.last8.hits+'/'+leg.form.last8.n,
    note:'Estimated probabilities reflect the exact alternate threshold. Kalshi prices are exchange quotes.',
    intro:'<p class="subtle">Alternate overs only. Every leg uses the same matchup, lineup and weather checks and clears the '+
      Math.max(70,cfg.hit)+'% season and last-8 floors.</p>'+controls+
      `<details data-nfl-milestones ${S.f.nflMilestonesOpen?'open':''}><summary>Milestone hit rates</summary>`+
      tools(select('Milestone stat','nflMilestoneStat',Object.keys(MILESTONES)))+milestoneGrid(data,MILESTONES[S.f.nflMilestoneStat]?S.f.nflMilestoneStat:'Receiving')+
      '<p class="subtle">Games this season at or above each milestone. A price shows when an alternate line is posted at that exact threshold.</p></details>',
    emptyText:report.priced?'No alternate overs in this range pass the current matchup and form checks.':
      'No current alternate overs in this range are easier than the reference lines.',
    actions:leg=>why(leg)+`<p><label class="field">${playCheck({sport:'nfl',date:leg.date,game:leg.game,id:leg.player,
      team:leg.team,market:leg.stat,side:leg.side,line:leg.line,odds:leg.price,provider:leg.provider,
      title:leg.name+' · '+leg.stat})} Save to My Plays</label></p>`
  })+'</div>';
}

const workloadUnit={rush:'carries',targets:'targets',pass:'attempts'};
const resultUnit={Rushing:'rushing yds',Receiving:'receiving yds',Passing:'passing yds','Rush Attempts':'carries',
  Receptions:'catches','Pass Attempts':'pass attempts',Completions:'completions','Anytime TD':'TDs','First TD':'first TDs'};

function workloadChanges(data,report,ticket){
  if(!data.changes.length)return '';
  const key=(player,game,stat)=>[player,game,stat].join('|');
  const priced=new Set(data.rows.map(r=>key(r.player.id,r.game.id,r.stat)));
  const reviewed=new Map(), selected=new Set(ticket.map(legKey));
  for(const leg of report.screened){
    const id=key(leg.player,leg.game,leg.stat);
    if(!reviewed.has(id))reviewed.set(id,[]);
    reviewed.get(id).push(leg);
  }
  const screening=r=>{
    const id=key(r.player.id,r.game.id,r.stat);
    const legs=reviewed.get(id);
    if(!legs)return priced.has(id)?'Outside selected sides or stat filters':'No published price';
    return legs.map(leg=>{
      const price=Number(leg.price)>0?'+'+Number(leg.price):leg.price;
      const cuts=Object.values(leg.checks).filter(Boolean);
      const reasons=[...new Set([...cuts.slice(0,2),leg.checks['Comparable workload']||leg.checks.Value||cuts[2]].filter(Boolean))];
      const decision=selected.has(legKey(leg))?'On draft':!leg.cut?'Eligible · outside draft':reasons.join(' · ');
      return `<div><strong>${esc(leg.side+' '+leg.line+' ('+price+')')}</strong><br>${esc(decision)}</div>`;
    }).join('');
  };
  const movement=r=>r.value==null||r.baseline==null?0:Math.abs(r.value-r.baseline)/Math.max(r.baseline,1);
  const evidence=r=>{
    const games=r.comparable||[], labels=[r.absences.join(', ')+(r.absences.length?' out':''),games.length+' comparable '+(games.length===1?'game':'games')];
    const recent=games.at(-1), unit=workloadUnit[r.opportunityKey];
    if(recent)labels.push([recent.opponent,recent.value+' '+resultUnit[r.stat],
      unit&&unit!==resultUnit[r.stat]?'on '+recent.opportunities+' '+unit:null].filter(Boolean).join(' · '));
    return labels.map((label,i)=>i?`<div class="subtle">${esc(label)}</div>`:`<div>${esc(label)}</div>`).join('');
  };
  const rows=[...data.changes].sort((a,b)=>movement(b)-movement(a));
  return box('Injury-adjusted projections',table(['Player','Game','Stat','Baseline','Adjusted','RotoWire via Sleeper','Workload evidence','Price and screening'],
    rows.map(r=>[esc(r.player.name+' · '+r.player.team),esc(r.game.a+' @ '+r.game.h),esc(r.stat),round(r.baseline,1),
      round(r.value,1),round(r.sleeper,1),evidence(r),screening(r)]),{sort:'nfl-workload',wrap:'box'}),
    'For a material workload change, the screening record uses verified games without the same teammates. Both sides need at least four comparable results or your higher minimum.','nfl-workload');
}

// Who absorbed each key absence's work: shares in games with him vs without, or the depth chart when he has not missed one.
const clarityLabel={clear:'Clear successor',spread:'Spread out',projected:'Too few games without him'};
function workBox(data){
  const list=(data.work||[]).filter(w=>w.gainers.length||w.clarity==='projected');
  if(!list.length)return '';
  const pctTxt=x=>x==null?'—':Math.round(100*x)+'%';
  const rows=list.map(w=>[esc(w.team),esc(w.absent.name+' ('+w.absent.pos+')'),w.absent.share==null?'Under 3 games':pctTxt(w.absent.share)+' '+esc(w.unit),
    esc(clarityLabel[w.clarity])+`<br><small class="muted">${w.withN} with · ${w.withoutN} without</small>`,
    w.gainers.length?w.gainers.map(g=>esc(g.name+' '+g.pos)+(g.delta==null?' · next on depth chart':` · ${pctTxt(g.with)} → ${pctTxt(g.without)}`)).join('<br>'):'—',
    esc(w.note)]);
  return box('Who gets the work',table(['Team','Out','His share','Hand-off','Who gained','What to expect'],rows,{wrap:'box'}),
    'Shares of the team’s targets (receivers), carries (backs) or pass attempts (quarterbacks) in games each player played vs games he missed this season. A clear successor took at least half of the missing share. Backups at QB and RB are usually clear; WR1 and TE work tends to spread out.');
}

function injuryReport(){
  const rows=S.games.filter(g=>g.date>=today).flatMap(g=>[g.a,g.h].flatMap(team=>{
    const opponent=team===g.a?g.h:g.a;
    const {report}=nflInjuryContext(S.nflAvailability,S.injuries,g,team,opponent,teamName);
    return report.filter(r=>nflOut(r.status)||/questionable|doubtful/i.test(r.status||'')).map(r=>[
      esc(g.a+' @ '+g.h),esc(team),esc(r.name),esc(r.pos??'—'),esc(r.status)]);
  }));
  return rows.length?`<details class="details" data-nfl-injuries ${S.f.nflInjuriesOpen?'open':''}><summary>Injuries and inactives (${rows.length})</summary>`+
    table(['Matchup','Team','Player','Pos.','Status'],rows,{sort:'nfl-reported-injuries',wrap:'box'})+'</details>':'';
}

const nfl=createParlays({
  settingsKey:'nfl-parlay-settings',ticketsKey:'nfl-parlay-tickets',
  liveDraft:true,
  engine:{defaults,weights,markets,evaluate},build:buildNflTicket,rankByChance:true,
  weightNames:{form:'Hit rates',matchup:'Role matchup',line:'Value and projection',context:'Game context',mix:'Stat variety'},
  fields:[{key:'hit',label:'Min. last-8 hit rate %',min:0,max:100},{key:'sample',label:'Min. games played',min:1,max:17,integer:true},
    {key:'spread',label:'Max. spread',min:0,max:30,step:.5},{key:'total',label:'Min. total',min:0,max:70,step:.5},
    {key:'tdMax',label:'Max. TD legs',min:0,max:3,integer:true}],
  checks:[{key:'stacks',label:'Allow correlated same-game stacks (QB with his receiver)'},{key:'weather',label:'Cut passing-game Overs in 15+ mph wind or rain'},
    {key:'plusAttempts',label:'Allow plus-money Rush Attempts Overs (they have lost about 39% of the money staked)'}],
  rules:ticketRules,warnings,prior:PRIOR,chance:ticketChance,
  chanceNote:'The market’s chance with the bookmaker’s margin removed',
  summary:f=>[f.hit+'% min. last-8 hit rate',f.sample+'+ games played',f.spread+' max spread',f.total+' min. total',
    (f.tdMax??1)+' max TD legs',f.stacks?'correlated stacks allowed':'',f.weather===false?'weather cut off':''].filter(Boolean),
  period:()=>S.year+'-'+S.week,periodLabel:()=>S.year+' '+nflWeekName(S.week),
  nav:()=>slate({navOnly:true}),
  evidenceCell:leg=>evidenceCell(leg,pageData),legAction:why,
  afterTicket:(data,report,ticket,cfg,taken)=>'<div id="nfl-main-legs" tabindex="-1">'+fullList(data,report,ticket)+'</div>'+builderPool(data,cfg,taken)+quarterbackBoard(data.quarterbacks)+workBox(data)+workloadChanges(data,report,ticket)+injuryReport(),
  poolSummary:(report,cfg)=>parlayPoolSummary(report,cfg,'Kickoff'),
  intro:()=>{
    const availability=S.nflAvailability;
    const format=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'});
    const stamp=iso=>Number.isFinite(Date.parse(iso))?format.format(new Date(iso)):null;
    const report=stamp(availability?.reportAt),checked=stamp(availability?.checkedAt);
    const games=S.games.filter(g=>availability?.games?.[g.id]&&Object.keys(availability.games[g.id]).length===2).length;
    const status=[report?'ESPN injury report '+report:null,checked?'Last checked '+checked:null,
      games?games+' games with inactives reported for both teams':null].filter(Boolean).join(' · ');
    return tools(`<a class="pill" href="${href('long/parlay-tracker.html')}">Parlay Leg Record</a> <a class="pill" href="${href('long/same-game-parlays.html')}">Same-Game Parlays</a>`+
      btn('Check for updates','nflParlayCheck','')+`<span class="subtle">${esc(status||'Waiting for a timestamped injury report')}</span>`)+
      '<p class="subtle">Qualifying legs are ranked by the market’s own chance, with the bookmaker’s margin removed. On graded legs it has been a better guide than hit rates.</p><details class="draft-guide"><summary>How we rank legs and check matchups</summary><p class="subtle">Both includes an Over and an Under when the same size ticket can fit them. Anytime TD suggestions use the Yes side. The draft updates as injuries, projections and published prices change.</p>'+
      '<p class="subtle">Every leg is checked five ways: its hit rate at this exact line, the matchup against this defense, injuries and who’s out, the projection and price, and game script and weather. ✓ backs the leg, ✕ works against it, • is neutral. Why this leg? shows the game-by-game results, records against similar defenses and this week’s GOING LONG Trends for the game.</p></details>';
  },
  recent:{key:'last8',label:'L8'},
  legText,
  noRows:'No priced NFL player props were published for this week yet. Prices usually post a few days before kickoff.',
  hints:{'Maximum spread':'Raise the maximum spread.','Minimum total':'Lower the minimum game total.',
    'Too few comparable games with the expected quarterback':'See Quarterback changes for available target history.',
    'Too few comparable workload games':'Check the injury-adjusted projections for players taking on a different role.',
    'Last 8 hit rate':'Try a lower minimum hit rate (TD props rarely clear 60%).','Too few games played':'Lower the minimum games played.',
    'Defense rank vs role':'Fewer defenses rank in the weak third for every role; try more stat types or both sides.',
    'Line vs projection':'Most lines sit above the projection this week; try Unders or more stat types.',
    'Wind or rain':'Turn off the weather cut to keep passing-game Overs in bad weather.'},
});
let pageData=null;
export const nflParlayPage=data=>{pageData=data;return nfl.page(data);};
export function nflParlayAction(act,value,data,target){
  if(act==='parlayNflBuilderRange'&&Object.hasOwn(builderRanges,value)){store(builderKey,value);return true;}
  if(act==='parlayNflWhy'){
    const leg=shown.get(value);
    if(leg)dialog(leg.name+' · '+nflLegText(leg),fairLine(leg)+whyPanel(leg,findRow(data,JSON.parse(value)),data),true);
    return false;
  }

  return nfl.action(act,value,data,target);
}
export const savedNflTickets=nfl.savedTickets;
