import {bet,ticket as slipTicket} from './bet-slip.mjs';
import {current as S,copyTicket,box,dateLabel,empty,esc,grid,metric,slate,tools,btn,later,local,keep,logo,store,toast,table} from './ui.mjs';
import {american,pct} from './math.mjs';
import {timeLabel} from './parlay-ui.mjs';
import {legEvidenceButton} from './nba-evidence-view.mjs';
import {jackpotRecordBox} from './jackpot-record-view.mjs';
import {accuracyNote,studIds} from './nba-jackpot-players.mjs';
import {fanaticsQuoteRecent,jackpotProps,jackpotRules,matchupReads} from './nba-jackpot-engine.mjs';
import {anyHits,applyLive,checkPrices,checked,follow,groups,isStrong,live,planFor,planNight,readLegs,regularMinutes} from './nba-jackpot-picks.mjs';
import {leanNote} from './nba-prop-leans.mjs';
import {evURL} from './plus-ev-page.mjs';
import {spotText} from './nba-schedule-spots.mjs';
export {nbaJackpotQuotes} from './nba-jackpot-engine.mjs';

const oddsText=price=>Number(price)>0?'+'+Number(price):String(price);
const slip=l=>({sport:'nba',player:l.name,market:l.stat,side:l.side,line:l.line,milestone:l.milestone,...(l.tip?{tip:l.tip}:{day:S.day}),book:l.provider,price:l.price,at:'Fanatics'});
const label=leg=>leg.name+' '+leg.side+' '+leg.line+' '+leg.stat;
const legBlocksKey=()=>'nba-jackpot-legs:'+S.day;
const playerBlocksKey='nba-jackpot-players';
const blocks=key=>new Map(S.f[key]??local(key,[]));
function saveBlocks(key,entries){
  S.f[key]=[...entries];
  try{keep(key,S.f[key]);}catch{toast('Blocks apply for this visit. Browser storage is unavailable.');}
}
const say=text=>{if(typeof document!=='undefined')toast(text);};
const b2bTag='<span class="badge r" title="Second night of a back-to-back: he played yesterday">B2B</span>';
const legName=leg=>leg.name+(leg.side==='Under'?' under ':leg.milestone!=null?' ':' over ')+(leg.milestone!=null?leg.milestone+'+':leg.line)+' '+leg.stat.toLowerCase();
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
// at the line closest to even money. Matchup reads are shown, not used to pick; on graded legs they did not beat
// the prices (research/jackpot-construction), so the hit chance column is the one to trust.
// Everything the page knows about one leg: record, GOING odds against the book, criteria, schedule and teammates
// out, matchup reads, and every reason (back-to-back history, teammate splits, form). Entries and the Matchup Board.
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
    '<span class="mb-reads">'+esc(reads.join(', '))+'</span><span class="mb-spot">'+esc(spotShort(l))+'</span><span>'+(onTicketKeys.has(l.key)?'On an entry':'')+'</span>'+
    '</summary><div class="mb-detail">'+legDetail(l)+'</div></details>';
  const head='<div class="mb-head"><span>Player</span><span>Prop</span><span>Book odds</span><span>Hit chance</span><span>Favorable reads</span><span>Back-to-back or rest at this line</span><span>Tickets</span></div>';
  const section=({n,rows,side})=>{
    if(!rows.length)return side==='Under'?'':'<h3>'+n+' of 4 favorable</h3><p class="subtle">None tonight.</p>';
    const shown=rows.slice(0,40);
    const body='<div class="mb-list">'+head+shown.map(row).join('')+'</div>'+(rows.length>shown.length?'<p class="tiny">'+esc('Showing the 40 with the highest hit chance of '+rows.length+'.')+'</p>':'');
    return n>=3||side==='Under'?'<h3>'+n+' of 4 favorable ('+rows.length+')</h3>'+body:'<details class="details"><summary>'+esc(n+' of 4 favorable ('+rows.length+')')+'</summary>'+body+'</details>';
  };
  return box('Matchup Board','<p class="subtle">Tonight’s eligible legs by how many of the four matchup reads favor them, for Overs and for Unders: defense vs his position, defense vs his player type, most recent reads past the line, and his season average past the line. One row per player and stat, at the line closest to even money, sorted by hit chance. Tap a player for everything behind the leg.</p>'+
    '<h3 class="mb-side">Backing the Over</h3>'+groupsFor('Over').map(section).join('')+
    '<h3 class="mb-side">Backing the Under</h3>'+(()=>{const g=groupsFor('Under'), any=g.some(x=>x.rows.length);
      return '<p class="subtle">Fanatics posts Unders only on its two-sided main lines, about 50 a night; its 5+, 10+ ladders are Over-only. For an Under each read is flipped: the defense is strong against his position or player type, most recent reads fall below the line, and his season average sits below it. Sportsbook Unders were priced about as fairly as Overs on GOING’s graded legs.</p>'+
        (any?g.map(section).join(''):'<p class="subtle">No Fanatics Under passes the hard checks right now.</p>');})(),'Matchup reads are shown for your own reading and do not pick the entries. They did not beat the book prices on 42,000 graded legs, so a 4 of 4 leg can still have a low hit chance; check that column.');
}

