// Do the trends add anything once the betting lines are in? DATA=... LINES=lines.json W=repo node lines.mjs
import fs from 'node:fs';const D=process.env.DATA;const {leadChances,boards,spreads}=await import(process.env.W+'/site/nba-king-core.mjs');
const A=JSON.parse(fs.readFileSync(D+'/slates-2027.json')),L=JSON.parse(fs.readFileSync(process.env.LINES)),RES=JSON.parse(fs.readFileSync(D+'/res.json')),mean=l=>l.reduce((a,b)=>a+b,0)/l.length;
const name={pts:'Points',reb:'Rebounds',ast:'Assists'},soft=z=>{const m=Math.max(...z),e=z.map(x=>Math.exp(x-m)),s=e.reduce((a,b)=>a+b,0);return e.map(x=>x/s);};
for(const k in boards){const R=RES[k],out={},hit={},sneaky=[0,0,0];let n=0;
 for(const s of A){const b=s.b[k],rows=b.rows,lk=rows.map(r=>{const l=L[s.date+'|'+r[0]];return !l?null:k==='pra'?l.Points!=null&&l.Rebounds!=null&&l.Assists!=null?l.Points+l.Rebounds+l.Assists:null:l[name[k]]??null;});
  if(!b.ids.some(i=>rows.some(r=>r[0]===i)))continue;const best=rows.map((r,i)=>[r[2],i]).sort((x,y)=>y[0]-x[0]).slice(0,10);if(best.filter(([,i])=>lk[i]!=null).length<6)continue;n++;
  const lo=k==='pra'?4:k==='pts'?3.5:1.5,mix=rows.map((r,i)=>lk[i]==null?r[3]:.75*lk[i]+.25*r[3]),p=leadChances(rows.map((r,i)=>({m:mix[i]})),r=>r.m,r=>Math.max(lo,spreads[k]*Math.sqrt(Math.max(1,r.m))));
  const X=rows.map(r=>[...r[5]].map(Number)),h=X.map(x=>x.reduce((t,v,j)=>t+v*R.weights[j+1],0)),T=(q,a,z)=>soft(q.map((v,i)=>a*Math.log(Math.max(1e-4,v))+z*h[i]));
  const own=rows.map(r=>r[2]);for(const [m,q] of Object.entries({'ours corrected':T(own,R.power,0),'ours + trends':T(own,R.weights[0],1),lines:p,'lines corrected':T(p,.85,0),'lines + half trends':T(p,.85,.5),'lines + trends':T(p,R.weights[0],1)})){
   (out[m]??=[]).push(-Math.log(Math.max(.0005,rows.reduce((t,r,i)=>t+(b.ids.includes(r[0])?q[i]:0),0))));const t=q.indexOf(Math.max(...q));hit[m]=(hit[m]||0)+b.ids.includes(rows[t][0]);}
 }
 console.log('==',k,n,'nights');for(const m in out)console.log('  ',m.padEnd(22),mean(out[m]).toFixed(3),'top pick',hit[m]);}
