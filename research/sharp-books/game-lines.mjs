// Fanatics and DraftKings game lines against Pinnacle, Kalshi and Novig. Rules: PREREG.md part C.
//   node research/sharp-books/game-lines.mjs RAW_DIR OUT_DIR SHARD SHARDS
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {imp} from '../../site/quote-core.mjs';

const [raw,out,shard='0',shards='1']=process.argv.slice(2);
const sharp=['pinnacle','kalshi','novig'], mine=['fanatics','draftkings'], mins=s=>Date.parse(s)/60000;
const r4=x=>x==null?null:+x.toFixed(4), plays=[], moves=[], main=[], cover={};
const last=s=>String(s).trim().split(/\s+/).at(-1);   // books shorten the city, never the nickname
const cap=b=>b==='kalshi'||b==='novig'?1.0401:1.12;

// One market -> segments [from, to, first side's price, second side's price, number], the number being the home spread or total.
function segments(m,home,start){
  const first=m.outcomes.find(o=>m.key==='totals'?o.name==='Over':last(o.name)===last(home)), second=m.outcomes.find(o=>o!==first);
  if(!first||!second)return [];
  const events=[];
  [first,second].forEach((o,i)=>{
    for(const s of o.snapshots||[])events.push([mins(s.recorded_at),i,s.price,m.key==='h2h'?0:m.key==='spreads'&&i?-s.point:s.point]);
    if(o.last_seen_at&&mins(o.last_seen_at)<start-1)events.push([mins(o.last_seen_at)+1,i,null,null]);
  });
  for(const s of m.suspensions||[]){events.push([mins(s.suspended_at),2,true]);if(s.reopened_at)events.push([mins(s.reopened_at),2,false]);}
  events.sort((a,b)=>a[0]-b[0]);
  const now=[null,null], segs=[];let pulled=false;
  events.forEach(([t,i,price,point],n)=>{
    if(i===2)pulled=price;else now[i]=price==null?null:[price,point];
    const to=events[n+1]?.[0]??Infinity;
    if(t>=start||to<=t||pulled||!now[0]||!now[1]||!Number.isFinite(now[0][1])||Math.abs(now[0][1]-now[1][1])>1e-9)return;
    segs.push([t,to,now[0][0],now[1][0],now[0][1]]);
  });
  return segs;
}
function game(sport,{e,g}){
  const start=mins(e.commence_time), H=Number(e.home_score), A=Number(e.away_score), base={sport,game:String(e.id),tip:e.commence_time};
  if(!Number.isFinite(H)||!Number.isFinite(A))return;
  const lines=new Map();
  // Pinnacle drops alternate numbers as its main line moves, but the stored history keeps their last price as if still open.
  // An alternate counts only while it was updated no more than 10 minutes before the main line's latest update.
  const isTeam=m=>m.team||/ - /.test(m.description??''), pin=(g.bookmakers||[]).find(b=>b.key==='pinnacle')?.markets||[], mainTimes={}, mainSegs={};
  for(const m of pin)if(m.line_type==='main'&&!m.period&&!isTeam(m)){
    (mainTimes[m.key]??=[]).push(...m.outcomes.flatMap(o=>(o.snapshots||[]).map(s=>mins(s.recorded_at))));mainTimes[m.key].sort((x,y)=>x-y);
    if(m.outcomes.length===2&&['h2h','spreads','totals'].includes(m.key))(mainSegs[m.key]??=[]).push(...segments(m,e.home_team,start));
  }
  const live=(m,segs)=>{
    if(m.line_type!=='alternate')return segs;
    const own=m.outcomes.flatMap(o=>(o.snapshots||[]).map(s=>mins(s.recorded_at))).sort((x,y)=>x-y);
    return segs.map(([a,b,...x])=>{const last=own.findLast(t=>t<=a+1e-6),dead=(mainTimes[m.key]||[]).find(t=>t>last+10);return [a,Math.min(b,dead??Infinity),...x];}).filter(s=>s[1]>s[0]);
  };
  for(const b of g.bookmakers||[]){
    if(!sharp.includes(b.key)&&!mine.includes(b.key))continue;
    for(const m of b.markets||[]){
      if(m.period||isTeam(m)||m.outcomes?.length!==2||!['h2h','spreads','totals'].includes(m.key))continue;
      for(const s of (b.key==='pinnacle'?x=>live(m,x):x=>x)(segments(m,e.home_team,start))){const k=m.key+'|'+s[4],row=lines.get(k)??lines.set(k,{}).get(k);(row[b.key]??=[]).push(s);}
    }
  }
  const found=[];
  for(const [k,row] of lines){
    const [market,text]=k.split('|'), point=Number(text), v=market==='totals'?H+A-point:H-A+point;
    for(const b of mine)if(row[b]){const c=cover[sport+'|'+b+'|'+market]??={lines:0,pinnacle:0,kalshi:0,novig:0};c.lines++;for(const s of sharp)if(row[s])c[s]++;}
    const quote=(b,t)=>row[b]?.findLast(s=>s[0]<=t&&s[1]>t)??null;
    const fair=(b,t)=>{const q=quote(b,t);if(!q)return null;const a=imp(q[2]),z=imp(q[3]),s=a+z;return a==null||z==null||s<.98||s>cap(b)?null:a/s;};
    if(row.pinnacle&&row.fanatics){
      const at=t=>[fair('pinnacle',t),fair('fanatics',t)], a=at(start-180), c=at(start-.01);
      if([...a,...c].every(x=>x!=null))moves.push({...base,market,point,a:a.map(r4),c:c.map(r4)});
    }
    if(v!==0){const q=mainSegs[market]?.findLast(s=>s[0]<=start-60&&s[1]>start-60);
      if(q&&q[4]===point)main.push({...base,market,point,won:v>0?1:0,...Object.fromEntries([...sharp,...mine].map(s=>[s,r4(fair(s,start-60))]))});}
    if(v===0)continue;                                  // a push returns the stake
    for(const b of mine){
      if(!row[b]||!sharp.some(s=>row[s]))continue;
      const times=[...new Set([b,...sharp].flatMap(x=>(row[x]||[]).map(s=>Math.max(s[0],start-1440))))].filter(t=>t<=start-60).sort((x,y)=>x-y);
      for(const i of [0,1]){
        const flip=x=>x==null?null:i?1-x:x, best={};
        for(const t of times){
          const q=quote(b,t);if(!q)continue;
          const price=imp(q[2+i]);if(price==null||price<.1||price>.9)continue;
          const f=sharp.map(s=>flip(fair(s,t))), have=f.filter(x=>x!=null);if(!have.length)continue;
          const rules={pinnacle:f[0],kalshi:f[1],novig:f[2],average:have.length>1?have.reduce((x,y)=>x+y,0)/have.length:null};
          for(const [rule,x] of Object.entries(rules))for(const min of [.0001,.01,.02]){
            const id=rule+'|'+min;
            if(x==null||best[id]||x-price<min-1e-9||x-price>.1)continue;
            const later=quote(b,t+1);if(!later||imp(later[2+i])>price+1e-9)continue;
            best[id]=1;
            found.push({...base,market,point,side:i,book:b,rule,min,t,lead:Math.round(start-t),american:q[2+i],price:r4(price),gap:r4(x-price),
              close:Object.fromEntries(sharp.map(s=>[s,r4(flip(fair(s,start-.01)))])),won:(v>0)===(i===0)?1:0});
          }
        }
      }
    }
  }
  found.sort((x,y)=>x.t-y.t||y.gap-x.gap);
  const seen=new Set();
  for(const p of found){const k=[p.market,p.side,p.book,p.rule,p.min].join('|');if(!seen.has(k)){seen.add(k);plays.push(p);}}
}
const files=readdirSync(raw).filter(f=>f.endsWith('.json.gz')).sort().filter((_,i)=>i%Number(shards)===Number(shard));
for(const f of files)try{game(f.slice(0,3),JSON.parse(gunzipSync(readFileSync(raw+'/'+f))));}catch(err){console.log(f,err.stack);}
writeFileSync(`${out}/gl-${shard}.json`,JSON.stringify({plays,moves,main,cover}));
console.log(shard,files.length,'games',plays.length,'plays',moves.length,'moves');
