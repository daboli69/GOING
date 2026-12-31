// GOING UP Suggested Parlays: the shared parlay page (parlay-ui.mjs) with the NBA engine and filters.
import {current as S,box,btn,esc,later,local,playCheck,select,slate,tools,store} from './ui.mjs';
import {legKey} from './parlay-core.mjs';
import {href} from './config.mjs';
import {builderLegs,buildNbaTicket,defaults,evaluate,markets,nbaLegEstimate,weights} from './nba-parlay-engine.mjs';
import {poolRecordBox} from './jackpot-record-view.mjs';
import {createParlays,parlayPool,parlayPoolSummary,staleQuoteNotice,timeLabel} from './parlay-ui.mjs';
import {nbaTicketsKey,resolveNbaTicketLeg} from './nba-parlay-results.mjs';
import {discrepancyTable,legEvidenceButton,milestoneGrid} from './nba-evidence-view.mjs';
import {makerBox} from './nba-parlay-maker.mjs';
import {leanNote} from './nba-prop-leans.mjs';
export {toAmerican,fromAmerican} from './parlay-ui.mjs';

// Keep the stored explanations intact. A lineup split contributes to the
// context score, but the priced leg uses the market estimate.
export const screenNotes=leg=>leg.reasons.map(text=>text.replace(' · hit estimate ',' · reference model only '));
function nbaEvidence(leg,area='ticket'){
  const [first,...more]=screenNotes(leg);
  return '<div class="leg-screen">'+leanNote(leg.player,leg.stat,leg.side)+esc(first)+(more.length?
    '<details data-screen="'+area+'-'+esc(legKey(leg)+'|'+leg.provider)+'"><summary>All screening factors</summary>'+more.map(s=>'<div>'+esc(s)+'</div>').join('')+'</details>':'')+
    (leg.flags.length?'<p><strong>Watch</strong> '+esc(leg.flags.join(' · '))+'</p>':'')+'</div>';
}
export function trackerLink(leg){
  const query=new URLSearchParams({leg:legKey(leg),book:leg.provider,price:leg.price,at:leg.capturedAt});
  return href('up/parlay-tracker.html')+'?'+query;
}
const actions=leg=>legEvidenceButton(leg)+
  ` <a class="pill outline" href="${esc(trackerLink(leg))}">Check tracker</a>`;
const poolDisplay={
  actions,why:leg=>nbaEvidence(leg,'pool'),
  chance:nbaLegEstimate,
  legText:leg=>leg.side+' '+leg.line+' '+leg.stat,
  tag:leg=>leg.context.type&&leg.context.type!=='—'?'Type '+leg.context.type:'Type unavailable',
  form:({form:{season,last10}})=>`Season ${season.hits}/${season.n} · Last 10 ${last10.hits}/${last10.n}`,
  note:'Price sets the estimate. Form and matchup determine eligibility.'
};
const poolIds={main:'nba-main-legs',builder:'nba-builder-legs'};
const poolSection=(name,body)=>'<div class="nba-parlay-pool-section" id="'+poolIds[name]+'" tabindex="-1">'+body+'</div>';
const builderRangeKey='nba-builder-range';
const builderRanges={core:[-300,-200],wider:[-400,-150],heavier:[-500,-300]};
function builderPool(data,cfg,taken){
  const savedRange=local(builderRangeKey,'core'), range=Object.hasOwn(builderRanges,savedRange)?savedRange:'core';
  const [minPrice,maxPrice]=builderRanges[range], report=builderLegs(data.rows,data.alternates??[],cfg,{minPrice,maxPrice,taken});
  return poolSection('builder',parlayPool(report,[],{data,
    ...poolDisplay,title:'Builder Legs',
    intro:'<p class="subtle">Alternate overs only. Uses the matchup filters above and requires '+
      esc(Math.max(cfg.hit,70))+'% in both season and last-10 results at the alternate line. Kalshi prices are exchange quotes.</p>'+
      tools(Object.entries(builderRanges).map(([key,[min,max]])=>btn(min+' to '+max,'parlayBuilderRange',key,key===range?'on':'')).join(''))+
      '<details data-parlay-ticket="milestones"><summary>Milestone hit rates</summary>'+tools(select('Milestone stat','nbaMilestoneStat',markets))+
      later('milestones',()=>milestoneGrid(data.rows.filter(row=>row.stat===(S.f.nbaMilestoneStat||'Points')),data.alternates??[]))+
      '<p class="subtle">Historical hits at each milestone. A price appears when a matching recent quote was captured.</p></details>',
    emptyText:report.priced?'No alternate overs in this range pass the current matchup and form filters.':
      'No recent alternate over prices in this range match a current main line on this slate.',
    legText:leg=>leg.milestone?leg.milestone+'+ '+leg.stat:poolDisplay.legText(leg),
    tag:leg=>'DK main '+leg.mainLine,
    form:leg=>poolDisplay.form(leg)+' · Quoted '+timeLabel(leg.capturedAt),
    actions:leg=>{
      const play={sport:'nba',date:leg.date,game:leg.game,id:leg.player,team:leg.team,market:leg.stat,
        side:leg.side,line:leg.line,odds:leg.price,provider:leg.provider,title:leg.name+' · '+leg.stat};
      return actions(leg)+ `<p><label class="field">${playCheck(play)} Save to My Plays</label></p>`;
    }
  }));
}

