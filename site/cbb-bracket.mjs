// March Madness bracket simulation for the GOING CBB ensemble.
// slots: teams in bracket order (64 or any power of two); a slot may be a First Four pair [teamA, teamB].
// margin(a,b): the ensemble's neutral-floor margin for b over a, in points. sd: the forecast's margin spread.
import {normCdf} from './cbb-math.mjs';

export function mulberry32(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}

export function simulateBracket(slots,margin,sd,{n=100000,seed=1}={}){
  const teams=[...new Set(slots.flat())],rounds=Math.log2(slots.length);
  if(!Number.isInteger(rounds))throw Error('Bracket size must be a power of two');
  const cache=new Map(),pWin=(a,b)=>{const k=a+'\u0000'+b;if(!cache.has(k))cache.set(k,normCdf(margin(a,b)/sd));return cache.get(k);};// chance b beats a
  const reach=Object.fromEntries(teams.map(t=>[t,new Array(rounds+1).fill(0)]));
  const rnd=mulberry32(seed);
  for(let s=0;s<n;s++){
    let field=slots.map(x=>Array.isArray(x)?(rnd()<pWin(x[0],x[1])?x[1]:x[0]):x);
    for(const t of field)reach[t][0]++;
    for(let r=1;r<=rounds;r++){
      const next=[];
      for(let i=0;i<field.length;i+=2){const a=field[i],b=field[i+1];next.push(rnd()<pWin(a,b)?b:a);}
      field=next;for(const t of field)reach[t][r]++;
    }
  }
  for(const t of teams)reach[t]=reach[t].map(c=>c/n);
  return reach;// reach[t][r]: chance to win r games in the main bracket (r = rounds means champion)
}
