// GOING UP Book Lag: sportsbook NBA props priced below Kalshi's fair chance for the same line (research/edge-v3).
// The one edge in GOING's research that passed its pre-registered test. Data: data/book-lag.json (scripts/book-lag.mjs).
import {get,dataURL,box,grid,metric,table,badge,esc} from './ui.mjs';

export async function loadBookLag(){
  const d=await get(dataURL('book-lag.json'));
  if(!d?.updated)throw new Error('Book Lag feed unavailable');
  return d;
}
const pts=x=>x==null?'—':(x>=0?'+':'')+(100*x).toFixed(1)+' pts';
const pctx=x=>x==null?'—':(100*x).toFixed(1)+'%';
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
const prop=f=>f.name+' '+f.side+' '+f.line+' '+f.stat;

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
    esc(String(f.american)),esc(f.book),pctx(f.price),pctx(f.kalshiMid),esc(when(f.flaggedAt)),esc(when(f.tip))]),{cls:'compact'}):
    '<p class="subtle">No open flags right now. They appear an hour or more before tip when a book falls behind Kalshi; the board refreshes every 15 minutes, and a flag can disappear when the book moves.</p>';
  const rec=grid(4,[metric('Forward flags',r.takeable,'still posted 15 minutes later · since '+d.since),
    metric('Closing value',pts(r.clv.mean),r.clv.t==null?'graded after tip':'t '+r.clv.t.toFixed(1)+' over '+r.clv.games+' games'),
    metric('Outcome minus price',pts(r.outcome.mean),r.outcome.t==null?'graded after the game':'t '+r.outcome.t.toFixed(1)),
    metric('Verdict',r.clv.games>=20&&r.clv.t>=3&&r.clv.mean>0?'Confirmed':r.clv.games>=20&&r.clv.mean<=0?'Not confirmed':'Collecting','closing value at t 3+ over 20+ games')]);
  const recent=(d.recent||[]).length?table(['Prop','Book','Price','Kalshi close','Closing value','Result'],d.recent.slice(0,40).map(f=>[esc(prop(f)),esc(f.book),esc(String(f.american)),
    pctx(f.close),f.clv==null?'—':badge(pts(f.clv),f.clv>0?'g':'r'),f.result==null?'pending':f.result?'Hit':'Miss']),{cls:'compact'}):'';
  return head+evidence+box('Open flags',openTable+'<p class="tiny">Take the book’s price only while it is still posted; confirm it in the book before betting. Books may limit accounts that keep beating their lines.</p>')+
    box('Forward test',rec+recent+'<p class="tiny">Every flag since Dec 19 is recorded from GOING’s price logs the moment it appears, graded against Kalshi’s last midpoint before tip and against the result. Each game counts once.</p>');
}
