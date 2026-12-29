import fs from 'node:fs';
const W=process.env.W;const {courtField,courtDefense,pra}=await import(W+'/site/nba-court.mjs');const {leaderShares}=await import(W+'/site/math.mjs');
const d=JSON.parse(fs.readFileSync('nba-2027.json')),L=JSON.parse(fs.readFileSync('lines.json'));const mean=(l,f=x=>x)=>l.reduce((s,x)=>s+f(x),0)/l.length;
const all=Object.entries(d.players).map(([id,[name,pos,,team]])=>{const logs=(d.pg[id]||[]).slice().sort((a,b)=>a[1].localeCompare(b[1]));const a=mean(logs,x=>x[8]),r=mean(logs,x=>x[9]);return {id,name,pos:pos==='G'?a>=3.2?'PG':'SG':pos==='F'?r>=5?'PF':'SF':pos,logs};}).filter(p=>p.logs.length);
const dates=[...new Set(all.flatMap(p=>p.logs.map(l=>l[1])))].sort().filter(x=>x>=(process.env.FROM||'2026-11-02'));
const S=[];
for(const date of dates){
  const asOf=all.map(p=>{const logs=p.logs.filter(l=>l[1]<date&&l[5]>0);return logs.length?{...p,logs,team:logs.at(-1)[2],min:mean(logs,l=>l[5])}:null}).filter(Boolean);
  const games=new Map(),fin=new Map();for(const p of all)for(const l of p.logs)if(l[1]===date){const h=l[4]==='home';games.set(l[0],{id:l[0],h:h?l[2]:l[3],a:h?l[3]:l[2]});if(l[5]>0){fin.set(p.id,{v:pra(l),g:l[0],t:l[2],m:l[5]});const q=asOf.find(z=>z.id===p.id);if(q)q.team=l[2];}}
  const rows=courtField(asOf,[...games.values()],courtDefense(asOf),{statusFor:p=>fin.has(p.id)?null:'Out',runs:10}).rows;
  for(const r of rows){const m=L[date+'|'+r.id];r.mk=m?.Points!=null&&m?.Rebounds!=null?m.Points+m.Rebounds+(m.Assists??mean(r.logs,l=>l[8])):null;r.full=m?.Assists!=null&&r.mk!=null;r.y=fin.get(r.id).v;}
  if(rows.length)S.push({date,rows,best:Math.max(...[...fin.values()].map(x=>x.v)),n:games.size});
}
fs.writeFileSync('slates.json',JSON.stringify(S.map(s=>({...s,rows:s.rows.map(({id,name,team,opp,base,projected,sd,av,mod,mk,full,y,recentMinutes,seasonMinutes,perMinute})=>({id,name,team,opp,base,projected,sd,av,mod,mk,full,y,recentMinutes,seasonMinutes,perMinute}))}))));
const R=S.flatMap(s=>s.rows.map(r=>({...r,date:s.date}))),M=R.filter(r=>r.mk!=null);
console.log('slates',S.length,S[0].date,S.at(-1).date,'rows',R.length,'with market',M.length,'full',M.filter(r=>r.full).length);
const rep=(n,l,f)=>{const e=l.map(r=>r.y-f(r));console.log(n.padEnd(20),'bias',mean(e).toFixed(2),'mae',mean(e,Math.abs).toFixed(3),'rmse',Math.sqrt(mean(e,x=>x*x)).toFixed(3));};
for(const [w,l] of [['all',M],['proj>=28',M.filter(r=>Math.max(r.projected,r.mk)>=28)]]){console.log(w,l.length);rep('current',l,r=>r.projected);rep('market',l,r=>r.mk);rep('half',l,r=>(r.mk+r.projected)/2);rep('season avg',l,r=>r.av);}
