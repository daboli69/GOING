// GOING UP Research Log: every idea tested against the market, what happened, and the forward tests still running.
// Findings marked "Before" come from the 2026-11-13 to 2026-12-08 tracker sample. Forward numbers count only games
// on or after the day each rule was written down (lab.forwardStart) and are rebuilt every deploy.
import {esc,dateLabel} from './ui.mjs';

const pct=(x,d=1)=>x==null?'—':(x>0?'+':'')+(x*100).toFixed(d)+'%';
const plain=(x,d=1)=>x==null?'—':(x*100).toFixed(d)+'%';
const count=n=>n==null?'—':Number(n).toLocaleString('en-US');
const roi=s=>!s?.n?'<span class="ledger-empty">No games yet</span>':`${pct(s.roi)} <span class="ledger-team">±${plain(s.se)} · ${count(s.n)} bets</span>`;
const verdict=v=>`<span class="ledger-verdict ${v==='Kept'?'pass':v==='Rejected'?'fail':'open'}">${esc(v)}</span>`;

// The record of ideas tested before this log existed. Numbers are fixed: they describe the sample they were
// measured on, and the forward tests below decide what happens next.
const findings=[
  ['Kept','Prices beat hit rates',
    'On about 45,000 graded NBA legs, a leg’s own price, less a 5% margin, predicted results better than any hit-rate model. Blending the two did not help on later dates. Every chance on GOING UP now starts from the price.'],
  ['Kept','Fair price at any line from the Kalshi ladder',
    'Kalshi’s two-sided prices were close to perfectly calibrated on 68,874 legs. Interpolating between quoted lines on the log-odds scale predicted hidden lines better than a straight-line fit. This powers the Same-Game Pricer.'],
  ['Kept','A small longshot correction',
    'Longshots hit a little less often than fair and favorites a little more (6.5% fair vs 5.6% actual under 10%). Stretching log-odds by 5%, fitted on the first half of the sample, improved the second half.'],
  ['Kept','Same-game correlation',
    'One player’s points and threes move together (+0.70), points and rebounds less so (+0.24). Teammates split the scoring (−0.08); opponents are close to unrelated. Correlated pricing beat treating legs as unrelated for every same-player stat pair on games it was not fitted on.'],
  ['Rejected','Defense against player type',
    'On 40,228 legs, matchups that favored the bet returned −5.4% ±1.5 and matchups against it −2.7% ±1.5. The market already prices matchups.'],
  ['Rejected','Lines out of step with their own ladder',
    'Kalshi lines priced away from the rest of their ladder did not beat their price in either half of the sample.'],
  ['Rejected','Price momentum',
    'Legs whose price moved toward the bet before tip-off did no better against the final price than legs that held still.'],
  ['Rejected','A proven edge in the Suggested Parlays price range',
    'Legs priced −190 to −700 looked like the best range at first. Over the first 7,139 graded DraftKings legs (through mid-December) they returned −4.5% (95% range −6.1% to −2.8%), about what the bookmaker’s margin takes. Tickets still fill from that range because those legs hit more often, not because they pay.'],
  ['Kept','Book Lag: books slow to follow Kalshi',
    'Fanatics and DraftKings prices at least 2 wins per 100 bets below Kalshi’s chance beat the final price in the test and in the forward test since December 19. That shows better prices. A profit is not proven. The Book Lag page keeps the current numbers.'],
  ['Rejected','Adding GOING’s models to the market’s game price',
    'Mixing the six-model forecast into the market’s price did not make it more accurate, so the best estimate on the game pages uses the market alone.'],
  ['Testing','Match and conflict labels',
    'Labels compare a Book Lag pick with the player’s season and the opponent. In past games they did not finish in order: Conflict did better than Mixed. No reason to take or skip a pick because of its label.'],
  ['Testing','Live targets',
    'NBA Live marks a player when his live price looks too low by GOING’s projection and Kalshi agrees. The rule was written down on December 28 before any result, and NBA Live shows its record.'],
  ['Testing','DraftKings slow to follow Kalshi',
    'At first, DraftKings prices that Kalshi rated 3+ extra wins per 100 returned +12% on 694 bets. Using only Kalshi prices that existed at the moment of the DraftKings price, the gap disappeared (−5.3% ±3.8): the first result had leaked later news. Every tracked price change is now saved, and the test below repeats this honestly.'],
  ['Testing','Player-type longshots',
    'Over legs priced under 35% lost heavily on 3-point and transition wings, movement shooters and drivers (types G, C, I) in both halves of the sample, and held up on mid-range scorers and rim-running bigs (F, L). Twelve types were tested, so this could be luck. The test below counts only games from the day it was written down.']
];

