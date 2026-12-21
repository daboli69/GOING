// Walk-forward backtest of the ticket builder on the tracked NBA history (Nov 13 - Dec 20).
//   node research/parlay-v2/backtest.mjs DIR_WITH_parlay-legs-*.json
// At 60 minutes before each game's tip it takes DraftKings' price at that minute and Kalshi's midpoint at that minute, builds tickets one
// per game with site/ticket-core.mjs, and grades them with the real results. The chance is the market's, so nothing is fitted:
// there is no training window to leak from. Baselines build tickets for the same payout from (a) legs ranked by season hit rate (the
// "stats-first" way the old auto pick tools chose) and (b) random legs. Voided legs drop out of a ticket and its payout is recomputed.
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {at,implied} from '../../scripts/book-lag.mjs';
import {buildTickets} from '../../site/ticket-core.mjs';

const dir=process.argv[2], LEAD=60, SPREAD=.04;
const legs=readdirSync(dir).filter(n=>/^parlay-legs-\d{4}-\d{2}-\d{2}-\d+\.json$/.test(n)).flatMap(n=>{try{return JSON.parse(readFileSync(join(dir,n)));}catch{return [];}});
const minute=iso=>Date.parse(iso)/60000;
const pairs=new Map(), dk=[];
for(const l of legs){
  if(!Array.isArray(l.path)||!l.path.length)continue;
  const key=[l.game,l.player,l.stat,Number(l.line)].join('|');
  if(l.provider==='Kalshi')(pairs.get(key)??pairs.set(key,{}).get(key))[l.side]=l;
  else if(l.provider==='DraftKings')dk.push({key,l});
}
const seen=new Set(), quotes=[];
for(const {key,l} of dk){
  const id=key+'|'+l.side;if(seen.has(id))continue;seen.add(id);
  if(!['won','lost','void'].includes(l.result))continue;
  const pair=pairs.get(key);if(!pair?.Over||!pair?.Under)continue;
  const t=minute(l.tip)-LEAD, o=implied(at(pair.Over.path,t)), u=implied(at(pair.Under.path,t)), b=at(l.path,t);
  if(o==null||u==null||b==null||o+u-1>SPREAD)continue;
  const mid=(o+1-u)/2, fair=l.side==='Over'?mid:1-mid, p=implied(b);
  if(p==null||fair<=.02||fair>=.98)continue;
  const f=l.form?.season;
  quotes.push({status:'ok',sport:'NBA',book:'DraftKings',date:l.date,matchup:l.game,game:l.game,player:l.name,market:l.stat,line:Number(l.line),side:l.side,american:Number(String(b).replace('+','')),
    fair,gap:fair-p,result:l.result,season:f?.n>=15?f.rate:null,flags:[]});
}
console.log(`${legs.length} tracked legs -> ${quotes.length} gradable DraftKings legs with a tight Kalshi midpoint, ${new Set(quotes.map(q=>q.date)).size} days, ${new Set(quotes.map(q=>q.game)).size} games`);

const dec=a=>a>0?1+a/100:1+100/-a;
function settle(t){ // cash stake 1: returns {hit, ret}
  let d=1,lost=false;
  for(const l of t.legs){const q=l.q;if(q.result==='lost')lost=true;else if(q.result==='won')d*=dec(q.american);}
  return {hit:!lost,ret:lost?0:d};
}
function rank(arr,key,seed){ // baselines reuse the DP by swapping the chance it maximizes
  return arr.map(q=>({...q,fair:key(q)}));
}
let rng=12345;const rand=()=>(rng=(rng*1664525+1013904223)%4294967296)/4294967296;
const byDate=new Map();for(const q of quotes)(byDate.get(q.date)??byDate.set(q.date,[]).get(q.date)).push(q);
const targets=[['about +300',4],['about +600',7],['about +1000',11]];   // payout multiple for a $1 cash stake
const methods={
  'market fair chance (GOING)':(arr)=>arr,
  'season hit rate (stats-first)':(arr)=>rank(arr.filter(q=>q.season!=null),q=>Math.min(.97,Math.max(.03,q.season))),
  'random legs':(arr)=>rank(arr,()=>.3+.4*rand())
};
const out={};
for(const [tname,mult] of targets){
  for(const [mname,pick] of Object.entries(methods)){
    const rows=[];
    for(const [date,arr] of [...byDate].sort()){
      const pool=pick(arr.filter(q=>q.fair>=.3&&q.fair<=.93));
      const tickets=buildTickets(pool,{stake:1,target:mult,fanCash:false,maxLegs:6,top:3,cents:3,groupOf:q=>q.game});
      for(const t of tickets){
        // the DP ranked on `fair`; the TRUE market chance is what we compare to, so recover it from the leg
        const legsQ=t.legs.map(l=>arr.find(q=>q.player===l.player&&q.market===l.market&&q.line===l.line&&q.side===l.side));
        const mkt=legsQ.reduce((a,q)=>a*q.fair,1);
        const s=settle({legs:legsQ.map(q=>({q}))});
        rows.push({date,legs:t.legCount,mkt,hit:s.hit?1:0,ret:s.ret});
      }
    }
    out[tname+' | '+mname]=rows;
  }
}
// day-clustered bootstrap
function boot(rows,f,B=2000){const days=[...new Set(rows.map(r=>r.date))];const by=new Map(days.map(d=>[d,rows.filter(r=>r.date===d)]));
  const est=[];for(let b=0;b<B;b++){const s=[];for(let i=0;i<days.length;i++)s.push(...by.get(days[Math.floor(rand()*days.length)]));est.push(f(s));}
  est.sort((a,b)=>a-b);return [est[Math.floor(B*.025)],est[Math.floor(B*.975)]];}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
console.log('\nmethod'.padEnd(52),'tickets','legs','mkt chance','hit rate','  hit 95% CI','  ROI (stake 1)  95% CI');
for(const [name,rows] of Object.entries(out)){
  if(!rows.length){console.log(name.padEnd(51),'none');continue;}
  const h=mean(rows.map(r=>r.hit)),hc=boot(rows,s=>mean(s.map(r=>r.hit))),roi=mean(rows.map(r=>r.ret))-1,rc=boot(rows,s=>mean(s.map(r=>r.ret))-1);
  console.log(name.padEnd(51),String(rows.length).padStart(5),mean(rows.map(r=>r.legs)).toFixed(1).padStart(5),(mean(rows.map(r=>r.mkt))*100).toFixed(1).padStart(8)+'%',(h*100).toFixed(1).padStart(8)+'%',`  [${(hc[0]*100).toFixed(1)}, ${(hc[1]*100).toFixed(1)}]`,(roi*100).toFixed(1).padStart(8)+'%',` [${(rc[0]*100).toFixed(0)}, ${(rc[1]*100).toFixed(0)}]`);
}
