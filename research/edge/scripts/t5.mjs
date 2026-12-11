import {readFileSync,writeFileSync} from 'node:fs';
import {jointChance,nbaCorrelations} from '../../../site/fair-ladder.mjs';
const R='raw/';
const combos=Object.values(JSON.parse(readFileSync(R+'t5-trades.json'))).filter(c=>c.trades?.length);
const C={...JSON.parse(readFileSync(R+'candles-picks.json')),...JSON.parse(readFileSync(R+'candles-t5.json'))};
const stat={KXNBAPTS:'Points',KXNBAREB:'Rebounds',KXNBAAST:'Assists',KXNBA3PT:'Threes'};
const M=new Map();for(const s of Object.keys(stat))for(const m of JSON.parse(readFileSync(R+'markets-'+s+'.json')))M.set(m.t,{...m,stat:stat[s]});
const nba=JSON.parse(readFileSync(R+'nba-2027.json'));
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'').replace(/(jr|sr|ii|iii|iv)$/,'');
const teamOf=new Map();for(const [pid,v] of Object.entries(nba.players))teamOf.set(norm(v[0]),v[3]);
function teamFromTicker(tk){const [,g,p]=tk.split('-');const gm=g.slice(7);const a=gm.slice(0,gm.length/2|0),b=gm.slice(gm.length/2|0);for(const t of [a,b,gm.slice(0,2),gm.slice(-2)])if(p.startsWith(t))return t;return '?'+p.slice(0,3);}
const fee=P=>Math.ceil(0.07*P*(1-P)*100-1e-9)/100;
function mid(c,t){ // proportional de-vig at last two-sided candle ending <= t+60, within 15 min
  let best=null;for(const x of c||[]){if(x[0]>t+60)break;if(x[1]!=null&&x[2]!=null&&x[1]>0&&x[2]<1&&x[1]<x[2])best=x;}
  if(!best||t-best[0]>900)return null;const a=best[2],n=1-best[1];return a/(a+n);
}
const rows=[];
for(const c of combos){
  const legs=c.legs.split(','),sides=c.sides.split(',');
  for(const [time,yp,count,taker] of c.trades){
    const t=Date.parse(time)/1000;let ok=true;const L=[];
    legs.forEach((tk,i)=>{const m=M.get(tk);const p=mid(C[tk],t);if(!m||p==null){ok=false;return;}
      const name=m.sub.split(':')[0];const over=sides[i]==='yes';
      L.push({chance:over?p:1-p,side:over?'Over':'Under',player:norm(name),team:teamFromTicker(tk),game:m.e,stat:m.stat});});
    if(!ok)continue;
    const fair=jointChance(L,{draws:60000}),ind=L.reduce((p,l)=>p*l.chance,1);
    const cost=taker==='yes'?yp:1-yp;const fv=taker==='yes'?fair:1-fair, iv=taker==='yes'?ind:1-ind;
    const won=(c.res==='yes')===(taker==='yes');const f=fee(cost);
    rows.push({combo:c.t,game:legs[0].split('-')[1],n:legs.length,taker,yp,count,fair,ind,cost,valueFair:fv-cost-f,valueInd:iv-cost-f,won:c.res==='scalar'?null:won,res:c.res,
      sameP:new Set(L.map(l=>l.player)).size<L.length});
  }
}
writeFileSync(R+'t5-rows.json',JSON.stringify(rows));
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
console.log('trade rows',rows.length,'combos',new Set(rows.map(r=>r.combo)).size,'games',new Set(rows.map(r=>r.game)).size);
const Y=rows.filter(r=>r.taker==='yes');
console.log('YES-taker trades',Y.length,'mean yes price %.4f, pricer fair %.4f, independent %.4f'.replace(/%\.4f/g,()=>'X'),mean(Y.map(r=>r.yp)).toFixed(4),mean(Y.map(r=>r.fair)).toFixed(4),mean(Y.map(r=>r.ind)).toFixed(4));
console.log('YES price / fair ratio (median)',[...Y.map(r=>r.yp/r.fair)].sort((a,b)=>a-b)[Y.length>>1].toFixed(3));
const G=rows.filter(r=>r.won!=null);
console.log('combo results: mean YES price over traded rows %.4f, pricer %.4f, independent %.4f, YES hit rate %.4f'.replace(/%\.4f/g,'X'),mean(G.map(r=>r.yp)).toFixed(4),mean(G.map(r=>r.fair)).toFixed(4),mean(G.map(r=>r.ind)).toFixed(4),mean(G.map(r=>r.res==='yes'?1:0)).toFixed(4));
