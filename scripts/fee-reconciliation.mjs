// Pick record under the old and the current Kalshi fee rule, from the same saved picks. Reads only; writes nothing. Method and sources: docs/kalshi-fees.md.
//   node scripts/fee-reconciliation.mjs <folder with picks-*.json and, if wanted, *parlay-legs-*.json> [--legs]
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {add,blank,breakeven,edgeOverPrice,edgeT,grossRoi,impliedProb,kalshiFee,kalshiOrderFee,roi,roiRange,toolLabel} from '../site/track-core.mjs';

const [dir,flag]=process.argv.slice(2);
if(!dir){console.error('Usage: node scripts/fee-reconciliation.mjs <tracker folder> [--legs]');process.exit(1);}
const files=await readdir(dir), read=async f=>JSON.parse(await readFile(join(dir,f),'utf8'));
const load=async pattern=>{const out=[];for(const f of files.filter(f=>pattern.test(f)).sort())for(const x of await read(f))out.push(x);return out;};
const p1=x=>x==null?'—':(100*x).toFixed(2)+'%', range=s=>{const r=roiRange(s);return r?r.map(p1).join(' to '):'—';};
const sum=(rows,fee)=>rows.reduce((s,p)=>add(s,p,null,fee),blank());
const line=(name,rows)=>{
  const a=sum(rows,kalshiFee), b=sum(rows,kalshiOrderFee);
  if(!a.stake)return;
  console.log('| '+[name,a.stake,p1(grossRoi(b)),a.units.toFixed(1),b.units.toFixed(1),p1(roi(a)),p1(roi(b)),range(a),range(b),p1(breakeven(a)),p1(breakeven(b)),
    (100*edgeOverPrice(a)).toFixed(2),(100*edgeOverPrice(b)).toFixed(2),edgeT(a)?.toFixed(1)??'—',edgeT(b)?.toFixed(1)??'—'].join(' | ')+' |');
};
const head=title=>console.log(`\n### ${title}\n\n| Group | Priced | ROI before fees | Units, old | Units, new | ROI, old | ROI, new | 95% range, old | 95% range, new | Break-even, old | Break-even, new | Extra wins per 100, old | new | t, old | t, new |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
const by=(rows,key)=>{const m=new Map();for(const r of rows)for(const k of [key(r)].flat())(m.get(k)??m.set(k,[]).get(k)).push(r);return [...m].sort((a,b)=>String(a[0]).localeCompare(String(b[0])));};

const picks=await load(/^picks-\d{4}-\d\d\.json$/), kalshi=picks.filter(p=>p.provider==='Kalshi'), band=p=>{const x=impliedProb(p.odds);return x==null?'No price':['0 to 10c','10 to 25c','25 to 50c','50 to 75c','75 to 90c','90c and up'][[.1,.25,.5,.75,.9,1.01].findIndex(b=>x<b)];};
head('Pick record');line('Every priced pick',picks);line('Kalshi prices',kalshi);line('Other prices',picks.filter(p=>p.provider!=='Kalshi'));
head('Kalshi picks by tool');for(const [t,rows] of by(kalshi,p=>Object.keys(p.tools||{})))line(toolLabel(t),rows);
head('Kalshi picks by month');for(const [m,rows] of by(kalshi,p=>p.date.slice(0,7)))line(m,rows);
head('Kalshi picks by price');for(const [b,rows] of by(kalshi,band))line(b,rows);
console.log('\n### Order size: ROI of the Kalshi picks\n\n| Order | ROI |\n|---|---|');
for(const n of [1,10,25,100,1000])console.log(`| ${n} contract${n>1?'s':''}, order rounded up to the cent | ${p1(roi(sum(kalshi,P=>kalshiOrderFee(P,n))))} |`);
console.log(`| No rounding | ${p1(roi(sum(kalshi,P=>.07*P*(1-P))))} |`);
if(flag==='--legs')for(const [name,pattern] of [['NBA parlay legs',/^parlay-legs-\d.*\.json$/],['NFL parlay legs',/^nfl-parlay-legs-\d.*\.json$/]]){head(name);for(const [k,rows] of by(await load(pattern),p=>p.provider||'No source'))line(k,rows);}
