// GOING UP Book Lag: sportsbook NBA props priced below Kalshi's fair chance for the same line (research/edge-v3).
// The one edge in GOING's research that passed its pre-registered test. Data: data/book-lag.json (scripts/book-lag.mjs).
import {restWarning} from './season.mjs';
import {betName} from './book-lag-names.mjs';
import {get,dataURL,box,grid,metric,table,badge,esc} from './ui.mjs';

const load=async(file,sport)=>{
  const [d,sent,added]=await Promise.all([get(dataURL(file)),get(dataURL('alert-record.json'),null),get(dataURL('book-lag-more.json'),null)]);
  if(!d?.updated)throw new Error('Book Lag feed unavailable');
  return {...d,more:added?.[sport]?{...added[sport],since:added.since,from:added.from,sent:sent?.[sport+'More']}:null,sent:sent?{...sent[sport],handle:sent.handle,judged:sent.judged}:null};
};
export const loadBookLag=()=>load('book-lag.json','nba');
export const loadNflBookLag=()=>Promise.all([load('nfl-book-lag.json','nfl'),get(dataURL('live/manifest.json'),null)]).then(([d,m])=>({...d,week:m?.nfl?.week}));
const pts=x=>x==null?'—':(x>=0?'+':'')+(100*x).toFixed(1)+' pts';
const pctx=x=>x==null?'—':(100*x).toFixed(1)+'%';
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const monthDay=d=>new Date(d+'T12:00:00Z').toLocaleString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});
const prop=f=>f.stat==='Anytime TD'?f.name+(f.side==='Over'?' anytime TD':' no TD'):f.name+' '+f.side+' '+f.line+' '+f.stat;
const signed=n=>(Number(n)>0?'+':'')+Number(n);
// The bet types added on December 28. They keep their own record and are marked as unproven.
export function moreBox(m,start='Tip'){
  if(!m)return '';
  const bet=f=>betName({player:f.name,market:f.stat,side:f.side,line:f.line,matchup:f.matchup}), b=m.backtest, r=m.record;
  const value=x=>x.mean==null?'—':pts(x.mean)+(x.t==null?'':' (t '+x.t.toFixed(1)+')');
  const kinds=start==='Tip'?'Points+rebounds+assists, steals, blocks, double-doubles, triple-doubles, moneylines, spreads, totals, team totals, and first-half and first-quarter lines'
    :'2+ touchdowns, first touchdown, moneylines, spreads, totals, team totals, and first-half and first-quarter lines';
  const open=m.open?.length?table(['Bet','Gap','Price','Book','Kalshi fair','Game',start],m.open.map(f=>[esc(bet(f))+(f.flags?.includes('questionable')?' '+badge('Questionable'):''),
    badge(pts(f.gap),f.gap>=.03-1e-9?'g':''),esc(signed(f.american)),esc(f.book),pctx(f.kalshiMid),esc(f.matchup),esc(when(f.tip))]),{cls:'compact'}):'<p class="subtle">None open at the last check.</p>';
  const test=table(['Bet type','Plays','Closing value','Result minus price','Since '+monthDay(m.since)],b.types.map(t=>{const now=r.types.find(x=>x.stat===t.stat);
    return [esc(t.stat),t.n,t.clv==null?'—':pts(t.clv)+(t.clvT==null?'':' (t '+t.clvT+')'),t.outcome==null?'—':pts(t.outcome),now?.clv.n?value(now.clv)+' on '+now.clv.n:'—'];}),{cls:'compact'});
  return box('More bet types: still being tested',`<p class="callout"><strong>No profit shown yet.</strong> In a replay of ${b.games} past games, these plays gained ${pts(b.all.clv)} on Kalshi’s closing price (t ${b.all.clvT}), but their results were ${pts(b.all.outcome)} against the price they paid. Treat them as tips to check, not as proven bets.</p>`+
    `<p class="subtle">${kinds}. Same rule as above. Discord sends the ones with a gap of 3 points or more, shown in green here, marked 🆕.</p>`+open+
    `<p class="tiny">${m.checked?'Checked '+esc(when(m.checked))+' ET, about every 30 minutes. ':''}Confirm the line and price in the book before betting.</p>`+
    grid(3,[metric('Games replayed',m.games,'since '+monthDay(m.since)),metric('Closing value',value(r.all.clv),r.all.clv.n+' plays'),metric('Result minus price',value(r.all.outcome),'3+ point gaps: '+value(r.alerts.outcome))])+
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
    (sent.judged?.withLast>=20?`<p class="subtle">NBA and NFL alerts were sent ${pts(sent.judged.gapSent)} better than Kalshi’s chance. At the last check before the game the same price was ${pts(sent.judged.gapLast)} better (${sent.judged.withLast} alerts).</p>`:'')+
    '<p class="tiny">Each alert is logged when it is sent and settled from the official stats. The hit rate means little without the prices; units include them.'+(sent.since?` Tracked since ${esc(when(sent.since))} ET, ${sent.nights} day${sent.nights===1?'':'s'} of results. Many alerts come from the same few games, so this is far too little to judge.`:'')+'</p>');
}

