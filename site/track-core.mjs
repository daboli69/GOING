// Pick tracker rules shared by scripts/track.mjs (capture and grading) and site/tracker.mjs (the page).
// A pick is one side of one line (or one model's winner) for one game, recorded before the game starts.

export const TOOLS={
  'nba-model':'GOING UP · Ensemble (combined)',
  'nba-props':'GOING UP · All Props',
  'nfl-model':'GOING LONG · Ensemble (champion)',
  'nfl-best':'GOING LONG · Best Plays',
  'nfl-props':'GOING LONG · Player Props',
  'nfl-td':'GOING LONG · TD Data',
  'cbb-baseline':'GOING CBB · Winner baseline',
  'cwb-baseline':'GOING CWB · Winner baseline',
  'fbs-baseline':'GOING FBS · Winner baseline',
  'fbs-spread':'GOING FBS · Spread baseline',
  'fbs-total':'GOING FBS · Game total baseline',
  'ufc-baseline':'GOING FIGHTS · UFC Elo',
  'ufc-ensemble':'GOING FIGHTS · UFC Ensemble',
  'nhl-best':'GOING GOAL · Best Plays',
  'nhl-shots':'GOING GOAL · Shots',
  'nhl-goals':'GOING GOAL · Goals',
  'nhl-points':'GOING GOAL · Points',
  'nhl-saves':'GOING GOAL · Saves',
  'yard-heat70':'GOING YARD · HR Board (Heat 70+)',
  'yard-top':'GOING YARD · Top Plays',
  'yard-hits':'GOING YARD · Hits',
  'yard-hrr':'GOING YARD · H+R+RBI',
  'yard-ks':'GOING YARD · Pitcher Strikeouts'
};
// Individual ensemble members are tracked as "<sport>-model:<name>".
export const toolLabel=t=>TOOLS[t]||(t.includes('-model:')?(t.startsWith('nba')?'GOING UP':'GOING LONG')+' · Model: '+t.split(':')[1]:t);
export const isModelTool=t=>/-model(:|$)|^(cbb|cwb|fbs|ufc)-baseline$|^ufc-ensemble$/.test(t);

// Odds as people and pages write them, in plain form: any dash becomes a minus sign, and the commas of "1,100" and the space of
// "+ 110" go. Anything else is left as it is, for the reader below to refuse.
export const plainOdds=o=>String(o??'').trim().replace(/^[\u2212\u2010-\u2015\uFE63\uFF0D]/,'-').replace(/^([+-])\s+(?=\d)/,'$1').replace(/^[+-]?\d{1,3}(?:,\d{3})+$/,x=>x.replaceAll(',',''));
// American odds as a number: -110, "+150", "EVEN". Null for everything else, so a damaged price counts as no price.
export function americanNumber(o){
  const t=plainOdds(o);
  if(/^(even|ev)$/i.test(t))return 100;
  const n=/^[+-]?\d+(\.\d+)?$/.test(t)?Number(t):NaN;
  return Math.abs(n)>=100?n:null;
}
export const impliedProb=o=>{const a=americanNumber(o);return a==null?null:a>0?100/(a+100):-a/(-a+100);};
// Kalshi's taker fee is 7% x price x (1 - price) per contract, rounded once per order. Records use an order of 100 contracts, rounded up
// to the cent: at or just above what every published rounding rule charges (docs/kalshi-fees.md). Dollars per contract.
export const KALSHI_ORDER=100;
export const kalshiOrderFee=(P,contracts=KALSHI_ORDER)=>P>0&&P<1?Math.ceil(7*contracts*P*(1-P)-1e-6)/100/contracts:0;
// The older rule: rounded up to a whole cent on every contract, which only an order of one contract pays. Frozen, not for new work:
// the GOAL forward tests and the NFL prop pattern were registered with it, and the old record can be recalculated with it.
export const kalshiFee=P=>Math.ceil(0.07*P*(1-P)*100-1e-9)/100;
// Profit in units for a 1-unit stake at the captured price. Kalshi prices pay the taker fee on top of the ask,
// so one unit buys 1 / (P + fee) contracts. Only a bet made at Kalshi pays it: never a sportsbook price.
export function units(result,o,provider=null,fee=kalshiOrderFee){
  const a=americanNumber(o);
  if(result==='push'||result==='void')return 0;
  if(a==null||!result)return null;
  if(provider==='Kalshi'){
    const P=impliedProb(o),cost=P+fee(P);
    return result==='won'?(1-cost)/cost:-1;
  }
  return result==='won'?(a>0?a/100:100/-a):-1;
}
export function outcome(value,line,side){
  if(value==null||line==null)return null;
  if(value===line)return 'push';
  return (side==='Under'?value<line:value>line)?'won':'lost';
}
// Does the tool's own number favour this side? Probability edge first, then projection or average against the line.
export function leanOf({edge,prob,odds,proj,avg,line,side}){
  if(edge!=null)return edge>0;
  if(prob!=null&&impliedProb(odds)!=null)return prob>impliedProb(odds);
  const x=proj??avg;
  if(x==null||line==null)return null;
  return side==='Under'?x<line:x>line;
}

