// Price-based hit chance for jackpot legs. Margins were fit on graded GOING legs from earlier dates
// (Kalshi and DraftKings NBA props; Kalshi Anytime TD) and checked on later ones.
import {implied} from './math.mjs';

// What the price itself says a leg's chance is: no-vig when both sides are quoted, otherwise the quoted side less the
// measured margin. A hit-rate estimate above this has scored worse than the price (audit, December 2026: legs rated 20 or
// more points above their price claimed 52% and hit 19%), so ticket chances are capped here.
export function legFair({price,other=null,provider,sport='nba'}){
  const p=implied(price), q=implied(other);
  if(!(p>0&&p<1))return null;
  if(q>0&&q<1&&p+q>=.98)return p/(p+q);
  return (sport==='nba'?bookChance(price,provider):null)??marketChance(price,marketMargin[sport]??marketMargin.nfl);
}
// The bookmaker's margin on a two-sided quote. Graded NFL legs with more than 15% lost 11 to 27 points against their price; over 6% is
// worth a warning (nothing in GOING's history recovers that much).
export const HOLD={warn:.06,max:.15};
export function quoteHold(price,other){
  const p=implied(price), q=implied(other);
  return p>0&&q>0?p+q-1:null;
}
export const marketCap=(chance,fair)=>chance==null||fair==null?chance:Math.min(chance,fair);

// Kalshi's fair chance of the Over at one line, from a tight two-sided quote (4% margin or less), or null.
export function kalshiOver(quotes,line){
  for(const q of quotes||[]){
    if(q?.provider!=='Kalshi'||Number(q.line)!==Number(line))continue;
    const hold=quoteHold(q.over,q.under);
    if(hold!=null&&hold>-.02&&hold<=.04)return implied(q.over)/(implied(q.over)+implied(q.under));
  }
  return null;
}
// nflTd: Kalshi's Anytime TD price is used as it is. Shaving 0.10 off its log-odds ran 1.6 points low on 1,694 graded legs, against 0.2 points
// without it (research/td-jackpot-v2, rule written before the fit).
export const marketMargin={nba:.05,nfl:.10,nflTd:0};
const logit=p=>Math.log(p/(1-p)), sigmoid=x=>1/(1+Math.exp(-x));
export function marketChance(price,margin){
  const p=implied(price);
  return p>0&&p<1?sigmoid(logit(p)-margin):null;
}

// Book- and price-specific hit chance for NBA jackpot legs: the price's implied chance times how often legs at that
// book and price band actually hit (or, for Fanatics, how its price compared with Kalshi's fair price).
// Kalshi asks and DraftKings: graded GOING legs, Nov 13 - Dec 16 2026 (Overs; Kalshi 42,237, DraftKings 18,668).
// Fanatics: its full board against tight Kalshi quotes at the same minute, Dec 16 2026 (1,352 offers); DraftKings
// above +150 from the same board, where graded legs are too few. Flat margins assumed a -1000 leg loses 0.5% of
// its chance and a +1000 leg 4.5%; at Fanatics the measured figures are 5.4% and 37%.
const bands=[-1000,-500,-300,-150,150,250,400,1000];
export const nbaPriceRatio={
  Kalshi:    [.986,1.005,1.000,.998,1.003,.971,.971,.936,.820],
  DraftKings:[.963,.945,.956,.960,.926,.890,.858,.787,.605],
  Fanatics:  [.946,.933,.932,.932,.933,.911,.866,.779,.632]
};
export function bookChance(price,provider){
  const odds=Number(price), p=implied(odds), ratios=nbaPriceRatio[provider];
  if(!(p>0&&p<1)||!ratios)return null;
  const i=bands.findIndex(b=>odds<b);
  return Math.min(.995,p*ratios[i<0?bands.length:i]);
}
