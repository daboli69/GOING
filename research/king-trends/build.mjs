// box.json + lines -> slates.json: every slate's field with chances, facts and who led. SEASONS=2019,2020 node build.mjs
import fs from 'node:fs';const D=process.env.DATA,W=process.env.W;const {kingSlate,statOf,CONDITIONS}=await import(W+'/site/nba-king-core.mjs');
const box=JSON.parse(fs.readFileSync(D+'/box.json')),old=JSON.parse(fs.readFileSync(D+'/old-lines.json')),J=JSON.parse(fs.readFileSync(D+'/trg.json')),L=new Map((Array.isArray(J)?J:J.games).map(r=>[r[0],[r[7],r[8]]]));for(const i in old)L.set(i,old[i]);
const real=new Set(Object.entries(Object.values(box.g).reduce((c,g)=>{c[g[2]]=(c[g[2]]||0)+1;return c;},{})).filter(([,n])=>n>50).map(([t])=>t));
const all=Object.entries(box.p).map(([id,[name,pos,l]])=>({id,name,pos:pos==='PG'||pos==='SG'?'G':pos==='SF'||pos==='PF'?'F':pos||'F',logs:l.map(x=>{const g=box.g[x[0]],home=g[2]===x[1];return [x[0],g[1],x[1],home?g[3]:g[2],home?'home':'away',x[2],x[3],0,x[5],x[4],x[6],g[0]];}).filter(x=>real.has(x[2])&&real.has(x[3])).sort((a,b)=>a[1]<b[1]?-1:1)}));
for(const season of process.env.SEASONS.split(',').map(Number)){
  const cur=all.map(p=>({p,l:p.logs.filter(l=>l[11]===season),o:p.logs.filter(l=>l[11]<season&&l[11]>=season-3)})).filter(x=>x.l.length),byId=new Map(cur.map(x=>[x.p.id,x.o]));
  const older=(p,opp)=>{const l=(byId.get(p.id)||[]).filter(l=>l[3]===opp&&l[5]>0);return {n:l.length,...Object.fromEntries(Object.keys(statOf).map(k=>[k,l.reduce((s,x)=>s+statOf[k](x)/x[5],0)]))};};
  const dates=[...new Set(cur.flatMap(x=>x.l.map(l=>l[1])))].sort(),out=[];
  for(const date of dates){
    const games=new Map(),act=new Map();for(const x of cur)for(const l of x.l)if(l[1]===date){games.set(l[0],1);if(l[5]>0)act.set(x.p.id,l);}
    if(games.size<3)continue;const G=[...games.keys()].map(id=>({id,h:box.g[id][2],a:box.g[id][3],spread:L.get(id)?.[0]??undefined,total:L.get(id)?.[1]??undefined}));
    const pl=cur.map(x=>({id:x.p.id,name:x.p.name,pos:x.p.pos,team:act.get(x.p.id)?.[2],logs:x.l.filter(l=>l[1]<date)})).filter(p=>p.logs.length);
    const s=kingSlate({...(process.env.TUNE?{tune:JSON.parse(process.env.TUNE)}:{}),date,players:pl,games:G,playing:p=>act.has(p.id),older});
    if(s.rows.length<40)continue;
    const row={date,season,n:games.size,b:{}};
    for(const k in statOf){let best=-1,ids=[];for(const [id,l] of act){const v=statOf[k](l);if(v>best){best=v;ids=[id];}else if(v===best)ids.push(id);}
      row.b[k]={best,ids,names:ids.map(i=>box.p[i][0]),rows:s.rows.map(r=>({r,c:r.s[k].chance})).filter(x=>x.c>.0005||ids.includes(x.r.id)).map(({r,c})=>[r.id,r.name,c,+r.s[k].proj.toFixed(2),statOf[k](act.get(r.id)),CONDITIONS.map(t=>t.test(r,k)?1:0).join('')])};}
    out.push(row);
  }
  fs.writeFileSync((process.env.OUT||D)+`/slates-${season}.json`,JSON.stringify(out));console.log(season,out.length,'slates');
}
