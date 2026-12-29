import fs from 'node:fs';
const {leaderShares}=await import(process.env.W+'/site/math.mjs');const S=JSON.parse(fs.readFileSync('slates.json')).filter(s=>s.rows.length>10),mean=l=>l.reduce((a,b)=>a+b,0)/l.length;
const cut='2026-12-01',tr=S.filter(s=>s.date<cut),te=S.filter(s=>s.date>=cut);
const mu=w=>r=>r.mk==null?r.projected:w*r.mk+(1-w)*r.projected;
const sd=(w,c,m)=>r=>Math.sqrt(w*(r.sd/1.3)**2+(1-w)*c*c*Math.max(4,m(r)));
const nll=(l,m,s)=>mean(l.map(r=>{const q=s(r);return Math.log(q)+.5*((r.y-m(r))/q)**2;}));
const top=(X,has)=>X.flatMap(s=>s.rows).filter(r=>Math.max(r.projected,r.mk??0)>=22&&(!has||r.mk!=null));
for(const wm of [0,.5,.75,1]){const m=mu(wm),T=top(tr,1),V=top(te,1);let b=[9];
 for(let w=0;w<=1.001;w+=.1)for(let c=1.2;c<=2.4;c+=.05){const x=nll(T,m,sd(w,c,m));if(x<b[0])b=[x,+w.toFixed(1),+c.toFixed(2)];}
 console.log('market weight',wm,'fit',b,'later nll',nll(V,m,sd(b[1],b[2],m)).toFixed(4),'| old spread',nll(V,m,r=>r.sd).toFixed(4),'n',T.length,V.length);}
const A={current:[r=>r.projected,r=>r.sd]};for(const wm of [0,.75,1])for(const [w,c] of [[0,1.5],[.2,1.55],[.4,1.6]]){const m=mu(wm);A[`mk${wm} own${w} c${c}`]=[m,sd(w,c,m)];}
for(const [name,X] of [['early',tr],['later',te]]){let base;for(const n in A){const p=X.map(s=>{const sh=leaderShares(s.rows,A[n][0],A[n][1],2000),b=Math.max(...s.rows.map(r=>r.y)),w=s.rows.filter(r=>r.y===b),t=[...s.rows].sort((a,c)=>sh.get(c.id)-sh.get(a.id));let br=0;for(const r of s.rows)br+=(sh.get(r.id)-(r.y===b?1/w.length:0))**2;return [-Math.log(Math.max(.0005,w.reduce((q,r)=>q+sh.get(r.id),0))),br,+w.some(r=>r.id===t[0].id),sh.get(t[0].id),+w.some(r=>t.slice(0,5).includes(r))];});base??=p;const d=p.map((x,i)=>base[i][0]-x[0]),q=mean(d),se=Math.sqrt(mean(d.map(x=>(x-q)**2))/(d.length-1));
 console.log(name,X.length,n.padEnd(18),'ll',mean(p.map(x=>x[0])).toFixed(3),'brier',mean(p.map(x=>x[1])).toFixed(4),'wins',p.reduce((a,x)=>a+x[2],0),'exp',p.reduce((a,x)=>a+x[3],0).toFixed(1),'top5',p.reduce((a,x)=>a+x[4],0),'t',(q/se).toFixed(2));}}
