// Data check: what the player's whole season and tonight's matchup say about a leg, next to what the price says.
//
// The market price is the chance GOING uses. The data check does not move that chance; it is a second opinion shown beside it, and an
// optional filter, because a price gap with nothing behind it is a reason to look twice. Evidence (research/parlay-v2/RESULTS.md, 135,000
// graded legs): season hit rate, last 10, venue, average-vs-line, pace, total and defense vs position add no accuracy beyond Kalshi's
// midpoint (all |t| < 1.3), and when the season hit rate sits far from the market the market was the better guide, so a "Conflicts"
// verdict is a flag to read, not a prediction that the leg loses. The forward log scores each verdict against its own market chance.
//
// Rules are fixed here and were set before the forward test, not tuned to it.
import {normName} from './quote-core.mjs';

export const RULES={minGames:15,supportRate:.55,conflictRate:.40,wrongSideRate:.50,recentFloor:.45,recentMin:8};
export const dataKey=(name,stat,line,side)=>[normName(name),stat,Number(line),side].join('|');

// Tracker rows (site/data/tracker/parlay-legs-*) carry form, context and averages per player, stat, line and side.
export function indexRows(rows){
  const m=new Map();
  for(const r of rows||[]){
    if(!r?.form?.season?.n||r.avg==null)continue;
    const k=dataKey(r.name,r.stat,r.line,r.side), cur=m.get(k);
    if(!cur||String(r.capturedAt)>String(cur.capturedAt))m.set(k,r);
  }
  return m;
}
export function checkNotes(c,q){
  if(!c||c.verdict==='No data')return ['No season record for this line.'];
  const over=q.side==='Over', pc=x=>Math.round(x*100)+'%', m=c.margin;
  const out=[`Cleared this line in ${c.season.hits} of ${c.season.n} games (${pc(c.season.rate)}).`,
    `Season average ${c.avg.toFixed(1)} vs line ${q.line} (${m>=0?'+':''}${m.toFixed(1)} toward the ${q.side}).`];
  if(c.last10!=null)out.push(`Last 10: ${pc(c.last10)}.`);
  if(c.venue!=null)out.push(`This venue: ${pc(c.venue.rate)} in ${c.venue.n} games.`);
  if(c.defense?.rank)out.push(`${c.opp||'Opponent'} ranks ${c.defense.rank}/${c.defense.total} against ${c.position||'this position'} (1 allows least).`);
  if(c.pace)out.push(`Projected pace ${c.pace.toFixed(1)}${c.total?`, game total ${c.total}`:''}.`);
  if(c.absences?.length)out.push('Teammates out: '+c.absences.join(', ')+'.');
  return out;
}
export function dataCheck(row,{rules=RULES}={}){
  if(!row)return {verdict:'No data'};
  const f=row.form||{}, s=f.season, l10=f.last10, v=f.venue, c=row.context||{};
  if(!s||s.n<rules.minGames)return {verdict:'No data'};
  const over=row.side==='Over', margin=over?row.avg-row.line:row.line-row.avg;
  const recent=l10?.n>=rules.recentMin?l10.rate:null;
  let verdict='Neutral';
  if(s.rate>=rules.supportRate&&margin>0&&(recent==null||recent>=rules.recentFloor))verdict='Supports';
  else if(s.rate<rules.conflictRate||(margin<0&&s.rate<rules.wrongSideRate))verdict='Conflicts';
  return {verdict,season:{hits:s.hits,n:s.n,rate:s.rate},last10:recent,venue:v?.n>=5?{rate:v.rate,n:v.n}:null,avg:row.avg,margin,opp:row.opp||null,position:c.position||null,
    defense:c.posRank?.rank?{rank:c.posRank.rank,total:c.posRank.total}:null,pace:c.pace??null,total:c.total??null,absences:(c.absences||[]).map(a=>a.name)};
}
// Attach a check to each validated quote. A quote with no tracked row keeps verdict 'No data'.
export function withChecks(quotes,index,opts){
  return quotes.map(q=>({...q,check:dataCheck(index.get(dataKey(q.player,q.market,q.line,q.side)),opts)}));
}
