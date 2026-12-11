import {readFileSync,writeFileSync} from 'node:fs';
const S=process.argv[2];
const map={GS:'GSW',NO:'NOP',NY:'NYK',SA:'SAS',UTAH:'UTA',WSH:'WAS'};const k=x=>map[x]||x;
const tips=JSON.parse(readFileSync(S+'/tips.json'));
const g=JSON.parse(readFileSync(S+'/meta/meta-KXNBAGAME.json'));
const ev={};for(const m of g)(ev[m.e]??=[]).push(m);
const games=[];let miss=0;
for(const [e,ms] of Object.entries(ev)){
  const suf=ms.map(m=>m.t.split('-').pop());const tail=e.split('-')[1].slice(7);
  const [a,h]=tail.startsWith(suf[0])?[suf[0],suf[1]]:[suf[1],suf[0]];
  const c=tips.filter(t=>k(t.a)===a&&k(t.h)===h);
  const occ=Date.parse(ms[0].occ);
  c.sort((x,y)=>Math.abs(Date.parse(x.start)-occ+3*36e5)-Math.abs(Date.parse(y.start)-occ+3*36e5));
  if(!c.length||Math.abs(Date.parse(c[0].start)-occ+3*36e5)>3*864e5){miss++;continue;}
  games.push({ev:e.split('-')[1],a,h,espn:c[0].id,tip:c[0].start,date:e.split('-')[1].slice(0,7)});
}
console.log(games.length,'matched',miss,'missing');
writeFileSync(S+'/games.json',JSON.stringify(games));
// candle list
const list=[];const gi=Object.fromEntries(games.map(x=>[x.ev,x]));
for(const s of ['KXNBAGAME','KXNBASPREAD','KXNBATOTAL','KXNBATEAMTOTAL','KXNBA1HSPREAD','KXNBA1HTOTAL','KXNBA1QSPREAD','KXNBA1QTOTAL']){
  for(const m of JSON.parse(readFileSync(S+'/meta/meta-'+s+'.json'))){const G=gi[m.e.split('-')[1]];if(G)list.push({ticker:m.t,start:G.tip});}
}
writeFileSync(S+'/list.json',JSON.stringify(list));console.log(list.length);
