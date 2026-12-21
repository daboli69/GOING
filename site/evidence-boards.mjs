// Evidence boards: Best Bets by Evidence (all sports), NFL Teaser Finder, NFL Prop Pattern and the Payout-Target Builder.
// Data is built at deploy time by scripts/best-bets.mjs, scripts/nfl-teasers.mjs and scripts/nfl-prop-pattern.mjs.
import {current as S,esc,get,dataURL,tools,select,table,box,empty,pct,cell,grid,metric,badge} from './ui.mjs';
import {buildTargets,neededDecimal,toAmerican} from './payout-core.mjs';

export const loadBoards=async()=>{
  const [best,teasers,pattern]=await Promise.all([get(dataURL('best-bets.json'),null),get(dataURL('nfl-teasers.json'),null),get(dataURL('nfl-prop-pattern.json'),null)]);
  return {best,teasers,pattern};
};
const stamp=iso=>iso?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET':'—';
const when=iso=>iso?new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'}):'—';
const odds=p=>p==null?'—':(Number(p)>0?'+':'')+Number(p);
const rate=r=>r==null?'—':pct(r,0);
const legend=`<p class="tiny">Evidence tiers: <strong>A</strong> evidence level 3 or better (proven against the price in a pre-registered test). <strong>B</strong> backtested or pattern evidence that has not yet passed a forward test: a lean, with an edge of a few points at most. Nothing here is ranked by raw model edge.</p>`;

// ---- Best Bets by Evidence
export function bestBetsPage(d){
  const head='<h1>Best Bets by Evidence</h1>';
  if(!d?.best)return head+box('',empty('The board has not been published yet.'));
  const b=d.best;
  const row=x=>[cell(esc(x.sport),'left'),esc(x.kind),cell(`<strong>${esc(x.label)}</strong><br><span class="tiny">${esc(x.detail)}</span>`,'left'),
    x.price==null?'—':esc(odds(x.price)),esc(when(x.start)||'—')];
  const cols=['Sport','Type','Play','Price','Starts'];
  const a=b.tierA.length?table(cols,b.tierA.slice(0,40).map(row),{cls:'compact'})+(b.tierA.length>40?`<p class="tiny">${b.tierA.length-40} more on the Book Lag page.</p>`:''):
    empty('No Tier A plays right now. Book Lag flags appear an hour or more before tip when a book falls behind Kalshi.');
  const bt=b.tierB.length?table(cols,b.tierB.map(row),{cls:'compact'}):empty('No Tier B plays right now.');
  return head+`<p class="subtle">Updated ${esc(stamp(b.updated))}. One page for the plays GOING can back with a record, best evidence first. Tools whose own record is behind the price (most NBA, NHL and NFL pick tools) are not on this board.</p>`+legend+
    box(`Tier A · proven against the price (${b.counts.a})`,a,b.notes.A)+box(`Tier B · pattern or backtest evidence (${b.counts.b})`,bt,b.notes.B)+
    box('Where the evidence comes from',`<p class="subtle"><strong>Book Lag</strong> (NBA props priced below Kalshi): closing value in a pre-registered test and a forward test now running. <strong>FBS early lines</strong>: GOING’s play-by-play model against the opening line, backtested on 2024 to 2026; a forward test started December 19. <strong>NFL prop pattern</strong>: rush-attempt Unders and passing-yard Overs in GOING’s graded Kalshi legs. <strong>Teaser legs</strong>: how often each side covered its 6-point teased line in the same spot since 2010.</p>`);
}

