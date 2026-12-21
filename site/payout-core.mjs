// Payout-target parlay builder: given a stake and a target return, search combinations of the day's evidence-ranked legs (one leg
// per game) for the highest chance of paying at least the target. Pure functions, used by the page and the tests.
export const decimal=a=>a>0?1+a/100:1+100/-a;
export const toAmerican=d=>d>=2?'+'+Math.round((d-1)*100):String(Math.round(-100/(d-1)));
// FanCash and bonus-bet stakes pay winnings only (the stake is not returned), so the decimal price needed is target/stake+... :
//   cash:    stake * decimal >= target           -> decimal = target/stake
//   FanCash: stake * (decimal - 1) >= target     -> decimal = 1 + target/stake
export const neededDecimal=(stake,target,fanCash)=>fanCash?1+target/stake:target/stake;
// legs: {id,label,game,price (American),chance,tier,source}. A book's price is assumed `cents` worse than the one shown (default 3).
export function worsen(price,cents=3){const n=Number(price);if(!Number.isFinite(n))return null;return n>0?n-cents:n-cents;}
export function buildTargets(legs,{stake,target,fanCash=false,maxLegs=6,minLegs=2,top=5,cents=3,minTier=null}={}){
  const need=neededDecimal(stake,target,fanCash);
  const tierRank={A:2,B:1};
  const pool=legs.filter(l=>l.chance>0&&l.chance<1&&Number.isFinite(Number(l.price))&&(!minTier||(tierRank[l.tier]||0)>=tierRank[minTier]))
    .map(l=>({...l,dec:decimal(worsen(l.price,cents))}));
  const results=[];
  const sorted=[...pool].sort((a,b)=>b.chance-a.chance);
  // depth-first over legs sorted by chance, one per game, pruning when even the best remaining legs cannot reach the payout
  function walk(start,picked,games,dec,chance){
    if(picked.length>=minLegs&&dec>=need)results.push({legs:picked.slice(),dec,chance});
    if(picked.length>=maxLegs)return;
    for(let i=start;i<sorted.length;i++){
      const l=sorted[i];if(games.has(l.game))continue;
      const room=maxLegs-picked.length;
      // best case: take the `room` highest-decimal remaining legs
      games.add(l.game);picked.push(l);
      walk(i+1,picked,games,dec*l.dec,chance*l.chance);
      picked.pop();games.delete(l.game);
      if(results.length>200000)return;
    }
  }
  walk(0,[],new Set(),1,1);
  // keep each combination at its cheapest sufficient size: drop any combination whose last leg is not needed
  const best=results.filter(r=>r.legs.length===minLegs||r.dec/r.legs[r.legs.length-1].dec<need)
    .sort((a,b)=>b.chance-a.chance||a.dec-b.dec).slice(0,top);
  return best.map(r=>({legs:r.legs.map(l=>({id:l.id,label:l.label,game:l.game,price:l.price,chance:l.chance,tier:l.tier,source:l.source})),
    legCount:r.legs.length,decimal:r.dec,american:toAmerican(r.dec),chance:r.chance,fairOdds:r.chance>0?toAmerican(1/r.chance):null,
    payout:stake*(fanCash?r.dec-1:r.dec),ev:(r.chance*r.dec-1)*(fanCash?1:1),needed:need}));
}
