// market line at even money for Points, Rebounds, Assists by date|player (Kalshi, before tip)
import fs from 'node:fs';
const imp=a=>{a=Number(a);return a>0?100/(a+100):-a/(100-a);};
const out={};
for(const f of fs.readdirSync('t').filter(f=>/^parlay-legs-2026/.test(f))){const J=JSON.parse(fs.readFileSync('t/'+f)),U=new Map(J.filter(x=>x.side==='Under').map(x=>[[x.date,x.player,x.stat,x.line,x.provider].join('|'),x.odds??x.price]));for(const x of J){
  if(x.side!=='Over'||!['Points','Rebounds','Assists'].includes(x.stat))continue;
  if(!(Date.parse(x.tip)>Date.parse(x.observedAt||x.capturedAt)))continue;
  const a=imp(x.odds??x.price),b=imp(U.get([x.date,x.player,x.stat,x.line,x.provider].join('|'))??x.pairedPrice);if(!(a>0&&b>0))continue;
  const p=(a+1-b)/2;if(Math.abs(a+b-1)>.12||p<.03||p>.97)continue;
  const k=x.date+'|'+x.player;((out[k]??={})[x.stat]??=[]).push([+x.line,p,x.provider==='Kalshi'?1:0]);
}}
const lg=p=>Math.log(p/(1-p)),res={};
for(const [k,s] of Object.entries(out)){const r={};for(const [st,l] of Object.entries(s)){
  const use=l.some(q=>q[2])?l.filter(q=>q[2]):l;const by=new Map(use.map(q=>[q[0],q[1]]));const a=[...by].sort((x,y)=>x[0]-y[0]);
  const lo=a.filter(q=>q[1]>=.5).at(-1),hi=a.find(q=>q[1]<.5);let m=null;
  if(lo&&hi&&hi[0]>lo[0])m=lo[0]+(hi[0]-lo[0])*lg(lo[1])/(lg(lo[1])-lg(hi[1]));
  if(m!=null)r[st]=m;}
  res[k]=r;}
fs.writeFileSync('lines.json',JSON.stringify(res));
const v=Object.values(res);console.log(v.length,v.filter(r=>r.Points&&r.Rebounds&&r.Assists).length,v.filter(r=>r.Points).length);
