// Price-based hit chance for jackpot legs. Margins were fit on graded GOING legs from earlier dates
// (Kalshi and DraftKings NBA props; Kalshi Anytime TD) and checked on later ones.
import {implied} from './math.mjs';

export const marketMargin={nba:.05,nfl:.10};
const logit=p=>Math.log(p/(1-p)), sigmoid=x=>1/(1+Math.exp(-x));
export function marketChance(price,margin){
  const p=implied(price);
  return p>0&&p<1?sigmoid(logit(p)-margin):null;
}
