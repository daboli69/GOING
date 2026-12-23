// Jackpot v3 checks on real Fanatics prices and results, Dec 16-22 2026 (seven nights: the whole Fanatics archive so far).
//   node research/jackpot-v3/replay.mjs DIR     DIR: tracker files fanatics-nba-props-DATE.json and parlay-legs-DATE-NNN.json
// Every price is read an hour before the night's first tip. Results come from each player's actual stat, so every line can be graded.
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {bookChance} from '../../site/market-chance.mjs';
import {imp,dec,normName} from '../../site/quote-core.mjs';
import {buildTickets} from '../../site/ticket-core.mjs';
const dir=process.argv[2], names=readdirSync(dir), J=n=>JSON.parse(readFileSync(join(dir,n)));
const at=(path,t,i=1)=>{let v=null;for(const p of path||[]){if(p[0]>t)break;v=p[i]??null;}return v;};
const M={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'Threes'}, days=['16','17','18','19','20','21','22'].map(d=>'2026-12-'+d);
export const nights=[];
for(const day of days){
  const rows=names.filter(n=>n.startsWith('parlay-legs-'+day)).flatMap(J), fan=J('fanatics-nba-props-'+day+'.json');
  const T=Math.min(...fan.map(o=>Date.parse(o.iso)/6e4))-60, value=new Map(), ref=new Map();
  for(const r of rows){
    const who=[r.game,normName(r.name),r.stat].join('|');
    if(Number.isFinite(r.value)&&['won','lost'].includes(r.result))value.set(who,r.value);
    const p=at(r.path,T);if(p!=null&&['Kalshi','DraftKings'].includes(r.provider)){const k=who+'|'+Number(r.line);(ref.get(k)??ref.set(k,{}).get(k))[r.provider+r.side]=p;}
  }
  const legs=[], newest=new Map(), last=o=>{let v=-1;for(const p of o.path){if(p[0]>T)break;v=p[0];}return v;};
  // The archive never says a line came down. One whose price sat still for 90 minutes while the player's other lines moved is left out.
  for(const o of fan){const k=[o.game,o.player,o.market].join('|');newest.set(k,Math.max(newest.get(k)??-1,last(o)));}
  for(const o of fan){
    if(last(o)<newest.get([o.game,o.player,o.market].join('|'))-90)continue;
    const stat=M[o.market];if(!stat||Date.parse(o.iso)/6e4<=T)continue;
    const line=o.kind==='milestone'?o.line-.5:o.line, who=[o.game,normName(o.player),stat].join('|'), v=value.get(who);
    if(line%1!==.5||v==null)continue;
    for(const [side,i] of [['Over',1],['Under',2]]){
      const price=at(o.path,T,i), old=at(o.path,T-240,i), h1=at(o.path,T-60,i), h15=at(o.path,T-90,i);if(price==null)continue;
      const r=ref.get(who+'|'+line)||{}, K=r['Kalshi'+side], D=r['DraftKings'+side], K2=r['Kalshi'+(side==='Over'?'Under':'Over')], a=imp(K), b=imp(K2);
      const curve=[K!=null&&bookChance(K,'Kalshi'),D!=null&&bookChance(D,'DraftKings')].filter(Number.isFinite);
      legs.push({day,matchup:o.game,player:o.player,market:stat,line,side,american:Number(price),old,h1,h15,own:bookChance(price,'Fanatics'),
        avg:curve.length?curve.reduce((x,y)=>x+y,0)/curve.length:null,mid:a!=null&&b!=null&&a+b-1<=.04?(a+1-b)/2:null,won:side==='Over'?v>line:v<line});
    }
  }
  nights.push({day,T,legs});
}
const all=nights.flatMap(n=>n.legs), mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const ll=(p,y)=>{p=Math.min(.999,Math.max(.001,p));return -(y?Math.log(p):Math.log(1-p));};
function paired(rows,f,g){const by={};for(const r of rows)(by[r.matchup]??=[]).push(ll(f(r),r.won)-ll(g(r),r.won));const t=Object.values(by).map(a=>a.reduce((s,x)=>s+x,0)),n=rows.length,m=t.reduce((s,x)=>s+x,0)/n;
  return {gain:m,t:m/(Math.sqrt(t.reduce((s,x)=>s+(x-mean(t))**2,0)*t.length/(t.length-1))/n)};}
console.log(all.length,'Fanatics legs with results;',new Set(all.map(l=>l.matchup)).size,'games;',(100*all.filter(l=>l.avg==null).length/all.length).toFixed(0)+'% have no outside price at that line');
const band=all.filter(l=>l.american>=-400&&l.american<=400);
console.log('\nWhich chance predicts best? (legs -400 to +400; log loss, lower is better)');
for(const [n,rows] of [['no outside price',band.filter(l=>l.avg==null)],['outside price',band.filter(l=>l.avg!=null)],['tight Kalshi midpoint too',band.filter(l=>l.avg!=null&&l.mid!=null)]]){
  const s=k=>rows.every(r=>r[k]!=null)?`${k} ${mean(rows.map(r=>ll(r[k],r.won))).toFixed(4)} (says ${(100*mean(rows.map(r=>r[k]))).toFixed(1)}%)`:'';
  console.log(` ${n}: n=${rows.length} hit ${(100*mean(rows.map(r=>+r.won))).toFixed(1)}% |`,['own','avg','mid'].map(s).filter(Boolean).join(' | '));}
