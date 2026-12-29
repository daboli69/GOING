// GOING UP Book Lag: sportsbook NBA props priced below Kalshi's fair chance for the same line (research/edge-v3).
// The one edge in GOING's research that passed its pre-registered test. Data: data/book-lag.json (scripts/book-lag.mjs).
import {bet,bookPrice} from './bet-slip.mjs';
import {normName} from './quote-core.mjs';
import {restWarning} from './season.mjs';
import {betName,GRADES} from './book-lag-names.mjs';
import {per100,moreTimes,luck,luckNote,howToRead} from './plain-chance.mjs';
import {get,dataURL,box,grid,metric,table,badge,esc,gameName} from './ui.mjs';

const load=async(file,sport)=>{
  const [d,sent,added]=await Promise.all([get(dataURL(file)),get(dataURL('alert-record.json'),null),get(dataURL('book-lag-more.json'),null)]);
  if(!d?.updated)throw new Error('Book Lag feed unavailable');
  return {...d,alerts:sent?.today?.[sport]??[],labels:sent?.labels?.[sport]??null,checked:sent?.updated,more:added?.[sport]?{...added[sport],since:added.since,from:added.from,sent:sent?.[sport+'More']}:null,sent:sent?{...sent[sport],handle:sent.handle,judged:sent.judged}:null};
};
export const loadBookLag=()=>load('book-lag.json','nba');
export const loadNflBookLag=()=>Promise.all([load('nfl-book-lag.json','nfl'),get(dataURL('live/manifest.json'),null)]).then(([d,m])=>({...d,week:m?.nfl?.week}));
const pctx=x=>x==null?'—':(100*x).toFixed(1)+'%';
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const monthDay=d=>new Date(d+'T12:00:00Z').toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
const prop=f=>f.stat==='Anytime TD'?f.name+(f.side==='Over'?' anytime TD':' no TD'):f.name+' '+f.side+' '+f.line+' '+f.stat;
const signed=n=>(Number(n)>0?'+':'')+Number(n);
// Every play on today's games that will be graded: the plays the page logs and the alerts sent to Discord, each listed once.
const sameBet=f=>[normName(f.name),f.stat,f.side,Number(f.line),f.book].join('|');
const once=list=>{const seen=new Set();return list.filter(f=>{const k=sameBet(f);return !seen.has(k)&&seen.add(k);});};   // “20+” and “Over 19.5” can be logged apart
export function todayPlays(d){
  const all=new Map();
  for(const f of d.today||[])all.set(sameBet(f),{...f,result:f.void?'void':f.result==null?null:f.result?'won':'lost'});
  for(const f of d.alerts||[]){// An alert whose book is not known yet is matched by its price.
    const k=f.book?sameBet(f):[...all].find(([,s])=>Number(s.american)===Number(f.american)&&sameBet({...s,book:null})===sameBet(f))?.[0]??sameBet(f), site=all.get(k);all.set(k,{...site,...f,book:f.book??site?.book??null,gap:f.gap??site?.gap??null,label:f.label??site?.label??null,result:f.result??site?.result??null,sent:true});}
  const open=new Set([...d.open||[],...d.more?.open||[]].map(sameBet));
  return [...all.values()].map(f=>({...f,open:open.has(sameBet(f))})).sort((a,b)=>b.open-a.open||a.tip.localeCompare(b.tip)||a.name.localeCompare(b.name));
}
// The icons are for Discord only; the site uses color.
const labelText=k=>GRADES[k].label[0]+GRADES[k].label.slice(1).toLowerCase();
const labelBadge=k=>`<span class="badge match-${k}">${esc(labelText(k))}</span>`;
// How each Discord label has done, beside the same label worked out for past plays.
export function labelBox(l){
  if(!l?.rows)return '';
  const per=(won,needed,n)=>n?per100((won-needed)/n):'—', p=l.rows.find(r=>r.label==='perfect'), done=p.won+p.lost, enough=800;
  return box('Record by label',table(['Label','Sent','Record','Wins needed','Extra wins','Units','Past games','Extra wins in past games'],l.rows.map(r=>{const n=r.won+r.lost, t=r.test;
    return [labelBadge(r.label),r.sent,n?r.won+'-'+r.lost:'—',n?r.needed.toFixed(1):'—',per(r.won,r.needed,n),n?(r.units>=0?'+':'')+r.units.toFixed(1):'—',t?t.won+'-'+(t.n-t.won):'—',t?per(t.won,t.needed,t.n):'—'];}),{cls:'compact'})+
    `<p class="subtle">A label says whether the matchup and the player’s season agree with the bet. It does not mean a better chance to win: in past games the labels did not finish in order, and some Conflict and No season data picks did as well as matches. So a label is no reason to take or skip a pick. <strong>No label is proven yet.</strong> ${done.toLocaleString('en-US')} Perfect Match${done===1?'':'es'} graded so far. It takes about ${enough} to tell a real advantage from luck.</p>`+
    `<p class="tiny">Every alert sent to Discord counts once, at the price in the alert${l.since?', since '+esc(when(l.since))+' ET, when labels were first saved':''}. Wins needed is how many the prices needed to break even. Past games is a test on every play found ${esc(monthDay(l.test.from))} to ${esc(monthDay(l.test.through))}, with the label worked out afterward from what was known before each game. Those plays are not part of the record.</p>`);
}
// Both sides of one line can qualify at different times as the market moves. Holding both only pays the book's margin.
const bothSides=plays=>{const seen=new Map();for(const f of plays){const k=[f.name,f.stat,Number(f.line)].join('|');seen.set(k,(seen.get(k)||new Set()).add(f.side));}return f=>seen.get([f.name,f.stat,Number(f.line)].join('|')).size>1;};
export function todayBox(d,start='Tip',now=Date.now()){
  const plays=todayPlays(d), both=bothSides(plays), n=r=>plays.filter(f=>f.result===r).length, waiting=plays.filter(f=>!f.result).length, nfl=start!=='Tip';
  const said={won:badge('Hit','g'),lost:badge('Miss','r'),push:'Push',void:'No action'};
  return box(nfl?'Today’s picks and picks still to come':'Today’s picks',(plays.length?`<p><strong>${plays.length} pick${plays.length===1?'':'s'}</strong>: ${waiting} waiting, ${n('won')} hit, ${n('lost')} missed${n('push')+n('void')?`, ${n('push')+n('void')} push or no action`:''}.</p>`+
    table(['Bet','Result','Price','Label','Extra wins when found',start],plays.map(f=>[esc(betName({...f,player:f.name,market:f.stat}))+(both(f)&&!f.result?' '+badge('Both sides listed'):''),said[f.result]??(f.open?badge('Open now','g'):Date.parse(f.tip)>now?'Price gone':now-Date.parse(f.tip)<4*36e5?'Playing':'Not graded yet'),f.open&&f.book?slip(f,start):f.book?bookPrice(f.book,f.american):esc(signed(f.american)),labelBadge(GRADES[f.label]?f.label:'none'),f.gap==null?'—':per100(f.gap),esc(when(f.tip))]),{cls:'compact',cards:'TmPsSs'}):
    '<p class="subtle">No picks yet. They are added here as soon as they are found.</p>')+
    `<p class="tiny">${nfl?'Every alert sent to Discord for an NFL game that is today or still to come. “Open now” means the price was still there at the last check; those come first. The others show the price when found.':'Every play found for today’s games, including ones no longer open, at the price when it was found. “Open now” means the price was still there at the last check; those come first. Every pick has a label by the same rule. The ones sent to Discord keep the label from their alert. Several lines on one player count separately. “Both sides listed” means the Over and the Under each qualified at some point: do not take both.'} New picks and results are added about every 20 to 30 minutes.${nfl?'':' The list starts over at 6 AM ET, and graded picks move to the forward test below.'}</p>`);
}
// The bet types added on December 28. They keep their own record and are marked as unproven.
// The price with its book's logo. A tap opens the bet there. `start` is the word a page uses for the start of a game, so it also names the sport.
const slip=(f,start)=>bet({sport:start==='Tip'?'nba':'nfl',player:f.name,market:f.stat,side:f.side,line:f.line,tip:f.tip,game:f.matchup??f.game,book:f.book,price:f.american});
export function moreBox(m,start='Tip'){
  if(!m)return '';
  const said=f=>betName({player:f.name,market:f.stat,side:f.side,line:f.line,matchup:f.matchup}), b=m.backtest, r=m.record;
  const kinds=start==='Tip'?'Points+rebounds+assists, steals, blocks, double-doubles, triple-doubles, moneylines, spreads, totals, team totals, and first-half and first-quarter lines'
    :'2+ touchdowns, first touchdown, moneylines, spreads, totals, team totals, and first-half and first-quarter lines';
  const open=m.open?.length?table(['Bet','Extra wins','Price','Price needs','Kalshi’s chance','Game',start],m.open.map(f=>[esc(said(f))+(f.flags?.includes('questionable')?' '+badge('Questionable'):''),
    badge(per100(f.gap),f.gap>=.03-1e-9?'g':''),slip(f,start),pctx(f.price),pctx(f.kalshiMid),esc(gameName(f.matchup)),esc(when(f.tip))]),{cls:'compact',cards:'TSPmm-s'}):'<p class="subtle">None open at the last check.</p>';
  const test=table(['Bet type','Plays','Against the final price','Wins against what the price needed','Final price since '+monthDay(m.since)],b.types.map(t=>{const now=r.types.find(x=>x.stat===t.stat);
    return [esc(t.stat),t.n,t.clv==null?'—':per100(t.clv),t.outcome==null?'—':per100(t.outcome),now?.clv.n?per100(now.clv.mean)+' on '+now.clv.n+' plays':'—'];}),{cls:'compact'});
  return box('More bet types: still being tested',`<p class="callout"><strong>No profit shown yet.</strong> In a replay of ${b.games} past games, Kalshi’s final price said these bets should win ${moreTimes(b.all.clv)} than their prices needed (${luckNote(b.all.clvT)}). They actually won ${moreTimes(b.all.outcome)} than needed, which ${luck(b.all.outcomeT)}. Treat them as tips to check, not as proven bets.</p>`+
    `<p class="subtle">${kinds}. Same rule as above. Discord sends the ones with 3 or more extra wins per 100 bets, shown in green here.</p>`+open+
    `<p class="tiny">${m.checked?'Checked '+esc(when(m.checked))+' ET, about every 30 minutes. ':''}Confirm the line and price in the book before betting.</p>`+
    grid(3,[metric('Games replayed',m.games,'since '+monthDay(m.since)),metric('Against the final price',per100(r.all.clv.mean),r.all.clv.n+' plays · '+luckNote(r.all.clv.t)),metric('Wins against what the price needed',per100(r.all.outcome.mean),luckNote(r.all.outcome.t)+' · Discord-size plays: '+per100(r.alerts.outcome.mean))])+
    `<details><summary>How each bet type did in the replay</summary>${test}<p class="tiny">Many of these rest on only a few games, so differences between types are mostly luck.</p></details>`)+
    (m.sent?.sent?sentBox(m.sent,'New bet types sent to Discord'):'');
}
// The plays that were actually sent as alerts, settled by the odds provider from the official stats.
export function sentBox(sent,title='Alerts sent'){
  if(!sent?.sent)return '';
  const graded=sent.won+sent.lost;
  const badgeUrl=/^[a-z0-9_-]{3,40}$/i.test(sent.handle||'')?`<p><img src="https://api.prop-line.com/v1/records/${esc(sent.handle)}/badge.svg" alt="Verified record at PropLine" loading="lazy" height="28"></p>`:'';
  return box(title,grid(3,[metric('Alerts',sent.sent,'sent to Discord'),metric('Record',sent.won+'-'+sent.lost,graded?sent.needed!=null?'the prices needed '+sent.needed.toFixed(1)+' wins':(100*sent.won/graded).toFixed(1)+'% hit':'waiting for results'),
    metric('Units',(sent.units>=0?'+':'')+sent.units.toFixed(1),'one unit on each, at the price in the alert')])+badgeUrl+
    (sent.judged?.withLast>=20?`<p class="subtle">When NBA and NFL alerts were sent, Kalshi’s chance said they should win ${moreTimes(sent.judged.gapSent)} than the prices needed. At the last check while the alert was still being followed it said ${moreTimes(sent.judged.gapLast)} (${sent.judged.withLast} alerts).</p>`:'')+
    '<p class="tiny">Each alert is logged when it is sent and settled from the official stats. The hit rate means little without the prices; units include them.'+(sent.since?` Tracked since ${esc(when(sent.since))} ET, ${sent.nights} day${sent.nights===1?'':'s'} of results. Many alerts come from the same few games, so this is far too little to judge.`:'')+'</p>');
}