// The forward sentence is built from the live record, so it stays true as games are graded.
function forwardLine(r,d){
  const c=r?.clv;if(!c||c.games==null)return 'The forward test is collecting games.';
  const sig=c.t!=null&&c.t>=3;
  return `Forward test since ${d.since}: closing value ${c.mean>=0?'+':''}${(100*c.mean).toFixed(1)} pts over ${c.games} game${c.games===1?'':'s'}${c.t!=null?` (t ${c.t.toFixed(1)}${sig?', significant':', not yet significant'})`:''}; it needs 20 games, ${Math.max(0,20-c.games)} to go.`;
}
export function bookLagPage(d){
  const head='<h1>Book Lag</h1><p class="subtle">NBA player props where DraftKings or Fanatics price a line at least 2 points of chance below Kalshi’s fair midpoint for the same line, an hour or more before tip, while Kalshi’s market is tight (spread 4 cents or less). Kalshi is the sharper market: in GOING’s tests its prices predicted results better and books moved toward it, not the other way. So when a book sits below Kalshi, the book’s price tends to be the better bet.</p>';
  if(!d)return head+box('',`<p class="subtle">Book Lag is not available right now.</p>`);
  const b=d.backtest, r=d.record;
  const evidence='<p class="evidence-badge" data-level="2"><span class="badge">Evidence 2 of 4: Profit record</span> <span class="tiny subtle">'+(r?.outcome?.mean!=null?'Results minus price '+pts(r.outcome.mean)+(r.outcome.t!=null?' (t '+r.outcome.t.toFixed(1)+')':'')+' in the forward test; level 3 needs t 3. ':'No graded forward results yet; level 3 needs results above the price at t 3. ')+'Backtest closing value +'+(100*b.draftkings.clv).toFixed(1)+' pts at DraftKings (t '+b.draftkings.t.toFixed(1)+', '+b.draftkings.games+' games) and +'+(100*b.fanatics.clv).toFixed(1)+' at Fanatics (t '+b.fanatics.t.toFixed(1)+'), Dec 10–18, prices still posted 15 minutes later; held-out Dec 16–18: +'+(100*b.holdout.clv).toFixed(1)+' pts, t '+b.holdout.t.toFixed(1)+'. '+forwardLine(r,d)+' Part of that closing value is the price gap that triggers a flag, so it overstates the edge.</span></p>';
  const open=d.open||[];
  const openTable=open.length?table(['Prop','Gap','Price','Book','Book’s chance','Kalshi fair','Flagged','Tip'],open.map(f=>[esc(prop(f)),badge(pts(f.gap),'g'),
    esc(signed(f.american)),esc(f.book),pctx(f.price),pctx(f.kalshiMid),esc(when(f.flaggedAt)),esc(when(f.tip))]),{cls:'compact'}):
    '<p class="subtle">No open flags right now. They appear an hour or more before tip when a book falls behind Kalshi; the board refreshes every 15 minutes, and a flag can disappear when the book moves.</p>';
  const rec=grid(4,[metric('Forward flags',r.takeable,'still posted 15 minutes later · since '+d.since),
    metric('Closing value',pts(r.clv.mean),r.clv.t==null?'graded after tip':'t '+r.clv.t.toFixed(1)+' over '+r.clv.games+' games'),
    metric('Outcome minus price',pts(r.outcome.mean),r.outcome.t==null?'graded after the game':'t '+r.outcome.t.toFixed(1)),
    metric('Verdict',r.clv.games>=20&&r.clv.t>=3&&r.clv.mean>0?'Closing value confirmed':r.clv.games>=20&&r.clv.mean<=0?'Not confirmed':'Collecting','closing value at t 3+ over 20+ games. Profit is a separate question')]);
  const recent=(d.recent||[]).length?table(['Prop','Book','Price','Kalshi close','Closing value','Result'],d.recent.slice(0,40).map(f=>[esc(prop(f)),esc(f.book),esc(signed(f.american)),
    pctx(f.close),f.clv==null?'—':badge(pts(f.clv),f.clv>0?'g':'r'),f.result==null?'pending':f.result?'Hit':'Miss']),{cls:'compact'}):'';
  return head+evidence+box('Open flags',openTable+'<p class="tiny">Take the book’s price only while it is still posted; confirm it in the book before betting. Books may limit accounts that keep beating their lines.</p>')+moreBox(d.more)+
    box('Forward test',rec+recent+'<p class="tiny">Every flag since Dec 19 is recorded from GOING’s price logs the moment it appears, graded against Kalshi’s last midpoint before tip and against the result. Each game counts once.</p>')+sentBox(d.sent);
}

