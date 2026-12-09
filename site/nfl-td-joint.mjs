// Joint Anytime TD model for same-game tickets, fitted on nflverse 2019–2025 (1,960 games, 52,709 player-games).
//
// Team touchdowns. A team's offensive player TDs are binomial with 7 tries, mean set by its implied points:
// mu = exp(a + b·ln(points)). Real counts vary only about 0.7 times as much as a Poisson count would, and the
// binomial matched every implied-points band and beat Poisson on 2024–25 held out (log likelihood −1.648 vs −1.663).
// The two teams' counts are linked by a Gaussian copula (rho 0.14): shootouts lift both sides a little.
//
// Players. Each TD goes to player i with share s_i, independently. With N ~ Bin(7, q) the anytime chance is
// 1 − (1 − q·s)^7, so a market chance p gives s = (1 − (1 − p)^(1/7)) / q exactly. Joint chances follow from
// inclusion and exclusion over the team-count grid.
//
// Held out on 2024–25 the model reproduced how often players score together: two teammates 0.896 vs 0.900
// observed, three teammates 0.708 vs 0.705, three mixed 0.944 vs 0.936, opponents 1.038 vs 1.026 (all relative
// to independent chances). On GOING's 43 graded 2026 games with Kalshi prices: teammates 93.5 predicted vs 93 seen.
import {normalCdf,normalQuantile} from './fair-ladder.mjs';

export const tdJoint={tries:7,a:-3.118,b:1.2841,rho:.14,leaguePoints:22};
const T=tdJoint.tries;

export const teamMu=points=>Math.exp(tdJoint.a+tdJoint.b*Math.log(Math.max(3,Number.isFinite(points)?points:tdJoint.leaguePoints)));
const q=mu=>Math.min(.95,mu/T);
export function shareFromChance(p,mu){
  if(!(p>0))return 0;
  return Math.min(.999,(1-Math.pow(1-Math.min(p,.999),1/T))/q(mu));
}
export const chanceFromShare=(s,mu)=>1-Math.pow(1-q(mu)*s,T);

function binomialCdf(mu){
  const p=q(mu),out=[];
  let pmf=Math.pow(1-p,T),cdf=0;
  for(let k=0;k<=T;k++){
    cdf+=pmf;out.push(Math.min(1,cdf));
    pmf*=(T-k)/(k+1)*p/(1-p);
  }
  return out;
}
// Joint distribution of the two teams' counts: one-factor Gaussian copula, integrated over the common factor.
const grid=new Map();
export function countGrid(muA,muB,rho=tdJoint.rho){
  const key=muA.toFixed(3)+'|'+muB.toFixed(3)+'|'+rho;
  if(grid.has(key))return grid.get(key);
  const cut=mu=>binomialCdf(mu).map(c=>c>=1?Infinity:normalQuantile(c));
  const [ca,cb]=[cut(muA),cut(muB)],w=Math.sqrt(rho),v=Math.sqrt(1-rho);
  const J=Array.from({length:T+1},()=>Array(T+1).fill(0));
  const step=.05;
  for(let z=-7;z<=7+1e-9;z+=step){
    const weight=Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)*step;
    const cond=c=>c.map(x=>x===Infinity?1:normalCdf((x-w*z)/v));
    const [fa,fb]=[cond(ca),cond(cb)];
    for(let i=0;i<=T;i++){
      const pa=fa[i]-(i?fa[i-1]:0);
      if(pa<=0)continue;
      for(let j=0;j<=T;j++)J[i][j]+=weight*pa*(fb[j]-(j?fb[j-1]:0));
    }
  }
  const total=J.flat().reduce((s,x)=>s+x,0);
  for(const row of J)for(let j=0;j<=T;j++)row[j]/=total;
  if(grid.size>500)grid.clear();
  grid.set(key,J);
  return J;
}
// Chance every listed player scores. players: [{side:0|1, share}], side 0 is team A (rows of the grid).
export function allScore(players,J){
  let total=0;
  const n=players.length;
  for(let mask=0;mask<1<<n;mask++){
    let sa=0,sb=0,size=0;
    for(let i=0;i<n;i++)if(mask>>i&1){size++;if(players[i].side===0)sa+=players[i].share;else sb+=players[i].share;}
    let e=0;
    for(let i=0;i<=T;i++){
      const ra=Math.pow(Math.max(0,1-sa),i);
      for(let j=0;j<=T;j++)e+=J[i][j]*ra*Math.pow(Math.max(0,1-sb),j);
    }
    total+=(size%2?-1:1)*e;
  }
  return Math.max(0,total);
}

// Chance all legs in one game score, from each leg's own chance and the two teams' implied points.
// legs: [{team, chance}]; points: {[team]: implied points}. Returns null without both teams.
export function sameGameChance(legs,teams,points){
  const [ta,tb]=teams;
  if(!ta||!tb)return null;
  const mu={[ta]:teamMu(points[ta]),[tb]:teamMu(points[tb])};
  if(legs.some(leg=>leg.team!==ta&&leg.team!==tb))return null;
  if(legs.length===1)return legs[0].chance;
  const J=countGrid(mu[ta],mu[tb]);
  return allScore(legs.map(leg=>({side:leg.team===ta?0:1,share:shareFromChance(leg.chance,mu[leg.team])})),J);
}