const two=band.filter(l=>l.avg!=null), three=two.filter(l=>l.mid!=null), f=x=>`${(x.gain*1000).toFixed(2)}e-3 (t ${x.t.toFixed(1)})`;
console.log(' gain avg over own',f(paired(two,r=>r.own,r=>r.avg)),'| gain mid over avg',f(paired(three,r=>r.avg,r=>r.mid)));
const gap=(k,lo,hi)=>{const r=band.filter(l=>l[k]!=null&&l[k]-imp(l.american)>=lo&&l[k]-imp(l.american)<hi);return r.length?`n=${r.length} says ${(100*mean(r.map(l=>l[k]))).toFixed(1)} hit ${(100*mean(r.map(l=>+l.won))).toFixed(1)} price ${(100*mean(r.map(l=>imp(l.american)))).toFixed(1)}`:'none';};
console.log('\nLegs Fanatics seems to underprice, by gap to the Kalshi midpoint:');for(const [a,b] of [[-.1,-.02],[-.02,0],[0,.02],[.02,.05],[.05,.1],[.1,1]])console.log(` ${a*100} to ${b*100} pts:`,gap('mid',a,b));
console.log('\nFive tickets a night, no shared player, one leg per game, +2000 or longer:');
// The search only needs legs that give up little chance for their price: the 160 most efficient a night.
const best=pool=>pool.sort((a,b)=>Math.log(a.fair)/Math.log(dec(a.american))-Math.log(b.fair)/Math.log(dec(b.american))).reverse().slice(0,160);
const variants={'today: any leg, own price if no other':[l=>l.avg??l.own,l=>true],'outside price required':[l=>l.avg,l=>l.avg!=null],'Kalshi midpoint first, outside price required':[l=>l.mid??l.avg,l=>l.avg!=null],
  '  same, and gap under 10 pts':[l=>l.mid??l.avg,l=>l.avg!=null&&(l.mid??l.avg)-imp(l.american)<.1],'Kalshi midpoint only':[l=>l.mid,l=>l.mid!=null],
  'outside price; signals of a 2+ pt gap only':[l=>l.avg,l=>l.avg!=null&&l.avg-imp(l.american)>=.02],
  'outside price, Fanatics price 1 hour old':[l=>l.avg,l=>l.avg!=null&&l.h1!=null,l=>l.h1],'outside price, Fanatics price 90 min old':[l=>l.avg,l=>l.avg!=null&&l.h15!=null,l=>l.h15],
  'outside price, Fanatics price 4 hours old':[l=>l.avg,l=>l.avg!=null&&l.old!=null,l=>l.old]};
for(const target of [22,23,24,25])variants[`outside price, 1 hour old, aim for +${(target-1)*100}`]=[l=>l.avg,l=>l.avg!=null&&l.h1!=null,l=>l.h1,target];
for(const target of [22,23])variants[`outside price, current, aim for +${(target-1)*100}`]=[l=>l.avg,l=>l.avg!=null,null,target];
for(const [name,[ch,ok,px,target=21]] of Object.entries(variants)){
  let n=0,stated=0,hit=0,won=0,exp=0,ent=0,short=0;const odds=[];
  for(const N of nights){let pool=N.legs.filter(l=>ok(l)&&l.american>=-400&&l.american<=400).map(l=>({...l,fair:ch(l),gap:0,now:l.american,american:Number(px?px(l):l.american)})).filter(l=>l.fair>.05&&l.fair<.95&&l.american>=-400&&l.american<=400);pool=best(pool);
    for(let e=0;e<5;e++){const [t]=buildTickets(pool,{minDecimal:target,minLegs:3,maxLegs:6,stake:1,fanCash:false,cents:0,top:1,beam:3,step:.04,groupOf:x=>x.matchup});if(!t)break;
      const L=t.legs.map(x=>pool.find(l=>l.player===x.player&&l.market===x.market&&l.line===x.line&&l.side===x.side));ent++;exp+=t.chance;won+=L.every(l=>l.won);
      const d=L.reduce((a,l)=>a*dec(l.now),1);odds.push(d);short+=d<21;for(const l of L){n++;stated+=l.fair;hit+=l.won;}
      const used=new Set(L.map(l=>l.player));pool=pool.filter(l=>!used.has(l.player));}}
  console.log(` ${name.padEnd(48)} entries ${ent} won ${won} (says ${exp.toFixed(2)}) | legs ${n} hit ${hit} vs ${stated.toFixed(1)} stated = ${(hit/stated).toFixed(2)} | real odds under +2000: ${short}, median real odds +${Math.round((odds.sort((a,b)=>a-b)[odds.length>>1]-1)*100)}`);
}
