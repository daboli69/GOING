// GOING UP Research Log: nightly measurements from the graded NBA leg tracker.
// Everything here is computed from final results, using only prices that existed before tip-off.
// Forward tests count only games on or after the day each rule was written down, so they cannot be tuned to fit.
import {implied} from './math.mjs';
import {ladderPoints,rawOverChance,overChance,jointChance,normalQuantile,nbaCorrelations} from './fair-ladder.mjs';

export const forwardStart='2026-12-09';
export const avoidTypes=['G','C','I'], holdTypes=['F','L'];
const graded=l=>(l.result==='won'||l.result==='lost');
const returnOf=l=>l.result==='won'?1/implied(l.price)-1:-1;
const logLoss=(p,y)=>{const q=Math.min(.999,Math.max(.001,p));return -(y?Math.log(q):Math.log(1-q));};

export function roiSummary(legs){
  const r=legs.filter(l=>implied(l.price)>0&&implied(l.price)<1).map(returnOf);
  if(!r.length)return {n:0,roi:null,se:null,hit:null};
  const m=r.reduce((a,b)=>a+b,0)/r.length;
  const se=r.length>1?Math.sqrt(r.reduce((a,x)=>a+(x-m)**2,0)/(r.length-1)/r.length):null;
  return {n:r.length,roi:m,se,hit:legs.filter(l=>l.result==='won').length/legs.length};
}
const round=(x,d=4)=>x==null?null:Math.round(x*10**d)/10**d;
const tidy=s=>({n:s.n,roi:round(s.roi),se:round(s.se),hit:round(s.hit)});

// Price at a moment, from the leg's saved price path (legs captured before paths existed have none).
export function priceAt(leg,minute){
  const path=leg.path;
  if(!Array.isArray(path)||!path.length||path[0][0]>minute)return null;
  let price=null;
  for(const [at,odds] of path){if(at<=minute)price=odds;else break;}
  return price;
}

function ladderGroups(legs){
  const groups=new Map();
  for(const l of legs){
    if(l.provider!=='Kalshi')continue;
    const k=[l.date,l.game,l.player,l.stat].join('|');
    const g=groups.get(k)??{date:l.date,game:l.game,player:l.player,team:l.team,stat:l.stat,value:l.value,legs:[]};
    if(!Number.isFinite(g.value)&&Number.isFinite(l.value))g.value=l.value;
    g.legs.push(l);groups.set(k,g);
  }
  return groups;
}
const quotesOf=(legs,priceOf=l=>l.odds??l.price)=>{
  const by=new Map();
  for(const l of legs){
    const price=priceOf(l);if(price==null)continue;
    const q=by.get(l.line)??{line:l.line};
    q[l.side==='Over'?'over':'under']=price;by.set(l.line,q);
  }
  return [...by.values()];
};

// Calibration of Kalshi's two-sided fair chance, by band.
export function calibration(legs){
  const bands=[[0,.1],[.1,.25],[.25,.4],[.4,.6],[.6,.75],[.75,.9],[.9,1]].map(([lo,hi])=>({lo,hi,n:0,fair:0,hit:0}));
  const pairs=new Map();
  for(const l of legs)if(l.provider==='Kalshi'&&graded(l)){
    const k=[l.date,l.game,l.player,l.stat,l.line].join('|');
    (pairs.get(k)??pairs.set(k,{}).get(k))[l.side]=l;
  }
  for(const {Over,Under} of pairs.values()){
    if(!Over||!Under)continue;
    const o=implied(Over.price), u=implied(Under.price);
    if(!(o>0&&o<1&&u>0&&u<1))continue;
    for(const [leg,p] of [[Over,o/(o+u)],[Under,u/(o+u)]]){
      const band=bands.find(b=>p>=b.lo&&p<b.hi);if(!band)continue;
      band.n++;band.fair+=p;band.hit+=leg.result==='won';
    }
  }
  return bands.filter(b=>b.n).map(b=>({lo:b.lo,hi:b.hi,n:b.n,fair:round(b.fair/b.n),hit:round(b.hit/b.n)}));
}

// Each player's result on a normal scale through that player's own closing ladder.
function scores(groups){
  const out=[];
  for(const g of groups.values()){
    if(!Number.isFinite(g.value))continue;
    const points=ladderPoints(quotesOf(g.legs));
    if(points.length<3)continue;
    const below=x=>1-rawOverChance(points,x);
    const u=((g.value>0?below(g.value-.5):0)+below(g.value+.5))/2;
    if(!(u>0&&u<1))continue;
    out.push({...g,points,q:normalQuantile(u)});
  }
  return out;
}
const relationOf=(a,b)=>a.player===b.player?'same player':a.team===b.team?'teammates':'opponents';