export function labPage(lab){
  const rows=findings.map(([v,title,text])=>`<tr><td>${verdict(v)}</td><td><b>${esc(title)}</b><br><span class="ledger-note">${esc(text)}</span></td></tr>`).join('');
  const since=lab?.forwardStart?dateLabel(lab.forwardStart):'the start date';
  const forward=!lab?'<p class="ledger-empty">The nightly measurements have not loaded. They rebuild with each deploy.</p>':
    `<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Forward test</th><th class="num">Before ${esc(since)}</th><th class="num">Since ${esc(since)}</th></tr></thead><tbody>`+
    `<tr><td><b>Avoid</b> longshot Overs on types G, C and I</td><td class="num">${roi(lab.types?.avoid?.before)}</td><td class="num">${roi(lab.types?.avoid?.forward)}</td></tr>`+
    `<tr><td><b>Hold</b> longshot Overs on types F and L</td><td class="num">${roi(lab.types?.hold?.before)}</td><td class="num">${roi(lab.types?.hold?.forward)}</td></tr>`+
    `<tr><td><b>DraftKings 3+ extra wins per 100 than the Kalshi ladder at the same minute</b></td><td class="num">−5.3% <span class="ledger-team">±3.8 · 665 bets</span></td><td class="num">${roi(lab.lag)}</td></tr>`+
    `<tr><td><b>Correlated vs unrelated pricing</b>, same-player pairs (log loss, lower is better)</td><td class="num">0.387 vs 0.405 <span class="ledger-team">points and threes</span></td>`+
    `<td class="num">${lab.pairs?.forward?.n?`${lab.pairs.forward.copula.toFixed(4)} vs ${lab.pairs.forward.independent.toFixed(4)} <span class="ledger-team">${count(lab.pairs.forward.n)} combinations</span>`:'<span class="ledger-empty">No games yet</span>'}</td></tr>`+
    `</tbody></table></div><p class="ledger-note">ROI is the average return per $1 bet at the price taken. The ± figure is one standard error: a result smaller than about twice it could be luck. A rule passes only if it holds up in the forward column.</p>`;
  const cal=lab?.calibration?.length?`<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Kalshi fair chance</th><th class="num">Legs</th><th class="num">Fair</th><th class="num">Actual</th><th class="num">Gap (points)</th></tr></thead><tbody>`+
    lab.calibration.map(b=>`<tr><td>${plain(b.lo,0)} to ${plain(b.hi,0)}</td><td class="num">${count(b.n)}</td><td class="num">${plain(b.fair)}</td><td class="num">${plain(b.hit)}</td><td class="num">${pct(b.hit-b.fair)}</td></tr>`).join('')+
    '</tbody></table></div>':'';
  const pairs=lab?.correlations?.['same player']?Object.entries(lab.correlations['same player']).sort((a,b)=>b[1].r-a[1].r)
    .map(([pair,{n,r}])=>`<tr><td>${esc(pair.replace('+',' and '))}</td><td class="num">${r>0?'+':''}${r.toFixed(2)}</td><td class="num">${count(n)}</td></tr>`).join(''):'';
  const sample=lab?.sample?`${count(lab.calibration.reduce((n,b)=>n+b.n,0)/2)} lines, each counted as an Over and an Under, ${dateLabel(lab.sample.from)} to ${dateLabel(lab.sample.through)}. Rebuilt ${new Date(lab.updated).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})} ET.`:'';
  return `<h1>Research Log</h1><p class="subtle">NBA ideas GOING tested against the betting market, including the ones that failed. An idea is kept only if it beats the market’s own price on games it was not fitted on.</p><div class="ledger">`+
    `<section class="ledger-section"><h2>The record</h2><div class="ledger-scroll"><table class="ledger-table"><tbody>${rows}</tbody></table></div></section>`+
    `<section class="ledger-section"><h2>Forward tests</h2>${forward}</section>`+
    (cal?`<section class="ledger-section"><h2>Is the market’s price honest?</h2><p class="ledger-note">Kalshi’s two-sided fair chance against what happened. ${esc(sample)}</p>${cal}</section>`:'')+
    (pairs?`<section class="ledger-section"><h2>How one player’s stats move together</h2><p class="ledger-note">Correlation of each result against that player’s own ladder. The Same-Game Pricer uses these, refreshed nightly.</p>`+
      `<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Stats</th><th class="num">Correlation</th><th class="num">Games</th></tr></thead><tbody>${pairs}</tbody></table></div></section>`:'')+
    `</div>`;
}
