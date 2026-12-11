// GOING CBB Ensemble Forecasts: pregame log and forward tests.
// The log keeps, per ESPN game id, the first pregame snapshot that had a sportsbook line and the latest pregame
// snapshot. Bets are graded at the first line the site published next to the forecast, not at the open or close.

export const cbbForwardStart='2026-12-11';
export const cbbGap=3;
// The spread and total tests share one 95% family-wide error rate (Bonferroni across the two): each uses z = 2.24.
// Added 2026-12-11 after the model audit, on the day the tests started.
export const cbbZ=2.241;

// Spreads are the home team's line (negative = home favored). Margins are home minus away.
const snap=(g,at)=>({at,margin:g.forecast.margin,total:g.forecast.total,wpH:g.forecast.wpH,market:g.market||null});
export function logCbb(log,feed,nowIso){
  const now=Date.parse(nowIso);let changed=false;
  for(const g of feed?.games||[]){
    if(!g.forecast||g.status!=='STATUS_SCHEDULED'||!(Date.parse(g.start)>now))continue;
    const old=log.games[g.id],s=snap(g,nowIso);
    const first=old?.first?.market?old.first:(g.market?s:old?.first??s);
    log.games[g.id]={date:g.date,start:g.start,neutral:g.neutral,a:{espn:g.a.espn,name:g.a.name,abbr:g.a.abbr},h:{espn:g.h.espn,name:g.h.name,abbr:g.h.abbr},
      torvik:g.torvik,first,latest:s};
    changed=true;
  }
  return changed;
}

const validOdds=x=>Number.isFinite(x)&&Math.abs(x)>=100;
const implied=x=>x>0?100/(x+100):-x/(-x+100);
const payout=odds=>odds>0?odds/100:100/-odds;
const finalSource='ESPN final';
export function finalOf(id,event){
  const c=event?.competitions?.[0], status=c?.status?.type;
  if(String(event?.id)!==String(id)||(c?.id!=null&&String(c.id)!==String(id))||
    status?.completed!==true||!/^STATUS_FINAL(?:_|$)/.test(status.name||''))return null;
  const score=side=>c.competitors?.find(t=>t.homeAway===side)?.score;
  const a=score('away'),h=score('home');
  if(!/^\d+$/.test(a)||!/^\d+$/.test(h)||Number(a)===Number(h))return null;
  return {margin:Number(h)-Number(a),total:Number(h)+Number(a),source:finalSource};
}
const summary=(xs)=>{
  const n=xs.length;if(!n)return {n:0};
  const wins=xs.filter(x=>x.r>0).length,mean=xs.reduce((s,x)=>s+x.r,0)/n;
  const sd=Math.sqrt(xs.reduce((s,x)=>s+(x.r-mean)**2,0)/Math.max(n-1,1)),se=sd/Math.sqrt(n);
  return {n,wins,losses:xs.filter(x=>x.r<0).length,pushes:xs.filter(x=>x.r===0).length,units:+(mean*n).toFixed(2),roi:+mean.toFixed(4),lo:+(mean-cbbZ*se).toFixed(4),hi:+(mean+cbbZ*se).toFixed(4),
    toward:xs.filter(x=>x.move>0).length,away:xs.filter(x=>x.move<0).length};
};
// Keep independently verified final scores after the scoreboard window rolls forward.
export function cbbRecord(log,events,{start=cbbForwardStart}={}){
  log.graded??={};
  const finals=new Map(events.map(e=>[String(e.id),e]));
  for(const [id,e] of Object.entries(log.games)){
    if(e.date<start||log.graded[id]?.source===finalSource)continue;
    const f=finalOf(id,finals.get(id));if(f)log.graded[id]=f;
  }
  const spread=[],total=[],win=[];
  for(const [id,e] of Object.entries(log.games)){
    const f=log.graded[id];if(f?.source!==finalSource||e.date<start)continue;
    const p=e.first,m=p.market,L=e.latest?.market;
    win.push({p:p.wpH,y:f.margin>0?1:0,mkt:validOdds(m?.mlH)&&validOdds(m?.mlA)?implied(m.mlH)/(implied(m.mlH)+implied(m.mlA)):null});
    if(m?.spread!=null){
      const gap=p.margin+m.spread;// model home margin minus the market's home margin (-spread)
      if(Math.abs(gap)>=cbbGap){
        const home=gap>0,cover=f.margin+m.spread,res=cover===0?0:(cover>0)===home?1:-1;
        const odds=home?m.spreadOddsH:m.spreadOddsA;
        const move=L?.spread!=null?Math.sign(m.spread-L.spread)*(home?1:-1):0;// home line falling = market moving toward home
        if(validOdds(odds))spread.push({r:res>0?payout(odds):res<0?-1:0,move});
      }
    }
    if(m?.total!=null){
      const gap=p.total-m.total;
      if(Math.abs(gap)>=cbbGap){
        const over=gap>0,res=f.total===m.total?0:(f.total>m.total)===over?1:-1;
        const odds=over?m.overOdds:m.underOdds;
        const move=L?.total!=null?Math.sign(L.total-m.total)*(over?1:-1):0;
        if(validOdds(odds))total.push({r:res>0?payout(odds):res<0?-1:0,move});
      }
    }
  }
  const ll=(q,y)=>-(y*Math.log(Math.min(Math.max(q,1e-4),1-1e-4))+(1-y)*Math.log(1-Math.min(Math.max(q,1e-4),1-1e-4)));
  const priced=win.filter(x=>x.mkt!=null);
  const games={n:win.length,accuracy:win.length?win.filter(x=>(x.p>.5)===(x.y===1)).length/win.length:null,
    priced:priced.length,ll:priced.length?priced.reduce((s,x)=>s+ll(x.p,x.y),0)/priced.length:null,mktLl:priced.length?priced.reduce((s,x)=>s+ll(x.mkt,x.y),0)/priced.length:null};
  const S=summary(spread),T=summary(total);
  const pass=x=>x.n>=300&&x.lo>0;
  return {start,gap:cbbGap,games,spread:S,total:T,tests:[
    {name:'Spreads, 3+ point gap, at the published line',need:'300+ bets and a 97.5% range above 0% return (95% across both betting tests)',n:S.n,pass:pass(S),done:S.n>=300},
    {name:'Totals, 3+ point gap, at the published line',need:'300+ bets and a 97.5% range above 0% return (95% across both betting tests)',n:T.n,pass:pass(T),done:T.n>=300},
    {name:'Winners, log loss against the de-vigged moneyline',need:'400+ priced games and lower log loss than the market',n:games.priced,pass:games.priced>=400&&games.ll<games.mktLl,done:games.priced>=400}]};
}