export function correlationTable(scored){
  const acc={};
  const byGame=new Map();
  for(const s of scored){const k=s.date+'|'+s.game;(byGame.get(k)??byGame.set(k,[]).get(k)).push(s);}
  for(const list of byGame.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    const a=list[i], b=list[j], pair=[a.stat,b.stat].sort().join('+');
    const o=(acc[relationOf(a,b)]??={})[pair]??={n:0,xy:0,xx:0,yy:0};
    o.n++;o.xy+=a.q*b.q;o.xx+=a.q*a.q;o.yy+=b.q*b.q;
  }
  const table={};
  for(const [rel,pairs] of Object.entries(acc))for(const [pair,o] of Object.entries(pairs))
    (table[rel]??={})[pair]={n:o.n,r:round(o.xy/Math.sqrt(o.xx*o.yy),3)};
  return table;
}
// Correlations the pricer uses: the nightly measurement once a pair has enough games, else the shipped table.
export function pricingTable(measured,minimum=300){
  const out=structuredClone(nbaCorrelations);
  for(const [rel,pairs] of Object.entries(measured||{}))for(const [pair,{n,r}] of Object.entries(pairs))
    if(n>=minimum&&Number.isFinite(r))(out[rel]??={})[pair]=r;
  return out;
}

// Same-player pairs at every quoted line and side: correlated pricing against treating legs as unrelated.
export function pairTest(scored,{since=null,table=nbaCorrelations,limit=150000}={}){
  const byKey=new Map();
  for(const s of scored){if(since&&s.date<since)continue;const k=s.date+'|'+s.game+'|'+s.player;(byKey.get(k)??byKey.set(k,[]).get(k)).push(s);}
  let total=0;
  for(const list of byKey.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)total+=list[i].points.length*list[j].points.length*4;
  // Every combination while the sample is small; an even spread of at most `limit` once it grows.
  const stride=Math.max(1,Math.ceil(total/limit));
  let n=0,copula=0,plain=0,seen=0;
  for(const list of byKey.values())for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    const a=list[i], b=list[j];
    for(const [la] of a.points)for(const [lb] of b.points)for(const sa of ['Over','Under'])for(const sb of ['Over','Under']){
      if(seen++%stride)continue;
      const oa=overChance(a.points,la), ob=overChance(b.points,lb);
      const legA={player:a.player,team:a.team,game:a.game,stat:a.stat,side:sa,chance:sa==='Over'?oa:1-oa};
      const legB={player:b.player,team:b.team,game:b.game,stat:b.stat,side:sb,chance:sb==='Over'?ob:1-ob};
      const hit=(sa==='Over'?a.value>la:a.value<la)&&(sb==='Over'?b.value>lb:b.value<lb);
      copula+=logLoss(jointChance([legA,legB],{table}),hit);plain+=logLoss(legA.chance*legB.chance,hit);n++;
    }
  }
  return {n,copula:n?round(copula/n,5):null,independent:n?round(plain/n,5):null};
}

// DraftKings price against the Kalshi ladder as it stood at the same minute. Needs price paths on both.
export function lagTest(legs,groups,{since=forwardStart}={}){
  const rows=[];
  for(const l of legs){
    if(l.provider!=='DraftKings'||!graded(l)||l.date<since||!Array.isArray(l.path))continue;
    const g=groups.get([l.date,l.game,l.player,l.stat].join('|'));if(!g)continue;
    for(const [minute,odds] of l.path){
      const quotes=quotesOf(g.legs,k=>priceAt(k,minute));
      const points=ladderPoints(quotes);
      const over=overChance(points,l.line);if(over==null)continue;
      const fair=l.side==='Over'?over:1-over, price=implied(odds);
      if(!(price>0&&price<1))continue;
      if(fair-price>=.03){rows.push({...l,price:odds});break;}
    }
  }
  return tidy(roiSummary(rows));
}

export function researchLab(legs,{now=new Date()}={}){
  const done=legs.filter(graded);
  const groups=ladderGroups(done);
  const scored=scores(groups);
  const measured=correlationTable(scored);
  const longshot=l=>l.side==='Over'&&implied(l.price)<.35;
  const typeTest=(types,forward)=>tidy(roiSummary(done.filter(l=>longshot(l)&&types.includes(l.context?.type)&&(forward?l.date>=forwardStart:l.date<forwardStart))));
  const dates=[...new Set(done.map(l=>l.date))].sort();
  return {
    updated:now.toISOString(),forwardStart,
    sample:{legs:done.length,from:dates[0]??null,through:dates.at(-1)??null,ladders:scored.length},
    calibration:calibration(done),
    correlations:measured,
    pairs:{forward:pairTest(scored,{since:forwardStart})},
    types:{
      avoid:{before:typeTest(avoidTypes,false),forward:typeTest(avoidTypes,true)},
      hold:{before:typeTest(holdTypes,false),forward:typeTest(holdTypes,true)}
    },
    lag:lagTest(done,groups)
  };
}