export function studsBox(candidates,rows,tickets,state){
  if(!state?.players)return box('Studs Tonight','<p class="subtle">GOING’s player projections are not loaded for this slate, so studs cannot be listed yet.</p>');
  const ids=studIds(state), onTicket=new Set(tickets.flatMap(t=>t.legs.map(l=>l.key)));
  const tonight=new Map();
  for(const r of rows)if(r.player?.id&&ids.has(String(r.player.id)))tonight.set(String(r.player.id),r);
  for(const l of candidates)if(ids.has(String(l.player))&&!tonight.has(String(l.player)))tonight.set(String(l.player),{player:{id:l.player,name:l.name,team:l.team},opp:l.opp});
  if(!tonight.size)return box('Studs Tonight','<p class="subtle">No stud has props posted for this slate yet.</p>');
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
          bet(slip(l)),
          m?esc(oddsOf(m.chance)+' ('+pct(m.chance,1)+')')+(m.criteria?.met?'<br><small>meets criteria</small>':''):'—',
          pct(l.chance,1),esc(onTicket.has(l.key)?'On an entry':'Not on an entry')+spotCell(l)]);
        first=false;
      }
    }
  }
  return box('Studs Tonight','<p class="subtle">Each team’s top two players by projected usage, plus anyone projected for 24+ points. They get no head start: stars hit as often as their prices said, so a stud is on an entry only when his leg makes it likelier to win.</p>'+
    table(['Player','Prop','Book odds','GOING odds','Hit chance','Status and tonight’s spot'],out),'GOING odds: the model alone (projected minutes, shots, rebounds and assists, adjusted for teammates out, home and rest). Hit chance: the chance that he plays and the leg hits.');
}

export function nbaJackpotAction(act,value){
  if(act==='nbaJackpotWho'){S.f[whoKey]=value;store(whoKey,value);return true;}
  if(act==='nbaJackpotPlaced'){setPlaced([...placed(),JSON.parse(value)].slice(0,jackpotRules.entries).sort((a,b)=>a.n-b.n));say('Saved. Its players stay off your other entries.');return true;}
  if(act==='nbaJackpotUnplace'){setPlaced(placed().filter((_,i)=>i!==Number(value)));return true;}
  const player=act==='nbaJackpotBlockPlayer'||act==='nbaJackpotUnblockPlayer';
  const key=player?playerBlocksKey:legBlocksKey();
  const entries=blocks(key);
  if(act==='nbaJackpotBlockLeg'||act==='nbaJackpotBlockPlayer'){entries.set(...JSON.parse(value));say('Removed. Your open entries were built again without it.');}
  else if(act==='nbaJackpotUnblockLeg'||act==='nbaJackpotUnblockPlayer')entries.delete(value);
  else if(act==='nbaJackpotClear')entries.clear();
  else return false;
  saveBlocks(key,entries);
  if(act==='nbaJackpotClear')saveBlocks(playerBlocksKey,new Map());
  return true;
}

function blockControls(legs,players){
  if(!legs.size&&!players.size)return '';
  const entries=[...legs].map(([key,name])=>btn('Unblock '+esc(name),'nbaJackpotUnblockLeg',key,'outline'))
    .concat([...players].map(([key,name])=>btn('Unblock '+esc(name),'nbaJackpotUnblockPlayer',key,'outline')));
  return box('Blocks',tools(entries.join('')+btn('Clear all blocks','nbaJackpotClear','','outline'))+
    '<p class="subtle">Leg blocks apply to this slate. Player blocks apply to future slates in this browser.</p>');
}


