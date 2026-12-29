// res.json + slates -> site/nba-king-trends-data.mjs (tested trends, weights, plain facts) and site/nba-king-versus.mjs (games against each team).
import fs from 'node:fs';const D=process.env.DATA,W=process.env.W;const {CONDITIONS,boards,statOf}=await import(W+'/site/nba-king-core.mjs');
const RES=JSON.parse(fs.readFileSync(D+'/res.json')),S=[2019,2020,2021,2022,2023,2024,2025,2026,2027].flatMap(y=>JSON.parse(fs.readFileSync(D+`/slates-${y}.json`))),r=(x,n=1)=>+x.toFixed(n),out={from:'2018-19',to:S.at(-1).date,nights:S.length,older:S.filter(s=>s.season<2025).length,newer:S.filter(s=>s.season>=2025).length,boards:{}};
for(const k in boards){const R=RES[k],rank={first:0,five:0,fifteen:0,rest:0},dow=[...Array(7)].map(()=>({n:0,win:0,sum:0,out:0}));let n=0,sum=0;
 for(const s of S){const b=s.b[k],o=[...b.rows].sort((x,y)=>y[2]-x[2]),at=o.findIndex(x=>b.ids.includes(x[0])),d=dow[new Date(s.date+'T12:00Z').getUTCDay()];n++;sum+=b.best;d.n++;d.sum+=b.best;
  rank[at===0?'first':at>0&&at<5?'five':at>0&&at<15?'fifteen':'rest']++;if(at===0)d.win++;if(at<0||at>4)d.out++;}
 out.boards[k]={power:r(R.power,3),weights:{power:r(R.weights[0],3),...Object.fromEntries(CONDITIONS.map((c,i)=>[c.id,r(R.weights[i+1],3)]))},best:r(sum/n),rank:Object.fromEntries(Object.entries(rank).map(([a,v])=>[a,r(v/n,3)])),days:dow.map(d=>({n:d.n,win:r(d.win/d.n,3),out:r(d.out/d.n,3),best:r(d.sum/d.n)})),later:R.later,
  trends:R.rows.map(t=>({id:t.id,share:r(t.a/t.n,3),usual:r(t.e/t.n,3),lift:r(t.a/t.e,2),share2:r(t.a2/t.n2,3),usual2:r(t.e2/t.n2,3),lift2:r(t.a2/Math.max(.1,t.e2),2),...(t.ok?{ok:1}:t.fdr?{once:1}:{})}))};}
fs.writeFileSync(W+'/site/nba-king-trends-data.mjs','// Made by research/king-trends/publish.mjs. Do not edit by hand.\nexport default '+JSON.stringify(out)+';\n');
const box=JSON.parse(fs.readFileSync(D+'/box.json')),v={};
for(const [id,[,,logs]] of Object.entries(box.p)){if(!logs.some(l=>box.g[l[0]][0]===2027))continue;
 for(const [g,t,m,pts,reb,ast] of logs){const G=box.g[g];if(G[0]>=2027||G[0]<2024||!(m>0))continue;const o=G[2]===t?G[3]:G[2],x=(v[id]??={})[o]??=[0,0,0,0];x[0]++;x[1]+=pts/m;x[2]+=reb/m;x[3]+=ast/m;}}
for(const id in v)for(const o in v[id])v[id][o]=v[id][o].map((n,i)=>i?+n.toFixed(2):n);
fs.writeFileSync(W+'/site/nba-king-versus.mjs','// Games against each team in the last three seasons (2023-24 to 2025-26): [games, points, rebounds, assists], each game per minute and added up.\n// Made by research/king-trends/publish.mjs. Do not edit by hand.\nexport default JSON.parse('+JSON.stringify(JSON.stringify(v))+');\n');
