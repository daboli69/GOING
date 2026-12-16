// Price-based hit chance for jackpot legs. Margins were fit on graded GOING legs from earlier dates
// (Kalshi and DraftKings NBA props; Kalshi Anytime TD) and checked on later ones.
import {implied} from './math.mjs';

export const marketMargin={nba:.05,nfl:.10};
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
