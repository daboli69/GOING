// Running record for the Jackpot's player side: GOING's modeled odds against the book's odds on graded legs, for
// studs, legs meeting the data criteria, and everyone else. Built at deploy time (scripts/jackpot-record.mjs) from
// the graded leg tracker and the daily archive of GOING's pregame projections (tracker/nba-opportunity-DATE.json).
import {lineProbabilities,opportunityMeans} from './nba-opportunity.mjs';
import {bookChance} from './market-chance.mjs';
import {criteria,statKey,studIds} from './nba-jackpot-players.mjs';

const ll=(p,y)=>{const q=Math.min(.999,Math.max(.001,p));return -(y?Math.log(q):Math.log(1-q));};
// Research baseline (research/jackpot-players/RESULTS.md): 16,423 Kalshi Overs, Dec 1-16 2026.
export const playersBaseline={legs:16423,period:'Dec 1-16, 2026',modelAloneVsPrice:.0094,blendVsPrice:-.0005,modelWeight:.16,
  studsHitVsPrice:1.009,criteriaHitVsPrice:1.006};

export function playersRecord(legs,statesByDate){
  const groups={studs:[],criteria:[],others:[]};
  for(const leg of legs){
    if(leg.side!=='Over'||!['won','lost'].includes(leg.result))continue;
    const state=statesByDate.get(leg.date), stat=statKey[leg.stat], player=state?.players?.[String(leg.player)];
    if(!player||!stat)continue;
    const p=lineProbabilities(stat,meansOf(player)[stat],leg.line,state.params);
    const book=bookChance(leg.price,leg.provider);
    if(!p||!Number.isFinite(book))continue;
    const y=leg.result==='won'?1:0, row={model:p.over,book,y};
    const stud=studIds(state).has(String(leg.player)), met=criteria(player,stat)?.met;
    (stud?groups.studs:met?groups.criteria:groups.others).push(row);
  }
  const sum=rows=>rows.length?{n:rows.length,hit:rows.reduce((a,r)=>a+r.y,0)/rows.length,
    model:{mean:rows.reduce((a,r)=>a+r.model,0)/rows.length,logLoss:rows.reduce((a,r)=>a+ll(r.model,r.y),0)/rows.length},
    book:{mean:rows.reduce((a,r)=>a+r.book,0)/rows.length,logLoss:rows.reduce((a,r)=>a+ll(r.book,r.y),0)/rows.length}}:{n:0};
  return {days:statesByDate.size,studs:sum(groups.studs),criteria:sum(groups.criteria),others:sum(groups.others)};
}
const meansOf=player=>opportunityMeans(player)||{};