// The forward sentence is built from the live record, so it stays true as games are graded.
const explain=html=>'<details><summary>How this works and how it has done</summary>'+html+'</details>';
function forwardLine(r,d){
  const c=r?.clv;if(!c||c.games==null)return 'The forward test is collecting games.';
  const sig=c.t!=null&&c.t>=3;
  return `Forward test since ${d.since}: Kalshi’s final price says these bets should win ${moreTimes(c.mean)} than the prices needed, over ${c.games} game${c.games===1?'':'s'} (${sig?luckNote(c.t):'not proven yet'})${c.games<20?`; it needs 20 games, ${20-c.games} to go`:''}.`;
}
export function bookLagPage(d,now=Date.now()){
  const head='<h1>Book Lag</h1><p class="subtle">NBA props where DraftKings or Fanatics look too cheap next to Kalshi.</p>', how='<p class="subtle">NBA player props where DraftKings or Fanatics price a line too cheaply. Going by Kalshi’s chance for the same line, the bet should win at least 2 more times per 100 bets than the price needs. Prices are compared an hour or more before tip, while Kalshi’s market is tight (spread 4 cents or less). Kalshi is the sharper market: in GOING’s tests its prices predicted results better and books moved toward it, not the other way. So when a book is behind Kalshi, the book’s price tends to be the better bet.</p>';
  if(!d)return head+box('',`<p class="subtle">Book Lag is not available right now.</p>`);
  const b=d.backtest, r=d.record;
  const evidence='<p class="evidence-badge" data-level="2"><span class="badge">Evidence: beats the final price, profit not proven</span></p>'+explain(how+'<p class="tiny subtle">'+(r?.outcome?.mean!=null?'So far these bets have won '+moreTimes(r.outcome.mean)+' than their prices needed, which '+luck(r.outcome.t)+'. ':'No results yet. ')+forwardLine(r,d)+' Part of that is simply the cheap price that puts a bet on this page, so it overstates the real advantage. In the first test (Dec 10–18) the final price said '+moreTimes(b.draftkings.clv)+' at DraftKings and '+moreTimes(b.fanatics.clv)+' at Fanatics.</p>');
  const open=d.open||[];
  const openTable=open.length?table(['Prop','Extra wins','Price','Price needs','Kalshi’s chance','Flagged','Tip'],open.map(f=>[esc(prop(f)),badge(per100(f.gap),'g'),
    slip(f,'Tip'),pctx(f.price),pctx(f.kalshiMid),esc(when(f.flaggedAt)),esc(when(f.tip))]),{cls:'compact',cards:'TSPmmms'}):
    '<p class="subtle">No open flags right now. They appear an hour or more before tip when a book falls behind Kalshi; the board refreshes every 15 minutes, and a flag can disappear when the book moves.</p>';
  const rec=grid(4,[metric('Counted picks',r.takeable,`of ${r.flags??r.takeable} found: only ones still posted 15 minutes later · since ${d.since}`),
    metric('Against the final price',per100(r.clv.mean),r.clv.t==null?'graded after tip':luckNote(r.clv.t)+' · '+r.clv.games+' games'),
    metric('Wins against what the price needed',per100(r.outcome.mean),r.outcome.t==null?'graded after the game':luckNote(r.outcome.t)),
    metric('Verdict',r.clv.games>=20&&r.clv.t>=3&&r.clv.mean>0?'Beats the final price':r.clv.games>=20&&r.clv.mean<=0?'Not confirmed':'Collecting','needs 20+ games and a result very unlikely to be luck. Profit is a separate question')]);
  const books=d.books?table(['Book','Counted picks','Against the final price','Wins against what the price needed'],Object.entries(d.books).map(([b,x])=>[bookPrice(b)+' '+esc(b),x.takeable,x.clv.mean==null?'—':per100(x.clv.mean)+' · '+luckNote(x.clv.t),x.outcome.mean==null?'—':per100(x.outcome.mean)+' · '+luckNote(x.outcome.t)]),{cls:'compact'}):'';
  const past=f=>f.void?'No action':f.result==null?now-Date.parse(f.tip)<4*36e5?'Playing':'Not graded':f.result?badge('Hit','g'):badge('Miss','r');
  const rows=f=>[esc(betName({...f,player:f.name,market:f.stat})),Date.parse(f.tip)>now&&!f.void?slip(f,'Tip'):bookPrice(f.book,f.american),f.clv==null?'—':badge(per100(f.clv),f.clv>0?'g':'r'),past(f)];
  const days=d.days?.length?box('Past picks by day',d.days.map((x,i)=>{const list=once((d.recent||[]).filter(f=>f.date===x.date)), line=`${esc(monthDay(x.date))}: ${x.won}-${x.lost}, ${x.units>=0?'+':'−'}${Math.abs(x.units).toFixed(1)} units`;
    return list.length?`<details${i?'':' open'}><summary>${line} <small class="muted">prices needed ${x.needed} wins</small></summary>${table(['Bet','Price','Against the final price','Result'],list.map(rows),{cls:'compact',limit:40})}</details>`:`<p class="tiny">${line} (prices needed ${x.needed} wins)</p>`;}).join('')+
    '<p class="tiny">Every pick found, one unit each, at the price when it was found. This includes prices gone within 15 minutes, so it is not the forward test. A bet found both as 20+ and as Over 19.5 is listed once here and counted twice in the totals. “No action” means he did not play.</p>'):'';
  return head+evidence+todayBox(d)+box('Open flags',openTable+howToRead+'<p class="tiny">Take the book’s price only while it is still posted; confirm it in the book before betting. Books may limit accounts that keep beating their lines.</p>')+labelBox(d.labels)+moreBox(d.more)+
    days+box('Forward test',rec+books+'<p class="tiny">Every pick since Dec 19 comes from GOING’s price logs, graded against Kalshi’s last midpoint before tip and against the result. Several picks from one game share its luck, so the test for luck is done by game.</p>')+sentBox(d.sent);
}