// Entries you said you placed stay as they were, and their players are left out of the rest.
// The last choice is remembered in this browser.
const whoKey='nba-jackpot-who', who=()=>{const w=S.f[whoKey]??local(whoKey,'Stars');return groups.includes(w)?w:'Stars';};
const placedKey=()=>'nba-jackpot-placed:'+S.day;
const placed=()=>S.f[placedKey()]??local(placedKey(),[]);
const setPlaced=list=>{S.f[placedKey()]=list;store(placedKey(),list);};

export function rulesNote(){
  const R=jackpotRules;
  return '<p>'+esc(R.minLegs+' or more NBA player props at '+R.minOdds+' or longer, $'+R.minStake+' or more in cash, opted in on the bet slip, up to '+R.entries+' entries a night. Each Jackpot night splits $'+
    R.pool.toLocaleString('en-US')+' in '+R.currency+' among the winning entries, on top of the parlay’s own payout. If one of your players sits, his leg is voided and the entry is out of the Jackpot.')+'</p><p class="tiny">'+
    esc('Terms last checked '+dateLabel(R.checked).replace(/^\w+, /,'')+'. The promo was announced for '+R.window+'. Check in the Fanatics app that it is running tonight.')+'</p>';
}
const legData=l=>({key:l.key,game:String(l.game),player:String(l.player),name:l.name,team:l.team,opp:l.opp,stat:l.stat,side:l.side,line:l.line,milestone:l.milestone??null,price:l.price,provider:l.provider,
  tip:l.tip??null,bookChance:l.plain,goingChance:l.hit,sit:l.sit,kalshi:l.kalshi});
const planData=tickets=>tickets.length?{entries:tickets.map(t=>({legs:t.legs.map(legData),decimal:t.decimal,bookChance:t.plain,goingChance:t.chance})),
  anyBook:anyHits(tickets.map(t=>({chance:t.plain}))),anyGoing:anyHits(tickets)}:null;
// Machine-readable copy of tonight's entries, for the deploy's freeze (not shown).
function entryPlanData(tickets,baseline,now,stars=[]){
  if(!tickets.length)return '';
  const data={version:4,date:S.day,builtAt:new Date(now).toISOString(),pricesChecked:live.at&&!live.failed?new Date(live.at).toISOString():null,entries:planData(tickets),baseline:planData(baseline),...(stars.length?{stars:planData(stars)}:{})};
  return '<script type="application/json" id="jackpot-entries">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
}

// The forward test of this selection (research/jackpot-v4/PREREG.md): entries frozen before the first tip.
export function forwardBox(f){
  const intro='<p class="subtle">Since Dec 30, when the way entries are picked changed, each night’s five entries are saved from this page before the first tip and graded. Beside them are five entries built from the prices alone, without GOING’s projections and leans, and five from the Stars choice. The saved entries use Everyone, whatever you choose above. '+
    'The verdict needs 30 nights.</p>';
  if(!f?.nights)return box('Running Test',intro+'<p class="subtle">No graded nights yet.</p>');
  const cv=f.meanClosingValue==null?'—':(f.meanClosingValue>=0?'+':'')+(100*f.meanClosingValue).toFixed(1)+'%';
  return box('Running Test',intro+grid(4,[metric('Nights',f.nights,f.verdict),
    metric('Nights With a Winning Entry',f.nightsWithHit,'expected '+f.expectedNightsWithHit.toFixed(1)),
    metric('Entries Won',f.entriesWon,'price-only entries: '+f.baselineEntriesWon+(f.starsEntriesWon==null?'':', star entries: '+f.starsEntriesWon)),
    metric('Closing Value',cv,f.closingValueCi?'95% range '+(100*f.closingValueCi[0]).toFixed(1)+'% to '+(100*f.closingValueCi[1]).toFixed(1)+'%':'legs hit '+f.legsHit+' of '+f.legsGraded)])+(f.strong?.sent?`<p>Strong Entries sent to Discord since ${esc(dateLabel(f.strong.since).replace(/^\w+, /,''))}: ${f.strong.sent}, ${f.strong.won} won of ${f.strong.graded} graded (${f.strong.expected.toFixed(1)} expected).</p>`:''));
}

