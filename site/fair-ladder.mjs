// Fair prices for any line, and for same-game combinations, from the Kalshi prop ladders.
//
// 1. Ladder. Kalshi quotes both sides at most lines. Each line's fair Over chance is Over / (Over + Under), which
//    removes the exchange's spread. Chances must fall as the line rises, so out-of-order points are pooled
//    (pool-adjacent-violators). Between lines the chance is interpolated on the log-odds scale; beyond the ladder
//    it follows the ladder's overall log-odds slope. Interpolating this way scored better than a single
//    straight-line fit when each quoted line was hidden and predicted from the others.
// 2. Stretch. Graded results run slightly more extreme than the ladder: longshots hit a little less often and
//    favorites a little more. Multiplying the log-odds by `stretch` corrects that. It was fitted on the first half
//    of the graded season and helped on the second half.
// 3. Correlation. Each player's result is placed on a normal scale through his own ladder, and the correlation of
//    those scores was measured for every relation (same player, teammates, opponents) and stat pair. A Gaussian
//    copula with those correlations prices the chance that several legs all hit. It beat treating legs as
//    independent on later games it was not fitted on.
import {implied} from './math.mjs';

export const stretch=1.05;
const logit=p=>Math.log(p/(1-p)), sigmoid=x=>1/(1+Math.exp(-x));
const clampChance=p=>Math.min(.9995,Math.max(.0005,p));

// Measured on graded NBA props, 2026-11-13 to 2026-12-08: correlation of normal scores by relation and stat pair.
export const nbaCorrelations={
  'same player':{'Points+Threes':.705,'Points+Rebounds':.239,'Assists+Rebounds':.191,'Assists+Points':.089,
    'Rebounds+Threes':.088,'Assists+Threes':.058},
  teammates:{'Points+Points':-.079,'Points+Threes':-.056,'Assists+Assists':-.054,'Assists+Threes':.044,
    'Assists+Points':.042,'Threes+Threes':-.029,'Assists+Rebounds':-.022,'Points+Rebounds':-.021,
    'Rebounds+Rebounds':-.021,'Rebounds+Threes':-.017},
  opponents:{'Assists+Assists':.016,'Points+Points':.016,'Assists+Points':.014,'Points+Threes':.011,
    'Assists+Threes':.010,'Points+Rebounds':-.017,'Assists+Rebounds':-.016,'Rebounds+Threes':-.004,
    'Threes+Threes':.003,'Rebounds+Rebounds':.001}
};

export function relation(a,b){
  if(a.player===b.player)return 'same player';
  return a.team===b.team?'teammates':'opponents';
}
export function correlation(a,b,table){
  table??=nbaCorrelations;
  if(a.game!==b.game)return 0;
  const pair=[a.stat,b.stat].sort().join('+');
  return table[relation(a,b)]?.[pair]??0;
}

// Fair Over chance at each quoted line, from two-sided quotes ({line, over, under} with American odds).
export function ladderPoints(quotes){
  const points=[];
  for(const q of quotes){
    const over=implied(q.over), under=implied(q.under), line=Number(q.line);
    if(!Number.isFinite(line)||!(over>0&&over<1)||!(under>0&&under<1))continue;
    const p=over/(over+under);
    if(p>.005&&p<.995)points.push({line,p,weight:1});
  }
  points.sort((a,b)=>a.line-b.line);
  const merged=[];
  for(const point of points){
    const last=merged.at(-1);
    if(last&&last.line===point.line){last.p=(last.p*last.weight+point.p)/(last.weight+1);last.weight++;}
    else merged.push({...point});
  }
  // Pool adjacent violators so the Over chance never rises with the line.
  const blocks=merged.map(x=>({lines:[x.line],sum:x.p*x.weight,weight:x.weight}));
  for(let i=0;i<blocks.length-1;){
    if(blocks[i].sum/blocks[i].weight<blocks[i+1].sum/blocks[i+1].weight){
      const next=blocks.splice(i+1,1)[0];
      blocks[i].lines.push(...next.lines);blocks[i].sum+=next.sum;blocks[i].weight+=next.weight;
      if(i)i--;
    }else i++;
  }
  return blocks.flatMap(b=>b.lines.map(line=>[line,b.sum/b.weight]));
}

function slope(points){
  const xs=points.map(p=>p[0]), ys=points.map(p=>logit(p[1]));
  const mx=xs.reduce((a,b)=>a+b,0)/xs.length, my=ys.reduce((a,b)=>a+b,0)/ys.length;
  const den=xs.reduce((s,x)=>s+(x-mx)**2,0);
  return den>0?xs.reduce((s,x,i)=>s+(x-mx)*(ys[i]-my),0)/den:null;
}