// GOING LONG Book Lag. Data: data/nfl-book-lag.json (scripts/nfl-book-lag.mjs).
export function nflBookLagPage(d){
  const head='<h1>Book Lag</h1><p class="subtle">NFL props where DraftKings or Fanatics look too cheap next to Kalshi.</p>', how='<p class="subtle">NFL player props where DraftKings or Fanatics price a line too cheaply. Going by Kalshi’s chance for the same line, the bet should win 2 to 10 more times per 100 bets than the price needs. Prices are compared an hour or more before kickoff, while Kalshi’s market is tight (spread 4 cents or less). It is the same rule as NBA Book Lag.</p>';
  if(!d)return head+box('','<p class="subtle">Book Lag is not available right now.</p>');
  const b=d.backtest, r=d.record, n=r.clv.games||0;
  const evidence=`<p class="evidence-badge" data-level="1"><span class="badge">Evidence: promising, not confirmed</span></p>`+explain(how+`<p class="tiny subtle">Test on ${b.games} games, ${esc(monthDay(b.from))} to ${esc(monthDay(b.through))}: for plays still open after a minute, Kalshi’s final price said they should win ${moreTimes(b.clv)} than the prices needed (${luckNote(b.t)}). They actually won ${moreTimes(b.outcome)} than needed, which ${luck(b.outcomeT)}. That is one month of one season, and part of it is simply the cheap price that puts a play on this page.</p>`);
  const open=d.open||[];
  const openTable=open.length?table(['Prop','Extra wins','Price','Price needs','Kalshi’s chance','Game','Kickoff'],open.map(f=>[esc(prop(f))+(f.flags?.includes('questionable')?' '+badge('Questionable'):''),badge(per100(f.gap),'g'),
    slip(f,'Kickoff'),pctx(f.price),pctx(f.kalshiMid),esc(gameName(f.game,'nfl')),esc(when(f.tip))]),{cls:'compact',cards:'TSPmmss'}):
    '<p class="subtle">Nothing was open at the last check. That is normal: in the test about a third of the plays were gone within a minute.</p>';
  const rec=grid(4,[metric('Playable plays',r.takeable,'open a minute or more · games from '+monthDay(d.since)),
    metric('Against the final price',per100(r.clv.mean),r.clv.t==null?'graded after each game':luckNote(r.clv.t)+' · '+n+' games'),
    metric('Wins against what the price needed',per100(r.outcome.mean),r.outcome.t==null?'graded after each game':luckNote(r.outcome.t)),
    metric('Verdict',n>=20&&r.clv.t>=3&&r.clv.mean>0?'Beats the final price':n>=20&&r.clv.mean<=0?'Not confirmed':'Collecting','needs 20+ games and a result very unlikely to be luck. Profit is a separate question')]);
  const recent=(d.recent||[]).length?table(['Prop','Price','Open for','Against the final price','Result'],d.recent.slice(0,40).map(f=>[esc(prop(f)),bookPrice(f.book,f.american),
    f.openMin>=60?'60+ min':f.openMin+' min',f.clv==null?'—':badge(per100(f.clv),f.clv>0?'g':'r'),f.result==null?'—':f.result==='push'?'Push':f.result==='won'?'Hit':'Miss']),{cls:'compact'}):'';
  return head+restWarning(d.week)+evidence+todayBox(d,'Kickoff')+box('Open at the last check',openTable+howToRead+`<p class="tiny">Checked ${esc(when(d.updated))} ET. This page updates about every 20 minutes and these prices move faster than that, so confirm the price in the book. The alerts check every minute.</p>`)+labelBox(d.labels)+moreBox(d.more,'Kickoff')+
    box('Forward test',rec+recent+'<p class="tiny">After each game, the stored prices are replayed minute by minute with the rule above. A play counts as playable if it stayed open for at least one minute. The test for luck is done by game.</p>')+sentBox(d.sent)+
    box('What the test showed','<ul><li>Rushing yards, receptions and receiving yards did best against the final price. Passing yards and passing TDs barely beat it.</li><li>Anytime TD plays beat the final price but have won less often than their prices needed so far.</li><li>Expect many plays per game. They are not independent: one piece of news can move a whole team’s lines.</li></ul>');
}