// GOING LONG Book Lag. Data: data/nfl-book-lag.json (scripts/nfl-book-lag.mjs).
export function nflBookLagPage(d){
  const head='<h1>Book Lag</h1><p class="subtle">NFL player props where DraftKings or Fanatics price a line 2 to 10 points of chance below Kalshi’s midpoint for the same line, an hour or more before kickoff, while Kalshi’s market is tight (spread 4 cents or less). It is the same rule as NBA Book Lag.</p>';
  if(!d)return head+box('','<p class="subtle">Book Lag is not available right now.</p>');
  const b=d.backtest, r=d.record, n=r.clv.games||0;
  const evidence=`<p class="evidence-badge" data-level="1"><span class="badge">Evidence: promising, not confirmed</span> <span class="tiny subtle">Test on ${b.games} games, ${esc(monthDay(b.from))} to ${esc(monthDay(b.through))}: plays still open after a minute gained ${pts(b.clv)} on the closing price (t ${b.t.toFixed(1)}) and beat their price by ${pts(b.outcome)} (t ${b.outcomeT.toFixed(1)}). Props picked with no gap lost ${pts(Math.abs(b.random)).slice(1)} to the close. That is one month of one season, and part of the closing value is the gap that triggers a play.</span></p>`;
  const open=d.open||[];
  const openTable=open.length?table(['Prop','Gap','Price','Book','Kalshi fair','Game','Kickoff'],open.map(f=>[esc(prop(f))+(f.flags?.includes('questionable')?' '+badge('Questionable'):''),badge(pts(f.gap),'g'),
    esc(signed(f.american)),esc(f.book),pctx(f.kalshiMid),esc(f.game),esc(when(f.tip))]),{cls:'compact'}):
    '<p class="subtle">Nothing was open at the last check. That is normal: in the test about a third of the plays were gone within a minute.</p>';
  const rec=grid(4,[metric('Playable plays',r.takeable,'open a minute or more · games from '+monthDay(d.since)),
    metric('Closing value',pts(r.clv.mean),r.clv.t==null?'graded after each game':'t '+r.clv.t.toFixed(1)+' over '+n+' games'),
    metric('Result minus price',pts(r.outcome.mean),r.outcome.t==null?'graded after each game':'t '+r.outcome.t.toFixed(1)),
    metric('Verdict',n>=20&&r.clv.t>=3&&r.clv.mean>0?'Closing value confirmed':n>=20&&r.clv.mean<=0?'Not confirmed':'Collecting','closing value at t 3+ over 20+ games. Profit is a separate question')]);
  const recent=(d.recent||[]).length?table(['Prop','Book','Price','Open for','Closing value','Result'],d.recent.slice(0,40).map(f=>[esc(prop(f)),esc(f.book),esc(signed(f.american)),
    f.openMin>=60?'60+ min':f.openMin+' min',f.clv==null?'—':badge(pts(f.clv),f.clv>0?'g':'r'),f.result==null?'—':f.result==='push'?'Push':f.result==='won'?'Hit':'Miss']),{cls:'compact'}):'';
  return head+restWarning(d.week)+evidence+box('Open at the last check',openTable+`<p class="tiny">Checked ${esc(when(d.updated))} ET. This page updates about every 20 minutes and these prices move faster than that, so confirm the price in the book. The alerts check every minute.</p>`)+moreBox(d.more,'Kickoff')+
    box('Forward test',rec+recent+'<p class="tiny">After each game, the stored prices are replayed minute by minute with the rule above. A play counts as playable if it stayed open for at least one minute. Each game counts once in t.</p>')+sentBox(d.sent)+
    box('What the test showed','<ul><li>Rushing yards, receptions and receiving yards carried the closing value. Passing yards and passing TDs showed almost none.</li><li>Anytime TD plays gained on the close but lost against their price so far.</li><li>Expect many plays per game. They are not independent: one piece of news can move a whole team’s lines.</li></ul>');
}