// ---- NFL Teaser Finder
export function teaserPage(d){
  const head='<h1>Teaser Finder</h1>';
  const t=d?.teasers;
  if(!t)return head+box('',empty('The teaser board has not been published yet.'));
  const legs=t.legs.filter(l=>l.tier!=='Thin').sort((a,b)=>({Strong:0,OK:1,Avoid:2}[a.tier]-{Strong:0,OK:1,Avoid:2}[b.tier])||b.shrunk-a.shrunk);
  const tone={Strong:'good heat',OK:'',Avoid:'bad heat'};
  const rows=legs.map(l=>[cell(esc(l.game),'left'),cell(`<strong>${esc(l.text)}</strong> → ${esc(l.teased)}`,'left'),
    l.crosses.three&&l.crosses.seven?'3 and 7':l.crosses.three?'3':l.crosses.seven?'7':'—',
    cell(esc(l.tier),tone[l.tier]||''),
    rate(l.record.y2010.rate)+` <span class="tiny">(${l.record.y2010.n})</span>`,rate(l.record.y2018.rate)+` <span class="tiny">(${l.record.y2018.n})</span>`,rate(l.record.y2022.rate)+` <span class="tiny">(${l.record.y2022.n})</span>`,rate(l.shrunk)]);
  const tickets=t.tickets.length?table(['Teams','DraftKings price','Needs per leg','Chance (best legs)','Value'],t.tickets.map(x=>[x.teams,esc(odds(x.price)),pct(Math.pow(x.breakeven,1/x.teams),0),pct(x.chance,1),
    cell((x.ev>=0?'+':'')+(x.ev*100).toFixed(0)+'%',x.ev>0?'good heat':'bad heat')]),{cls:'compact'}):empty('No tickets: fewer than two Strong or OK legs this week.');
  return head+`<p class="subtle">${esc(t.week)} · updated ${esc(stamp(t.updated))}. A 6-point teaser moves each line 6 points in your favor. Teased underdogs of 1.5 to 2.5 points (to +7.5 or +8.5) and favorites of 7 or 8 (to −1.5 or −2.5) cross both 3 and 7, the two most common NFL margins. Each row is how often that exact spot covered its teased line: same side of the line, home or road, similar total. Rates are shown since 2010, 2018 and 2022 (games in brackets): teasers have been less profitable in recent seasons.</p>`+
    box('Legs',legs.length?table(['Game','Leg → teased','Crosses','Tier','Since 2010','Since 2018','Since 2022','Used in tickets'],rows,{cls:'compact'}):empty('No priced games left this week.'),
      'Strong: 74%+ since 2018 and 70%+ since 2022. OK: 70%+ since 2018. Avoid: below that. A leg needs about 73% to break even at DraftKings’ 2 to 6 team prices.')+
    box('Best tickets from this week’s Strong and OK legs',tickets+`<p class="tiny">${esc(t.source)} Teasers cannot be mixed with straight legs. A push drops the ticket one level. Chances multiply each leg’s record (pulled toward 72% for small samples) and assume the games are independent.</p>`)+
    `<p class="tiny">Evidence: tier B (a long history, not a forward test). Built from ${t.games.toLocaleString('en-US')} NFL games.</p>`;
}

// ---- NFL Prop Pattern
export function propPatternPage(d){
  const head='<h1>NFL Prop Pattern</h1>';
  const p=d?.pattern;
  if(!p)return head+box('',empty('The prop board has not been published yet.'));
  const rows=p.picks.map(x=>[cell(esc(x.player),'left'),esc(x.market),esc(x.side+' '+x.line),esc(x.game),esc(x.price),pct(x.fair,1),pct(x.chance,1),cell('+'+(x.edge*100).toFixed(1),x.edge>=.06?'good heat':'')]);
  const notes=Object.entries(p.evidence).map(([k,v])=>`<li><strong>${esc(k==='Passing'?'Passing yards':'Rush attempts')}:</strong> ${esc(v.note)}</li>`).join('');
  return head+`<p class="subtle">Kalshi prices captured ${esc(stamp(p.capturedAt))}. In GOING’s graded NFL prop legs, two kinds of line have been mispriced by a few points, and the pattern held on weeks it was not fitted to. This board lists the main line of each player’s rush attempts and passing yards, with the market’s no-vig chance, GOING’s calibrated chance (the market’s chance moved by the pattern, then shrunk 25% back toward the market as a safety margin) and the gap.</p>`+
    `<p class="callout"><strong>Tier B evidence.</strong> About five weeks of data, one season, and the pattern was found by looking, not pre-registered. Real edges are probably half what the table shows. Use Kalshi’s price as a reference and bet only where DraftKings or Fanatics offer the same price or better. Check the player is active and in his usual role first: a backup running back or a quarterback on a short leash breaks the pattern.</p>`+
    box('Plays',rows.length?table(['Player','Market','Bet','Game','Kalshi price','Market chance','GOING chance','Edge (pts)'],rows,{cls:'compact'}):empty('No plays: the prop board has no rush-attempt or passing-yard lines that clear a 4-point gap right now. Kalshi posts NFL props on game morning.'),'Only lines priced between −200 and +150 with a gap of at least 4 points are shown.')+
    box('What the record shows',`<ul>${notes}</ul><p class="tiny">Recalibration: logit(chance) = 1.45 × logit(market) ${Object.entries(p.offsets).map(([k,v])=>`${v>0?'+':'−'} ${Math.abs(v)} for ${k==='Passing'?'passing-yard':'rush-attempt'} Overs`).join(', ')}.</p>`);
}

