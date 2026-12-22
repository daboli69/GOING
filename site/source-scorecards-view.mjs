// Outside sources as market signals (research/source-signals): anonymized scorecards from data/source-scorecards.json,
// which the lab server publishes daily (going-labs server/source-signals/scorecards.py). Summary statistics only, never a pick.
import {box,card,table,cell,esc,grid,metric,badge,tools,toggles} from './ui.mjs';

const cents=x=>x==null?'—':(x>=0?'+':'')+(100*x).toFixed(1)+'¢';
const csText=c=>c?`<br><small>${cents(c[0])} to ${cents(c[1])}</small>`:'';
const heat=c=>c?(c[0]>0?'good heat':c[1]<0?'bad heat':''):'';
const share=x=>x==null?'—':(100*x).toFixed(0)+'%';
const clv=(s,k)=>{const v=s?.[k];if(!v||v.mean==null)return '—';return cell(cents(v.mean)+csText(v.cs)+`<br><small>${v.n} posts</small>`,heat(v.cs));};
const verdictClass=l=>/following/.test(l)?'good':/fading/.test(l)?'bad':/filter/.test(l)?'warn':'';
const settledText=r=>!r.settled?'—':`${share(r.hit_rate)} hit<br><small>${r.hits} of ${r.settled} · market said ${share(r.market_chance)}</small>`;

export function marketRows(markets){
  return markets.map(r=>[esc(r.market),r.captured,
    r.on_kalshi?(r.graded?r.graded:'<small>waiting</small>'):'<small>no Kalshi market</small>',
    settledText(r),r.follow_5==null?'—':cents(r.follow_5)+`<br><small>${r.follow_5_n} pick${r.follow_5_n===1?"":"s"}</small>`]);
}

export function scorecardsSection(sc,pick='All sources'){
  if(!sc)return box('Outside sources as market signals','<p>The first scorecards appear after the lab server’s next daily grading run.</p>');
  const t=sc.totals, names=sc.sources.map(s=>s.name), chosen=sc.sources.find(s=>s.name===pick);
  const markets=chosen?chosen.markets:sc.markets;
  const sourceRows=sc.sources.map(s=>[`<strong>${esc(s.name)}</strong><br><small>${esc(s.kind)}</small>`,badge(s.label,verdictClass(s.label)),
    `${s.captured}<br><small>${s.graded} graded · ${s.settled} settled</small>`,clv(s,'follow_1'),clv(s,'follow_5'),clv(s,'follow_15'),clv(s,'fade_5'),
    s.placebo_follow_5?cents(s.placebo_follow_5.mean)+`<br><small>95th pct ${cents(s.placebo_follow_5.p95)}</small>`:'—',
    s.calibration?`log loss ${s.calibration.source_log_loss}<br><small>market ${s.calibration.market_log_loss} · ${s.calibration.n} settled</small>`:'—']);
  const skipped=Object.entries(sc.not_graded||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${esc(k)} ${v}`).join(' · ');
  return box('Outside sources as market signals',
    `<p class="lede">GOING captures picks from ${t.sources} outside sources, here called ${esc(names.length>1?names[0]+' to '+names.at(-1).replace('Source ',''):names[0]||'Source A')}, and tests each one against Kalshi’s price. Does the price move their way after they post? Could a follower still profit after a 1, 5 or 15 minute delay? The picks themselves are never shown here, only how they graded.</p>`+
    grid(5,[metric('Sources',t.sources),metric('Picks captured',t.picks,`${t.posts} posts`),metric('On a Kalshi market',t.on_kalshi,'the rest cannot be graded'),
      metric('Graded',t.graded,'priced at Kalshi around the post'),metric('Settled',t.settled,t.settled?`${share(t.hit_rate)} hit · market said ${share(t.market_chance)}`:'waiting for games')])+
    card('By market',tools(toggles(['All sources',...names],'scSource'))+
      table(['Market','Picks','Graded','Settled','Follow at 5 min'],marketRows(markets))+
      '<p class="tiny">Follow at 5 min: cents per contract for someone who copies the pick 5 minutes after it posts, buying at Kalshi’s ask and paying the taker fee, valued at Kalshi’s last price before the start. Hit rate is beside the market’s own chance at the post, so a source that picks favorites does not look skilled for it.</p>')+
    card('Scorecards',table(['Source','Verdict','Picks','Follow 1 min','Follow 5 min','Follow 15 min','Fade 5 min','Placebo 5 min','Stated chances'],sourceRows)+
      `<p class="tiny">Verdicts follow pre-registered rules (<a href="${esc(sc.method)}" target="_blank" rel="noopener">method</a>): worth following, worth fading, useful only as a filter, noise, or not decidable yet. Ranges are always-valid 95% intervals, shown from 50 posts, so checking daily does not inflate false alarms. Placebo: the same contracts bought at random times away from any post, as a baseline. Not graded: ${skipped||'none'}. Updated ${esc(new Date(sc.generated).toLocaleString())}.</p>`));
}