const timeOf=ms=>new Date(ms).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'})+' ET';
const firstTip=legs=>Math.min(...legs.map(l=>Date.parse(l.tip)).filter(Number.isFinite));
const oneIn=c=>'about 1 in '+Math.round(1/c);
// Strong +EV bets at Fanatics right now (scripts/plus-ev.mjs), shown as a mark on a leg. They do not change its chance: tested in
// research/jackpot-v4 (Dec 30), that did not make entries likelier.
let evRows=[],evAt=0;
const sameName=x=>String(x).normalize('NFKD').toLowerCase().replace(/[^a-z ]/g,'').replace(/ (jr|sr|ii|iii|iv)$/,'');
export const strongEv=(l,rows=evRows,now=Date.now())=>rows.some(r=>r.agree&&r.book==='Fanatics'&&r.stat===l.stat&&r.side===l.side&&Number(r.line)===Number(l.line)&&sameName(r.player)===sameName(l.name)&&now-Date.parse(r.checked)<15*60000);
const readEv=()=>Date.now()-evAt<50000?Promise.resolve():(evAt=Date.now(),fetch(evURL+'nba',{signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(d=>{if(d)evRows=(d.rows||[]).filter(r=>r.agree&&r.book==='Fanatics');}).catch(()=>{}));
const whyLeg=l=>[strongEv(l)?'Strong +EV bet':'',l.lean>.02?'Tonight’s signals point '+(l.side==='Under'?'down':'up'):'',l.kalshi!=null&&l.kalshi-l.own>=.02?`Kalshi gives it ${pct(l.kalshi,0)}, Fanatics’ price ${pct(l.own,0)}`:'',
  l.modeled?.mean!=null&&(l.modeled.mean>l.line)===(l.side!=='Under')?`GOING projects ${l.modeled.mean.toFixed(1)}`:'',l.sit>=.05?`${pct(l.sit,0)} chance he sits`+(l.b2b?' (played yesterday)':l.missed?' (missed the last game)':''):''].filter(Boolean).join(' · ');
const legRow=l=>`<li class="${l.side==='Under'?'down':'up'}"><span><strong>${esc(l.name)}</strong><small>${logo(l.team)} ${esc(l.team)} vs ${esc(l.opp)}${Number.isFinite(Date.parse(l.tip))?' · '+esc(timeOf(Date.parse(l.tip))):''}</small></span>
  <span class="lean-what"><b>${esc(l.milestone!=null?l.milestone+'+ '+l.stat:l.side+' '+l.line+' '+l.stat)}</b><small>${esc(oddsText(l.price))} · ${pct(l.hit,0)} to hit</small></span>
  ${leanNote(l.player,l.stat,l.side)}${whyLeg(l)?`<small class="jack-why">${esc(whyLeg(l))}</small>`:''}
  <details class="jack-more"><summary>More on This Leg</summary>${legDetail(l)}${tools(legEvidenceButton(l)+btn('Skip Player','nbaJackpotBlockPlayer',JSON.stringify([String(l.player),l.name]),'outline'))}</details>
  ${btn('Remove Leg','nbaJackpotBlockLeg',JSON.stringify([l.key,legName(l)]),'outline jack-swap')}</li>`;
// A usual entry has a chance near 4.5%. Now and then a Fanatics price lags and one reaches 5.5%. Betting those when they show up and the rest
// about an hour before the first game beat betting all five at one time (research/jackpot-v4, Dec 30).
// The cutoff is isStrong in nba-jackpot-picks.mjs; scripts/jackpot-alert.mjs sends the same entries to Discord.
export {isStrong};
import {planTogether} from './nba-jackpot-set.mjs';
export const waits=t=>t.legs.filter(l=>l.b2b||l.missed||l.noMarket);
const whenToBet=(t,now,start)=>{
  const first=firstTip(t.legs), late=[...new Set(waits(t).map(l=>l.name))], last=Math.min(first,start??first)-36e5;
  if(t.together)return '<p class="jack-when strong"><b>Bet It Now</b> Built around a Fanatics price that is far behind. Those rarely last long.</p>';
  if(isStrong(t))return `<p class="jack-when strong"><b>Strong Entry: Bet It Now</b> A usual entry wins about 4.5% of the time. A Fanatics price on this one looks slow, and those rarely last long.${late.length?' '+esc(late.join(' and '))+' may sit, and that is already counted.':''}</p>`;
  if(!Number.isFinite(first)||now>=last)return '<p class="jack-when"><b>Bet Now</b> The first game is about an hour away or less.</p>';
  return late.length?`<p class="jack-when late"><b>Bet Late</b> Wait until about ${esc(timeOf(last))}: ${esc(late.join(' and '))} may sit.</p>`:
    `<p class="jack-when"><b>Can Wait</b> Bet it by about ${esc(timeOf(last))}. A stronger entry may show up before then. Nobody on it is a known risk to sit.</p>`;
};
const entryCard=(t,n,now,start)=>{
  const save={n,legs:t.legs.map(l=>({key:l.key,player:String(l.player),name:legName(l),tip:l.tip})),decimal:t.decimal,chance:t.chance};
  return `<section class="jack-entry"><div class="jack-head"><h3>Entry ${n}</h3><b>${american(1/t.decimal)}</b><span>${pct(t.chance,1)} to win<small>${oneIn(t.chance)}</small></span></div>
    ${whenToBet(t,now,start)}
    <ol class="lean-list">${t.legs.map(legRow).join('')}</ol>
    ${slipTicket(t.legs.map(l=>({...slip(l),label:label(l)})),{books:['Fanatics'],name:'parlay',min:2000,note:'Before you place it, check that the Jackpot shows on the slip and that the odds are +2000 or longer.'})}
    <div class="jack-foot">${btn('I Placed This','nbaJackpotPlaced',JSON.stringify(save),'primary')}${copyTicket('GOING NBA Jackpot Entry '+n,t.legs.map(l=>label(l)+', '+l.team+' vs '+l.opp+', '+oddsText(l.price)))}</div></section>`;
};
const placedCard=(e,i)=>`<section class="jack-entry placed"><div class="jack-head"><h3>Entry ${e.n}</h3><b>${american(1/e.decimal)}</b><span>Placed<small>${pct(e.chance,1)} to win</small></span></div><ol>${e.legs.map(l=>'<li>'+esc(l.name)+'</li>').join('')}</ol>${tools(btn('Not Placed','nbaJackpotUnplace',i,'outline'))}</section>`;
const more=(name,html)=>html?`<details class="jack-fold"><summary>${esc(name)}</summary>${typeof html==='function'?later(name,html):html}</details>`:'';
const entryNumbers=mine=>[1,2,3,4,5].filter(n=>!mine.some(e=>e.n===n));

// An entry is shown only when every leg has a current Fanatics price and together they pay +2000 or longer.
export const confirmed=(t,look=checked)=>!t.sameGame&&t.decimal>=21-1e-9&&t.legs.every(l=>{const x=look(l);return x&&x.price===l.price;});
const waitingCard=n=>`<section class="jack-entry"><div class="jack-head"><h3>Entry ${n}</h3></div><p class="subtle">${live.failed?'Not shown, because Fanatics’ prices cannot be checked right now. GOING keeps trying.':'Checking that it still pays +2000.'}</p></section>`;

const whoNote={
  Stars:'Star players only, Overs, at whichever line fits best, such as 23+ or 26+ for a star listed at 25.5. Players tonight’s signals point up for come first. On 37 test nights the chance that one of five hits was 17%, against 18% with everyone. On the 11 with real Fanatics prices it was 17% against 22%, because star Overs are priced a little worse.',
  Regulars:'Anyone projected for 28 or more minutes, Overs and Unders. On 37 test nights the chance that one of five hits was 16% to 18%, against 18% with everyone.',
  Everyone:'Every player Fanatics lists, with no injury tag. Low-minute players can be on an entry when their price is good.'};
const whoBox=(now,short)=>`<div class="tools" role="group" aria-label="Which players to use">${groups.map(g=>`<button type="button" class="pill ${g===now?'on':''}" aria-pressed="${g===now}" data-act="nbaJackpotWho" data-v="${g}">${g}</button>`).join('')}</div><p class="subtle">${esc(whoNote[now])}${short?' Tonight has too few stars for every entry, so some use regulars.':''}</p>`;

const betText=l=>l.name+' '+(l.milestone!=null?l.milestone+'+ '+l.stat:l.side+' '+l.line+' '+l.stat);
export const behindBox=plan=>{const {leg,on}=plan.behind[0], n=plan.tickets.length;
  return `<p class="jack-when strong"><b>A Fanatics Price Is Far Behind</b> ${esc(betText(leg))} pays ${esc(oddsText(leg.price))}, which needs ${pct(1/leg.decimal,0)}. GOING gives it ${pct(leg.hit,0)}. So it is on ${on} of these ${n} ${n===1?'entry':'entries'}, and they are best bet now, all of them. If ${esc(leg.name)} sits, those entries are out.</p>`;};
export function entriesBox(tickets,mine,now=Date.now(),plan=null){
  const all=[...tickets,...mine], any=plan?.chance??anyHits(all), tips=[...tickets.map(t=>firstTip(t.legs)),...mine.map(e=>firstTip(e.legs))].filter(Number.isFinite), first=Math.min(...tips), free=entryNumbers(mine), strong=tickets.filter(t=>isStrong(t)&&confirmed(t)).length;
  const waiting=tickets.some(t=>!confirmed(t));
  const price=!tickets.length?'':!waiting&&live.at?'Prices checked at Fanatics at '+timeOf(live.at)+'.':live.failed?'Fanatics’ live prices are not answering.':'Checking prices at Fanatics now.';
  return box('Tonight’s '+all.length+' '+(all.length===1?'Entry':'Entries'),`<div class="maker-total"><span><small>Entries</small><b>${all.length} of ${jackpotRules.entries}</b><small>${plan?'built together':'no shared players'}</small></span><span><small>At Least One Wins</small><b>${pct(any,0)}</b><small>about 1 night in ${Math.max(1,Math.round(1/any))}</small></span><span><small>Strong Right Now</small><b>${strong}</b><small>${Number.isFinite(first)?'first game '+timeOf(first):''}</small></span></div>
    <p><span id="jack-checked">${esc(price)}</span> Every entry shown pays +2000 or longer at those prices. When a price moves and an entry drops under +2000, it is built again with other legs, so check the slip before you place it. If one of your players sits, that entry is out.</p>${plan?behindBox(plan):''}<p><b>Best plan:</b> bet a Strong Entry when you see one, and the rest about an hour before the first game. On 23 past nights that lifted the chance of at least one winner from about 20% to 23%.</p>`)+
    `<div class="jack-entries">${tickets.map((t,i)=>confirmed(t)?entryCard(t,free[i],now,first):waitingCard(free[i])).join('')}${mine.map(placedCard).join('')}</div>`;
}
const howItWorks=()=>`<ul><li><b>Exactly +2000.</b> Asking for longer odds only makes an entry harder to hit. Every leg is checked at Fanatics when you open the page and once a minute while it is open. An entry that no longer pays +2000 is replaced.</li>
  <li><b>Players who will play.</b> Nobody with an injury tag is used. A player who played yesterday, missed his team’s last game, or has no market at Kalshi is marked down, because one who sits ruins the entry.</li>
  <li><b>Stars, Regulars or Everyone?</b> Your choice above. The signals are the prop leans for points, rebounds, assists and threes, built from the same kind of trends as King of the Court.</li>
  <li><b>When to bet?</b> The hour itself did not matter: early prices were a little better and late entries lost fewer players to sitting. Good moments did. When a Fanatics price lags and an entry reaches 5.5%, bet it then; bet the others about an hour before the first game. By closing prices that was worth 2 to 3 more nights with a winner per 100, too small to see in 23 nights of results.</li>
  <li><b>When a price is far behind.</b> About 3 nights in 10, Fanatics is slow on a leg that other markets have moved on. On 27 past nights, legs paying 25% or more above a fair price won 26 of 36, where the prices said 13. Then the entries you have left are all built around that leg, and some take opposite sides elsewhere so they do not all lose together. That lifted the chance of at least one winner from about 20% to 22% by closing prices, over all nights. Fanatics may void a clear pricing mistake.</li>
  <li><b>+EV bets?</b> A leg on the Strong +EV list is marked. Adding Novig’s and Pinnacle’s prices to every leg’s chance was tested on 23 nights and did not help, because Kalshi’s price already says nearly the same.</li>
  <li><b>Three to six legs, each -400 to +400, one per game.</b> Fanatics’ long shots pay too little for how often they hit.</li>
  <li><b>The chance of each leg</b> starts from Kalshi’s price, or Fanatics’ own when Kalshi has none, and moves a little with GOING’s projection and tonight’s prop leans.</li>
  <li><b>What did not help:</b> matchups, teammates together, or one kind of stat across the night. None of these is used to pick.</li></ul>
  <p>On eight nights kept aside for the test (Dec 21 to 29), closing prices gave these entries a 4.6% chance each, against 3.7% for the old way of picking. Most nights still end without a winner: expect one about every 5 nights at best.</p>`;

const promising=legs=>[...legs].sort((a,b)=>b.chance*b.decimal-a.chance*a.decimal).slice(0,80);
const checkAgain=(build,options={},quiet=false)=>{
  if(live.busy||typeof document==='undefined')return;live.busy=true;
  const before=live.at, failed=live.failed;let moved=false;
  Promise.all([checkPrices(build,options),readEv()]).then(([changed])=>changed).then(changed=>{moved=changed;}).catch(()=>{live.failed=true;}).finally(()=>{
    live.busy=false;
    // Nothing moved: only the time changes, so whatever you have open on the page stays open.
    const note=document.getElementById('jack-checked');
    if(!moved&&quiet&&!live.failed&&!failed&&note)note.textContent='Prices checked at Fanatics at '+timeOf(live.at)+'.';
    else if(moved||live.at!==before||live.failed!==failed)document.dispatchEvent(new Event('going:render'));
  });
};
// While the page is open: a price the slip buttons just read, or the once-a-minute check, rebuilds the entries it changes.
let open={legs:[],plan:null};
const here=()=>S.route?.id==='nba-jackpot'&&!document.hidden&&open.plan;
if(typeof document!=='undefined'&&typeof window!=='undefined'){
  document.addEventListener('going:prices',()=>{if(here()&&open.legs.map(l=>follow(l)).some(Boolean))document.dispatchEvent(new Event('going:render'));});
  const again=()=>{if(!here()||live.busy)return;
    if(open.legs.some(l=>!checked(l)))document.dispatchEvent(new Event('going:render'));   // back after a while: entries wait for new prices
    else if(open.legs.some(l=>!checked(l,Date.now()+60000)))checkAgain(open.plan,{look:l=>checked(l,Date.now()+60000),also:open.also},true);};
  setInterval(again,15000);document.addEventListener('visibilitychange',again);
}
// Every leg's chance, kept for a minute while the prices and games behind it are the same, so a redraw does not work them all out again.
let known=null;
function candidatesFor(from,now){
  const same=known&&Object.keys(from).every(k=>known.from[k]===from[k]);
  if(!same||now<known.at||now-known.at>60000||known.tips.some(t=>t>known.at&&t<=now)){
    const legs=jackpotProps(from.rows,from.alternates,from.logs,now,from.referenceRows,{relaxed:true,opportunity:from.opportunity,situations:from.situations,games:from.games});
    known={from,at:now,legs,rows:[...from.alternates,...(from.referenceRows||[])],tips:[...new Set(S.games.map(g=>Date.parse(g.iso)))]};
  }
  return known;
}
const noGames=[];
export function nbaJackpotPage({rows,alternates,logs,referenceRows},now=Date.now()){
  const legs=blocks(legBlocksKey()), players=blocks(playerBlocksKey), mine=placed();
  const {legs:candidates,rows:priced}=candidatesFor({rows,alternates,logs,referenceRows,opportunity:S.opportunity,situations:S.nbaSituations,games:S.nbaGames||noGames},now);
  const usable=candidates.filter(l=>l.provider==='Fanatics'&&!legs.has(l.key)&&!players.has(String(l.player)));
  const input={rows:priced,logs,leans:S.propLeans,date:S.day}, used=mine.flatMap(e=>e.legs.map(l=>l.player)), entries=jackpotRules.entries-mine.length;
  const readNow=()=>readLegs(applyLive(usable),input), freezing=typeof location!=='undefined'&&/[?&]freeze=1/.test(location.search), choice=freezing?'Everyone':who();
  const minutes=id=>S.opportunity?.players?.[id]?.minutes, build=w=>planFor(w,readNow(),{minutes,entries,used}),
    // Entries already placed count too, as long as their legs are still on the board. The saved test entries (freeze) never use this.
    bet=now=>mine.map(e=>e.legs.map(l=>now.find(x=>x.key===l.key))).filter(t=>t.every(Boolean)),
    around=w=>{if(freezing)return null;const now=readNow();return planTogether(w,now,{minutes,entries,used,fixed:bet(now)});}, plan=()=>around(choice)?.tickets??build(choice);
  const read=readNow(), slow=around(choice), tickets=slow?.tickets??build(choice), stars=freezing?build('Stars'):[], other=choice!=='Everyone'&&!freezing&&entries?(slow?[]:around('Everyone')?.tickets.slice(0,1)??planFor('Everyone',read,{minutes,entries:1,used}).filter(isStrong)):[], shared=!tickets.length&&planNight(read,{entries,used}).length>0;
  // A Strong Entry among everyone is pointed out in the other two views too, once its prices are checked.
  const withStrong=()=>choice==='Everyone'?plan():[...plan(),...(around('Everyone')?.tickets.slice(0,1)??planFor('Everyone',readNow(),{minutes,entries:1,used}).filter(isStrong))];
  const pool=choice==='Regulars'?l=>minutes(l.player)>=regularMinutes:choice==='Stars'?l=>l.stud&&minutes(l.player)>=regularMinutes&&l.side!=='Under':()=>true;
  const also=()=>{const now=readNow();return [...promising(now.filter(pool)),...(choice==='Everyone'?[]:promising(now).slice(0,40))];};
  open={legs:[...tickets,...other].flatMap(t=>t.legs),plan:withStrong,also};
  if(tickets.length&&[...tickets,...other].some(t=>t.legs.some(l=>!checked(l)))&&!(live.failed&&Date.now()-live.tried<60000)){live.tried=Date.now();checkAgain(freezing?()=>[...plan(),...build('Stars')]:withStrong,{also});}
  const header='<h1>Fanatics NBA Jackpot</h1>'+slate({navOnly:true,date:true})+tools(btn('Check for Updates','nbaParlayCheck',''));
  const none=candidates.some(l=>l.provider==='Fanatics')?(shared?'With so few games, every +2000 entry would need two legs from one game. Fanatics prices those together and pays less, so GOING cannot promise +2000 and suggests none.':usable.length?'No +2000 entry with at least 3 player props can be built from the prices up now.':'Your blocks left no Fanatics legs. Clear them to start again.'):
    rows.some(row=>fanaticsQuoteRecent(row.quote.capturedAt,now))?'No Fanatics prop is usable for this day yet.':'No current Fanatics prices for this day yet. They usually come out the morning of the games.';
  const onTicket=new Set(tickets.flatMap(t=>t.legs.map(l=>l.key)));
  return header+whoBox(choice,choice==='Stars'&&tickets.some(t=>t.legs.some(l=>!l.stud||l.side==='Under')))+(other.some(t=>confirmed(t))?`<p class="jack-when strong"><b>Strong Entry in Everyone</b> One at ${pct(other[0].chance,1)} is open right now, using every player. ${btn('Show It','nbaJackpotWho','Everyone','outline')}</p>`:'')+(tickets.length||mine.length?entriesBox(tickets,mine,now,slow):box('Tonight’s Entries',empty(none)))+blockControls(legs,players)+
    entryPlanData(tickets,freezing?planNight(read,{plain:true}):[],now,stars)+
    more('How GOING Picks These',howItWorks())+more('Jackpot Rules',rulesNote())+
    (candidates.length?more('Studs on the Slate',()=>studsBox(read,rows,tickets,S.opportunity))+more('Matchup Board',()=>matchupBoard(read,onTicket)):'')+
    more('Running Test',forwardBox(S.jackpotRecord?.nbaForward))+more('Past Slates',jackpotRecordBox(S.jackpotRecord,{sport:'nba'}));
}
