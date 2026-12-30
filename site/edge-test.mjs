// One test for every edge GOING shows: the edge only counts when it is bigger than the fee, plus half the spread, plus
// GOING's measured error for that kind of pick. Edge is measured against the market's fair midpoint (margin removed);
// half the spread is what you give up buying at the price on offer instead of the midpoint.
//   edge = model chance - fair chance
//   clears when edge > fee + half spread + model error
import {americanToProb} from './fair-price.mjs';

// Kalshi taker fee per contract, in dollars: ceil(0.07 x price x (1 - price) x 100) cents. A real order is rounded once, so this is
// up to a cent high; it stays because it decides which picks qualify (docs/kalshi-fees.md). Records use kalshiOrderFee in track-core.mjs.
export const kalshiFee=c=>c>0&&c<1?Math.ceil(.07*c*(1-c)*100-1e-9)/100:0;

// The price you would pay, the fair midpoint and the costs between them. With a paired price the margin is removed
// proportionally; a one-sided sportsbook price uses an assumed hold (the page's setting), a one-sided Kalshi ask is
// treated as close to fair (no bookmaker margin, its spread unknown).
export function sideCosts(price,{provider='',paired=null,hold=.045}={}){
  const c=americanToProb(price);
  if(c==null)return null;
  const kalshi=/kalshi/i.test(provider);
  const q=paired==null?null:americanToProb(paired);
  const mid=q!=null&&c+q>0?c/(c+q):kalshi?c:c/(1+hold);
  return {price:c,mid,halfSpread:Math.max(0,c-mid),fee:kalshi?kalshiFee(Math.round(c*100)/100):0};
}

// GOING's error for one model, by probability band, from graded (predicted chance, hit) pairs: how far the band missed
// plus the 95% sampling margin of that band. Too few graded picks in a band: the fallback, deliberately wide.
export const ERROR_FALLBACK=.08, MIN_BAND=30;
export function bandErrors(pairs,edges=[[0,.1],[.1,.2],[.2,.3],[.3,.45],[.45,.6],[.6,.75],[.75,1.01]]){
  return edges.map(([lo,hi])=>{
    const r=pairs.filter(([p])=>p>=lo&&p<hi), n=r.length;
    if(n<MIN_BAND)return {lo,hi,n,pred:null,actual:null,error:null};
    const pred=r.reduce((a,[p])=>a+p,0)/n, actual=r.reduce((a,[,h])=>a+(h?1:0),0)/n;
    return {lo,hi,n,pred,actual,error:Math.abs(actual-pred)+1.96*Math.sqrt(Math.max(pred*(1-pred),1e-4)/n)};
  });
}
// Error from summary totals only (n picks, average predicted, share that hit): the same rule for one band.
export function summaryError({n,mean,actual}){
  if(!(n>=MIN_BAND)||!Number.isFinite(mean)||!Number.isFinite(actual))return null;
  return Math.abs(actual-mean)+1.96*Math.sqrt(Math.max(mean*(1-mean),1e-4)/n);
}
export function errorAt(bands,p){
  const b=(bands||[]).find(x=>p>=x.lo&&p<x.hi);
  return b?.error??ERROR_FALLBACK;
}

// The test itself.
export function edgeTest(model,price,{provider,paired,hold,error=ERROR_FALLBACK}={}){
  const k=sideCosts(price,{provider,paired,hold});
  if(!k||!Number.isFinite(model))return null;
  const edge=model-k.mid, threshold=k.fee+k.halfSpread+error;
  return {edge,threshold,fee:k.fee,halfSpread:k.halfSpread,error,mid:k.mid,price:k.price,clears:edge>threshold,margin:edge-threshold,
    measured:error!==ERROR_FALLBACK};
}
const n=x=>(100*x).toFixed(1);
export function edgeText(t){
  if(!t)return '';
  return (t.clears?'Clears':'Inside')+' GOING’s error: '+n(t.edge)+' extra wins per 100 bets, and it needs '+n(t.threshold)+' to count (fee '+n(t.fee)+
    ', half the bid-ask spread '+n(t.halfSpread)+', model error '+n(t.error)+(t.measured?'':' (not measured yet: wide default)')+').';
}
// The same test when the page has already worked out the fair chance (a First TD field normalized across the game):
// half the spread is the price's implied chance above that fair chance.
export function edgeTestFromFair(model,fair,price,{kalshi=false,error=ERROR_FALLBACK}={}){
  const c=americanToProb(price);
  if(!Number.isFinite(model)||!Number.isFinite(fair)||c==null)return null;
  const fee=kalshi?kalshiFee(Math.round(c*100)/100):0, halfSpread=Math.max(0,c-fair), edge=model-fair, threshold=fee+halfSpread+error;
  return {edge,threshold,fee,halfSpread,error,mid:fair,price:c,clears:edge>threshold,margin:edge-threshold,measured:error!==ERROR_FALLBACK};
}