const contexts=['All eligible','Tonight’s venue','Head-to-head','Back-to-back','Current absences'];
function fullList(data,report,ticket){
  const context=contexts.includes(S.f.nbaFullContext)?S.f.nbaFullContext:contexts[0], min=Math.max(1,Number(S.f.nbaFullSample)||3);
  const isFull=context===contexts[0];
  const filtered=isFull?report.eligible:report.eligible.filter(leg=>{
    const sample=data.trendSample?.(leg,context);
    return !!sample&&sample.n>=min;
  });
  const controls=select('Evidence filter','nbaFullContext',contexts)+(isFull?'':select('Minimum decided games','nbaFullSample',[3,5,10,15])+
    btn('Show full main-line pool','parlayFullListReset','','outline'));
  return poolSection('main',parlayPool({...report,eligible:filtered},ticket,{data,...poolDisplay,title:'Full List · Main Lines',
    intro:'<p class="subtle">DraftKings main lines</p>'+tools(controls),
    form:leg=>{
      if(isFull)return poolDisplay.form(leg);
      const r=data.trendSample?.(leg,context);
      return poolDisplay.form(leg)+(r?' · '+context+' '+r.hits+'/'+r.n+(r.pushes?' ('+r.pushes+' push)':''):'');
    },
    emptyText:!data.rows.length?noRowsText():!report.eligible.length?staleQuoteNotice(report)||'No main lines pass the current filters.':'No qualifying legs meet this evidence filter.'
  }));
}

// Why there is nothing to rank, shared by the ticket and the Full List so neither blames the visitor's filters.
const noRowsText=()=>S.f.nbaPriceBoard?.source==='no-games'?'No upcoming NBA games on this slate.':
  S.f.nbaPriceBoard?.source==='unavailable'||S.f.nbaPriceBoard?.source==='partial'?
    'The DraftKings main-line feed is unavailable or out of date. We’ll retry automatically.':
  S.odds.length?'Available DraftKings main lines could not be matched to the player data.':
    'DraftKings hasn’t posted main player lines for this slate yet. We’ll check again automatically.';

const nba=createParlays({
  settingsKey:'nba-parlay-settings',ticketsKey:nbaTicketsKey,liveDraft:true,prefill:false,resolveSavedLeg:resolveNbaTicketLeg,
  engine:{defaults,weights,markets,evaluate},build:buildNbaTicket,rankByChance:true,legAction:actions,evidenceCell:nbaEvidence,chanceLabel:'Price estimate',
  weightNames:{form:'Hit rates',matchup:'Matchup',line:'Line vs average',context:'Game context',mix:'Stat variety'},
  fields:[{key:'hit',label:'Min. hit rate %',min:0,max:100},{key:'sample',label:'Min. type sample',min:1,max:30,integer:true},
    {key:'spread',label:'Max. spread',min:0,max:14.5,step:.5},{key:'total',label:'Min. total',min:0,max:300,step:.5}],
  summary:f=>[f.hit+'% min. hit rate',f.sample+'-game type sample',f.spread+' max spread',f.total+' min. total'],
  period:()=>S.day,periodLabel:()=>S.day,
  nav:()=>slate({navOnly:true,date:true}),
  intro:()=>makerBox({file:S.propLeans,board:S.f.nbaLeanBoard,games:S.games,date:S.day})+tools(`<a class="pill" href="${href('up/parlay-tracker.html')}">Parlay Leg Record</a>`+
    btn('Check for updates','nbaParlayCheck',''))+
    `<p class="subtle">The suggested ticket below uses DraftKings main lines. Estimates use price. No ticket here is expected to profit.</p>`+
    '<details class="draft-guide"><summary>How we rank legs and what they returned</summary><p class="subtle">Price sets the estimate: the book’s margin is removed using both sides of the line when both are quoted, otherwise a small margin is taken off. Tickets prioritize roughly −190 to −700, then hit chance. Both sides appear when feasible. From Nov. 13 to Dec. 8, those DraftKings legs returned −3.6% (2,505 legs, 95% range −6.3% to −0.9%). Other prices returned −6.5%.</p></details>'+
    (S.f.nbaPriceBoard?.source==='mirror'&&S.odds.length?'<p class="subtle">Main lines loaded from the separate NBA price feed.</p>':
      ['partial','unavailable'].includes(S.f.nbaPriceBoard?.source)&&S.odds.length?
        '<p class="subtle">Some DraftKings markets could not refresh. Recent verified main lines are shown where available.</p>':''),
  afterTicket:(data,report,ticket,cfg,taken)=>fullList(data,report,ticket)+builderPool(data,cfg,taken)+box('Same-Line Price Comparison',
    '<details data-parlay-ticket="same-line-prices"><summary>Compare available sources</summary>'+later('same-line prices',()=>discrepancyTable(data.rows,data.compareQuotes))+'</details>')+
    poolRecordBox(S.jackpotRecord),
  poolSummary:(report,cfg)=>parlayPoolSummary(report,cfg,'Tip time'),
  chance:nbaLegEstimate,
  chanceNote:'From Kalshi’s price at the same line, or the leg’s own price, with the margin removed',
  recent:{key:'last10',label:'L10'},
  noRows:noRowsText,
  hints:{'Price well above Kalshi’s':'Try the same bet at another book: Kalshi rates this price too expensive.','Maximum spread':'Raise maximum spread toward 14.5.','Minimum total':'Lower the minimum game total.',
    'Type sample':'Try a smaller type-edge sample.','Season or L10 hit rate':'Try a lower minimum hit rate.',
    'Quote older than two hours or untimestamped':'Check again after the next price refresh.'},
});
export const savedParlayTickets=nba.savedTickets;
export const parlayPage=data=>nba.page(data);
export function parlayAction(act,value,data,target){

  if(act==='parlayFullListReset'){
    S.f.nbaFullContext=contexts[0];
    return true;
  }
  if(act==='parlayBuilderRange'){
    if(Object.hasOwn(builderRanges,value))store(builderRangeKey,value);
    return true;
  }
  return nba.action(act,value,data,target);
}
