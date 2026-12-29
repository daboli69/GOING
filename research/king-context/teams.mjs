// Team trends before every game, from earlier games only, and how the game ended. DATA=... W=repo OUT=... node teams.mjs
import fs from 'node:fs';const D=process.env.DATA,W=process.env.W,OUT=process.env.OUT;const {teamRows,ATOMS}=await import(W+'/site/nba-trends-core.mjs');
const box=JSON.parse(fs.readFileSync(D+'/box.json')),old=JSON.parse(fs.readFileSync(D+'/old-lines.json')),J=JSON.parse(fs.readFileSync(D+'/trg.json')),T=new Map((Array.isArray(J)?J:J.games).map(r=>[r[0],r]));
const pts={};for(const [,,l] of Object.values(box.p))for(const x of l){const k=x[0]+'|'+x[1];pts[k]=(pts[k]||0)+x[3];}
const cnt=Object.values(box.g).reduce((c,g)=>{c[g[2]]=(c[g[2]]||0)+1;return c;},{});
const games=Object.entries(box.g).filter(([,g])=>cnt[g[2]]>50&&cnt[g[3]]>50).map(([id,[season,date,h,a]])=>{const t=T.get(id),o=old[id];return {id,season,date,h,a,hs:t?.[5]??pts[id+'|'+h],as:t?.[6]??pts[id+'|'+a],sp:(t?t[7]:o?.[0])??null,tot:(t?t[8]:o?.[1])??null,hml:null,aml:null};});
const rows=teamRows(games),src=fs.readFileSync(W+'/site/nba-trends-core.mjs','utf8'),nested=new Set([...src.match(/const NESTED=\[([\s\S]*?)\];/)[1].matchAll(/'(\w+)','(\w+)'/g)].flatMap(([,a,b])=>[a+'|'+b,b+'|'+a]));
const wl=(w,n,z=1.96)=>{const p=w/n,d=1+z*z/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/d;};
const rec=new Map(),form=new Map(),out={},byDay=new Map();for(const r of rows)(byDay.get(r.date)??byDay.set(r.date,[]).get(r.date)).push(r);
const pr=(l,f)=>l.filter(f).length;let g1=[0,0],g2=[0,0];
for(const date of [...byDay.keys()].sort()){const L=byDay.get(date),todo=[];
  for(const r of L){
    const at=ATOMS.map((a,i)=>[a.id,i]).filter(([,i])=>ATOMS[i].test(r)),C=[];const ok=(i,j)=>!nested.has(at[i][0]+'|'+at[j][0]);
    for(let i=0;i<at.length;i++){C.push(at[i][1]);for(let j=i+1;j<at.length;j++){if(!ok(i,j))continue;C.push(at[i][1]*100+at[j][1]+1e4);for(let k=j+1;k<at.length;k++)if(ok(i,k)&&ok(j,k))C.push(at[i][1]*1e4+at[j][1]*100+at[k][1]+1e6);}}
    let best=null;for(const c of C){const x=rec.get(c);if(!x)continue;const n=x[0]+x[1];if(n<40)continue;const b=x[0]/n>=.5,rate=b?x[0]/n:x[1]/n,s=wl(b?x[0]:x[1],n)-.5;if(rate<.6||s<=0)continue;if(!best||s>best.s)best={s,b,rate,n};}
    const f=(form.get(r.team+r.season)||[]),ten=f.slice(-10),o={};
    if(ten.length>=10){o.over=pr(ten,x=>x.over>0);o.under=pr(ten,x=>x.over<0);o.cov=pr(ten,x=>x.cover>0);o.miss=pr(ten,x=>x.cover<0);o.dev=ten.reduce((s,x)=>s+x.dev,0)/10;}
    if(f.length>=15){const w=pr(f,x=>x.over>0),l=pr(f,x=>x.over<0);o.rate=w/(w+l||1);}
    if(f.length>=3){const t=f.slice(-3);o.s3=t.every(x=>x.over>0)?1:t.every(x=>x.over<0)?-1:0;}
    o.mine=best&&[best.b?1:-1,+best.s.toFixed(4)];o.res=[r.over??null,r.cover??null,r.margin??null,r.total??null,r.margin!=null?(pts[r.id+'|'+r.team]??0)+(pts[r.id+'|'+r.opp]??0):null];
    out[r.id+'|'+r.team]=o;todo.push([r,C]);
    if(best&&r.over){const g=r.season<2025?g1:g2;g[(r.over>0)===best.b?0:1]++;}
  }
  for(const [r,C] of todo){if(r.margin==null||r.over==null)continue;if(r.over)for(const c of C){const x=rec.get(c)??rec.set(c,[0,0]).get(c);x[r.over>0?0:1]++;}
    const G=games.idx??(games.idx=new Map(games.map(g=>[g.id,g]))),g=G.get(r.id);(form.get(r.team+r.season)??form.set(r.team+r.season,[]).get(r.team+r.season)).push({over:r.over,cover:r.cover,dev:g.hs+g.as-g.tot});}
}
fs.writeFileSync(OUT+'/teams.json',JSON.stringify(out));console.log(Object.keys(out).length,'team games; page over/under trend right',g1,g2,'with mined',Object.values(out).filter(o=>o.mine).length);