// Fair chance the stat finishes above `line`, before the stretch. Null without two usable ladder points.
export function rawOverChance(points,line){
  if(points.length<2)return null;
  const b=slope(points);
  if(!(b<0))return null;
  const first=points[0], last=points.at(-1);
  if(line<=first[0])return sigmoid(logit(first[1])+b*(line-first[0]));
  if(line>=last[0])return sigmoid(logit(last[1])+b*(line-last[0]));
  for(let i=0;i<points.length-1;i++){
    const [x0,p0]=points[i], [x1,p1]=points[i+1];
    if(line>=x0&&line<=x1){
      const t=x1===x0?0:(line-x0)/(x1-x0);
      return sigmoid((1-t)*logit(p0)+t*logit(p1));
    }
  }
  return null;
}
export const stretched=(p,k=stretch)=>p==null?null:clampChance(sigmoid(k*logit(clampChance(p))));
export function overChance(points,line,k=stretch){return stretched(rawOverChance(points,line),k);}
export function sideChance(points,line,side,k=stretch){
  const over=overChance(points,line,k);
  return over==null?null:side==='Under'?1-over:over;
}
// These props are integer counts. Adjacent half-lines isolate the mass at a whole line.
export function legOutcomeChances(points,line,side){
  if(!Number.isFinite(line))return null;
  if(!Number.isInteger(line)){
    const win=sideChance(points,line,side);
    return win==null?null:{win,push:0,loss:1-win};
  }
  const above=overChance(points,line+.5),atLeast=overChance(points,line-.5);
  if(above==null||atLeast==null)return null;
  const below=1-atLeast;
  return {win:side==='Under'?below:above,push:Math.max(0,atLeast-above),loss:side==='Under'?above:below};
}
// The middle of the ladder: the line where the fair Over chance is 50%.
export function ladderMedian(points){
  if(points.length<2)return null;
  let lo=points[0][0]-40, hi=points.at(-1)[0]+40;
  if(rawOverChance(points,lo)<.5||rawOverChance(points,hi)>.5)return null;
  for(let i=0;i<60;i++){const mid=(lo+hi)/2;if(rawOverChance(points,mid)>.5)lo=mid;else hi=mid;}
  return (lo+hi)/2;
}

export const fairAmerican=p=>!(p>0&&p<1)?null:p>=.5?-Math.round(100*p/(1-p)):Math.round(100*(1-p)/p);

// ---- Normal distribution helpers
export function normalCdf(x){
  const t=1/(1+.2316419*Math.abs(x)), d=.3989422804014327*Math.exp(-x*x/2);
  const p=d*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return x>0?1-p:p;
}
export function normalQuantile(p){
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239];
  const b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572];
  const c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783];
  const d=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416];
  const q=Math.min(1-1e-12,Math.max(1e-12,p));
  if(q<.02425){const r=Math.sqrt(-2*Math.log(q));return (((((c[0]*r+c[1])*r+c[2])*r+c[3])*r+c[4])*r+c[5])/((((d[0]*r+d[1])*r+d[2])*r+d[3])*r+1);}
  if(q>1-.02425){const r=Math.sqrt(-2*Math.log(1-q));return -(((((c[0]*r+c[1])*r+c[2])*r+c[3])*r+c[4])*r+c[5])/((((d[0]*r+d[1])*r+d[2])*r+d[3])*r+1);}
  const r=q-.5, s=r*r;
  return (((((a[0]*s+a[1])*s+a[2])*s+a[3])*s+a[4])*s+a[5])*r/(((((b[0]*s+b[1])*s+b[2])*s+b[3])*s+b[4])*s+1);
}
// P(Z1>a and Z2>b) for a standard bivariate normal with correlation r (Simpson's rule over Z1).
export function bothAbove(a,b,r){
  if(Math.abs(r)<1e-9)return (1-normalCdf(a))*(1-normalCdf(b));
  const s=Math.sqrt(1-r*r), lo=a, hi=Math.max(a,0)+8.5, n=600, h=(hi-lo)/n;
  let sum=0;
  for(let i=0;i<=n;i++){
    const z=lo+i*h, w=i===0||i===n?1:i%2?4:2;
    sum+=w*Math.exp(-z*z/2)*(1-normalCdf((b-r*z)/s));
  }
  return Math.min(1,Math.max(0,sum*h/3*.3989422804014327));
}

function cholesky(m){
  const n=m.length, L=m.map(()=>Array(n).fill(0));
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    let s=m[i][j];
    for(let k=0;k<j;k++)s-=L[i][k]*L[j][k];
    if(i===j){if(s<=1e-10)return null;L[i][i]=Math.sqrt(s);}
    else L[i][j]=s/L[j][j];
  }
  return L;
}
// Small deterministic generator so the same legs always show the same price.
function generator(seed){
  let s=seed>>>0;
  const next=()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};
  return ()=>{const u=Math.max(1e-12,next()), v=next();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v);};
}

// legs: [{chance, side:'Over'|'Under', player, team, game, stat}]. Returns the chance every leg hits.
export function jointChance(legs,{table=nbaCorrelations,draws=200000,seed=7}={}){
  if(!legs.length)return null;
  if(legs.some(l=>!(l.chance>0&&l.chance<1)))return null;
  const sign=l=>l.side==='Under'?-1:1;
  // Leg i hits when sign_i * Z_i > threshold_i.
  const thresholds=legs.map(l=>normalQuantile(1-l.chance));
  const matrix=legs.map((a,i)=>legs.map((b,j)=>i===j?1:sign(a)*sign(b)*correlation(a,b,table)));
  if(legs.length===1)return legs[0].chance;
  if(legs.length===2)return bothAbove(thresholds[0],thresholds[1],matrix[0][1]);
  let L=null, shrink=1;
  while(!L&&shrink>0){
    L=cholesky(matrix.map((row,i)=>row.map((v,j)=>i===j?1:v*shrink)));
    if(!L)shrink-=.1;
  }
  if(!L)return legs.reduce((p,l)=>p*l.chance,1);
  const normal=generator(seed), n=legs.length, z=Array(n), x=Array(n);
  let hits=0;
  for(let d=0;d<draws;d++){
    for(let i=0;i<n;i++)z[i]=normal();
    let all=true;
    for(let i=0;i<n&&all;i++){
      let v=0;
      for(let k=0;k<=i;k++)v+=L[i][k]*z[k];
      x[i]=v;
      if(v<=thresholds[i])all=false;
    }
    if(all)hits++;
  }
  return hits/draws;
}