// ---- Payout-target builder
const fv=(k,d)=>{const v=S.f[k];return v==null||v===''?d:v;};
export function payoutPage(d){
  const head='<h1>Payout Builder</h1>';
  const legs=d?.best?.legs||[];
  const stake=Math.max(1,Number(fv('payStake',75))||75),target=Math.max(stake,Number(fv('payTarget',500))||500);
  const fan=fv('payFan','FanCash (winnings only)')!=='Cash',maxLegs=Number(fv('payMax',4))||4,minTier=fv('payTier','Tier A and B')==='Tier A only'?'A':null;
  const need=neededDecimal(stake,target,fan);
  const results=legs.length?buildTargets(legs,{stake,target,fanCash:fan,maxLegs,top:5,minTier}):[];
  const form=tools(`<label class="field">Stake $ <input type="number" min="1" step="1" data-field="payStake" value="${esc(stake)}"></label>`+
    `<label class="field">Target return $ <input type="number" min="1" step="1" data-field="payTarget" value="${esc(target)}"></label>`+
    select('Stake type','payFan',['FanCash (winnings only)','Cash'])+select('Max legs','payMax',[2,3,4,5,6])+select('Evidence','payTier',['Tier A and B','Tier A only']));
  const cards=results.length?results.map((r,i)=>box(`#${i+1} · ${r.legCount} legs · ${r.american} · ${pct(r.chance,1)} to hit`,
    table(['Leg','Price','Chance','Tier','Source'],r.legs.map(l=>[cell(esc(l.label),'left'),esc(odds(l.price)),pct(l.chance,0),esc(l.tier),esc(l.source)]),{cls:'compact'})+
    `<p class="subtle">Pays about $${r.payout.toFixed(0)} ${fan?'in winnings':'in total'} on $${stake} (fair odds ${esc(r.fairOdds||'—')}). Value ${r.ev>=0?'+':''}${(r.ev*100).toFixed(0)}% if these chances are right; an edge of a few points per leg is not proven, so the real value is likely lower.</p>`)).join(''):
    box('No combination reaches that payout',empty(legs.length?'No set of at most '+maxLegs+' legs from different games pays '+toAmerican(need)+' or better. Raise the number of legs, lower the target, or check back when more plays are posted.':'No legs are on the board yet.'));
  return head+`<p class="subtle">Tell it your stake and the return you want. It searches the plays on the evidence board (one leg per game) for the combination most likely to pay it. ${fan?'FanCash and bonus bets pay winnings only, so $'+stake+' must win $'+target+': that needs '+toAmerican(need)+' or better.':'A cash bet returns the stake with the winnings, so $'+stake+' must return $'+target+' total: that needs '+toAmerican(need)+' or better.'} Each book price is assumed 3 cents worse than the one shown.</p>`+
    `<p class="callout">Only plays GOING can back with a record are searched: Tier A (Book Lag) and Tier B (FBS early lines, NFL prop pattern). Parlays multiply the book’s margin on every leg, and an edge of a few points per leg rarely survives it; this finds the best of what exists, not a sure thing. Bet only what you can afford to lose.</p>`+
    box('Settings',form)+cards;
}