// MLB stat for a pick from an MLB StatsAPI box score; null when the player did not bat (or pitch).
export function mlbStat(box,id,market){
  const pl=box?.teams?.away?.players?.['ID'+id]||box?.teams?.home?.players?.['ID'+id];
  const bat=pl?.stats?.batting,pit=pl?.stats?.pitching;
  if(market==='Strikeouts')return pit&&Object.keys(pit).length?pit.strikeOuts??null:null;
  if(!bat||!Object.keys(bat).length||!(bat.plateAppearances>0))return null;   // did not bat
  if(market==='Home Run')return bat.homeRuns??null;
  if(market==='Hits')return bat.hits??null;
  if(market==='H+R+RBI')return (bat.hits??0)+(bat.runs??0)+(bat.rbi??0);
  return null;
}

/* ---------- aggregation (page) ---------- */
export function blank(){return {n:0,won:0,lost:0,push:0,pending:0,void:0,units:0,gross:0,priced:0,stake:0,be:0,beN:0,brier:0,brierN:0,ll:0,games:{},ex:0,exN:0,egames:{}};}
export function add(s,p,prob,fee=kalshiOrderFee){
  if(!p.result){s.pending++;return s;}
  if(p.result==='void'){s.void++;return s;}
  if(p.first?.line!=null&&p.first.line===p.line||p.line==null&&p.first?.odds!=null){
    const open=impliedProb(p.first.odds),close=impliedProb(p.odds);
    // First price seen against the last one before the start, on the same line only.
    if(open!=null&&close!=null){s.clv=(s.clv??0)+close-open;s.clvN=(s.clvN??0)+1;s.clvUp=(s.clvUp??0)+Number(close>open);}
  }
  s.n++;s[p.result]++;
  const u=units(p.result,p.odds,p.provider,fee);
  if(u!=null&&americanNumber(p.odds)!=null){
    s.units+=u;s.gross+=units(p.result,p.odds);s.priced++;
    if(p.result!=='push'){
      s.stake++;
      // Picks on the same game share outcomes, so ranges treat each game as one independent draw.
      const g=(s.games??={})[String(p.game??p.k??s.stake)]??=[0,0];g[0]+=u;g[1]++;
    }
  }
  const b=impliedProb(p.odds);if(b!=null&&p.result!=='push'){
    const c=p.provider==='Kalshi'?b+fee(b):b;s.be+=c;s.beN++;
    // Outcome minus the price paid (fee included): the edge over the price, by game for its t statistic.
    const x=(p.result==='won'?1:0)-c;s.ex=(s.ex??0)+x;s.exN=(s.exN??0)+1;
    const e=(s.egames??={})[String(p.game??p.k??s.exN)]??=[0,0];e[0]+=x;e[1]++;
  }
  if(prob!=null&&p.result!=='push'){const y=p.result==='won'?1:0;s.brier+=(prob-y)**2;s.brierN++;s.ll+=-Math.log(Math.min(1-1e-6,Math.max(1e-6,y?prob:1-prob)));}
  return s;
}
export const rate=s=>s.won+s.lost?s.won/(s.won+s.lost):null;
export const roi=s=>s.stake?s.units/s.stake:null;
export const grossRoi=s=>s.stake?s.gross/s.stake:null;
// 95% range for ROI, clustered by game (ratio estimator). z widens it when several groups are compared at once.
export function roiRange(s,z=1.96){
  const rows=Object.values(s.games||{}),G=rows.length;
  if(G<2||!s.stake)return null;
  const r=s.units/s.stake;
  const v=G/(G-1)*rows.reduce((sum,[u,n])=>sum+(u-r*n)**2,0)/s.stake**2;
  return [r-z*Math.sqrt(v),r+z*Math.sqrt(v)];
}
// Two-sided z for a 95% family-wide range across k comparisons (Bonferroni).
export function familyZ(k){
  const a=.05/Math.max(1,k);
  // Bisection on the normal tail.
  let lo=0,hi=8;
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(normalTail(m)>a/2)lo=m;else hi=m;}
  return (lo+hi)/2;
}
function normalTail(x){
  const t=1/(1+.2316419*x),d=.3989422804014327*Math.exp(-x*x/2);
  return d*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
}
export const breakeven=s=>s.beN?s.be/s.beN:null;
// Average of (outcome - price): the edge over the price, the one number that judges a pick record (a 95-cent favorite
// that wins 95% of the time has an edge of zero).
export const edgeOverPrice=s=>s.exN?s.ex/s.exN:null;
// Its t statistic, clustered by game: picks on the same game share an outcome, so each game counts once.
export function edgeT(s){
  const rows=Object.values(s.egames||{}),G=rows.length,N=s.exN;
  if(G<2||!N)return null;
  const r=s.ex/N, v=G/(G-1)*rows.reduce((sum,[x,n])=>sum+(x-r*n)**2,0)/N**2;
  return v>0?r/Math.sqrt(v):null;
}
// More priced picks needed, at the current edge and spread, for t to reach z (2 alone; higher when many tools are
// compared at once). null when the edge is not above zero: no number of picks proves a negative edge positive.
export function picksNeeded(s,z=2){
  const t=edgeT(s),N=s.exN;
  if(t==null||!(s.ex/N>1e-9)||!(t>0))return null;
  return Math.max(0,Math.ceil(N*(z/t)**2-N));
}
export const brier=s=>s.brierN?s.brier/s.brierN:null;
export const logLoss=s=>s.brierN?s.ll/s.brierN:null;
