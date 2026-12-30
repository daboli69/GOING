// Fair price chain for player props: model distribution -> probability at the exact line -> calibrated fair
// probability -> fair odds -> comparison with the devigged market and with the price on offer -> edge after the price.
// The model side takes no market inputs. The market side is the paired no-vig price from the same book.
import {lineProbabilities,opportunityMeans,quantiles} from './nba-opportunity.mjs';
import {nbaFairEvidence} from './nba-fair-evidence.mjs';
import {americanNumber,kalshiFee,kalshiOrderFee} from './track-core.mjs';

const sigmoid=z=>1/(1+Math.exp(-z)), clip=p=>Math.min(.995,Math.max(.005,p));
export const statKey={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm'};

export function americanToProb(v){
  const n=americanNumber(v);
  return n==null?null:n<0?-n/(-n+100):100/(n+100);
}
// Profit per 1 staked when the bet wins.
export function americanProfit(v){
  const n=americanNumber(v);
  return n==null?null:n<0?100/-n:n/100;
}
// American odds whose win profit makes the bet break even: profit = lose / win (a push returns the stake).
export function fairAmerican(win,lose=1-win){
  if(!(win>0)||!(lose>0))return null;
  const profit=lose/win;
  return profit>=1?'+'+Math.round(100*profit):String(-Math.round(100/profit));
}
// Paired no-vig: each side's implied chance divided by their sum (proportional removal of the margin).
export function noVig(over,under){
  const o=americanToProb(over),u=americanToProb(under);
  return o&&u?{over:o/(o+u),under:u/(o+u),hold:o+u-1}:null;
}
// Expected profit per 1 staked at an American price, with a chance of push that refunds the stake.
export function expectedValue(win,price,push=0){
  const profit=americanProfit(price);
  return profit==null||win==null?null:win*profit-(1-win-push);
}
// A Kalshi quote is converted to its contract cost, the taker fee added, and the cost converted back, so the edge is net.
// This one rounds the fee up on every contract: the frozen rule named in research/fair-price/PREREG.md. Pages use kalshiOrderAmerican.
export const kalshiNetAmerican=v=>netAmerican(v,kalshiFee);
// The same at the fee of an ordinary order (docs/kalshi-fees.md).
export const kalshiOrderAmerican=v=>netAmerican(v,kalshiOrderFee);
function netAmerican(v,feeOf){
  const c=americanToProb(v);
  if(c==null)return null;
  const cost=Math.round(c*100)/100, total=cost+feeOf(cost);
  if(!(total<1))return null;
  const profit=(1-total)/total;
  return profit>=1?'+'+Math.round(100*profit):String(-Math.round(100/profit));
}
// Logistic recalibration fitted out of sample (research/fair-price/walkforward.py), by stat.
export function calibrated(stat,p,evidence=nbaFairEvidence){
  const m=evidence.map?.[stat];
  if(!m||!Number.isFinite(p))return p;
  const x=Math.log(clip(p)/(1-clip(p)));
  return sigmoid(m.a+m.b*x);
}

// Full chain for one NBA prop. factor: the change from teammates who are out. player: opportunity state row; prices: American strings for Over and Under.
export function nbaFairChain(player,stat,line,prices={},params,evidence=nbaFairEvidence,factor=1){
  const key=statKey[stat];
  const means=opportunityMeans(player);
  if(!key||!means||!Number.isFinite(Number(line)))return null;
  const mean=means[key]*factor, lp=lineProbabilities(key,mean,Number(line),params);
  if(!lp)return null;
  const live=1-lp.push, rawOver=lp.over/live;                 // chance of Over among non-push outcomes
  const fairOver=calibrated(stat,rawOver,evidence)*live, fairUnder=live-fairOver;
  const market=noVig(prices.over,prices.under);
  const net=prices.provider==='Kalshi'?{over:kalshiOrderAmerican(prices.over),under:kalshiOrderAmerican(prices.under)}:prices;
  const edge={over:expectedValue(fairOver,net.over,lp.push),under:expectedValue(fairUnder,net.under,lp.push)};
  const side=edge.over==null&&edge.under==null?null:(edge.over??-Infinity)>=(edge.under??-Infinity)?'over':'under';
  const best=side?edge[side]:null, minimum=evidence.minimumEdge;
  return {stat,line:Number(line),mean,minutes:means.minutes,range:quantiles(key,mean,params,[.1,.5,.9]),
    push:lp.push,raw:{over:lp.over,under:lp.under},fair:{over:fairOver,under:fairUnder},
    fairOdds:{over:fairAmerican(fairOver,fairUnder),under:fairAmerican(fairUnder,fairOver)},
    market,netOfFees:prices.provider==='Kalshi',gap:market?fairOver/live-market.over:null,edge,side,best,
    verdict:best==null?'no_price':minimum==null?'no_validated_edge':best>=minimum?'meets_minimum':'below_minimum'};
}

export const verdictText={
  no_price:'No price to compare',
  no_validated_edge:'Fair price only: no edge size has been profitable out of sample',
  meets_minimum:'Meets the backtested minimum edge',
  below_minimum:'Below the backtested minimum edge'};
