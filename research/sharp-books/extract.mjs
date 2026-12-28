// One finished game's stored prices -> compact rows for analyze.py. Rules: PREREG.md.
// TIGHT=novig holds Novig to Kalshi's 4-cent limit (added after the first read, as a fairness check).
//   node research/sharp-books/extract.mjs RAW_DIR OUT_DIR SHARD SHARDS
// props: fair Over chance per source at 60 and 180 minutes and at the start, with the result.
// plays: Fanatics and DraftKings prices 2 to 10 points below each source's fair chance.
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {imp} from '../../site/quote-core.mjs';
import {at,finals,grade,pricePaths} from '../../scripts/propline-replay.mjs';

const [raw,out,shard='0',shards='1']=process.argv.slice(2);
const sources=['pinnacle','novig','kalshi','draftkings','fanduel'], sharp=['pinnacle','novig','kalshi'];
const fairFrom=(over,under,source)=>{
  const a=imp(over),b=imp(under);if(a==null||b==null)return null;
  const s=a+b;return s>=.98&&s<=(source==='kalshi'||source===process.env.TIGHT?1.0401:1.12)?a/s:null;
};
const round=x=>x==null?null:+x.toFixed(4);
const mean=l=>l.length?l.reduce((s,x)=>s+x,0)/l.length:null;
const props=[],plays=[],lines=[];

function game(sport,{e,r,h,g}){
  const {start,paths,names}=pricePaths(h), done=finals(r), base={sport,game:String(e.id),tip:e.commence_time};
  const groups=new Map();
  for(const key of paths.keys()){const [book,stat,player,side,line]=key.split('|'),k=[stat,player,line].join('|');(groups.get(k)??groups.set(k,{}).get(k))[book+side]=paths.get(key);}
  for(const [k,p] of groups){
    const [stat,player,line]=k.split('|'), value=done.get(stat+'|'+player);
    const fair=(s,t)=>p[s+'Over']&&p[s+'Under']?fairFrom(at(p[s+'Over'],t),at(p[s+'Under'],t),s):null;
    const res=grade(value,'Over',Number(line));
    const now=t=>Object.fromEntries(sources.map(s=>[s,round(fair(s,t))]));
    const m60=now(start-60);
    if(Object.values(m60).filter(x=>x!=null).length>1&&['won','lost'].includes(res))
      props.push({...base,stat,player,line:Number(line),over:res==='won'?1:0,m180:now(start-180),m60,close:now(start-.01)});
    if(!['won','lost'].includes(res))continue;
    for(const book of ['fanatics','draftkings'])for(const side of ['Over','Under']){
      const path=p[book+side];if(!path)continue;
      const flip=x=>x==null?null:side==='Over'?x:1-x;
      const times=[...new Set([path,...sharp.flatMap(s=>[p[s+'Over'],p[s+'Under']])].filter(Boolean).flat().map(x=>x[0]))].filter(t=>t>=start-1440&&t<=start-60).sort((a,b)=>a-b);
      const seen=new Set();
      for(const t of times){
        const price=imp(at(path,t));if(price==null)continue;
        const f=Object.fromEntries(sharp.map(s=>[s,flip(fair(s,t))])), have=sharp.filter(s=>f[s]!=null);if(!have.length)continue;
        const gaps={...Object.fromEntries(have.map(s=>[s,f[s]-price])),
          ...(have.length>1?{average:mean(have.map(s=>f[s]))-price,agree:Math.min(...have.map(s=>f[s]-price))}:{})};
        for(const [rule,gap] of Object.entries(gaps)){
          if(seen.has(rule)||gap<.02-1e-9||gap>.10+1e-9)continue;
          const later=imp(at(path,t+1));if(later==null||later>price+1e-9)continue;   // gone or worse a minute later
          seen.add(rule);
          const close=Object.fromEntries(sharp.map(s=>[s,round(flip(fair(s,start-.01)))]));
          plays.push({...base,stat,player:names.get(player),line:Number(line),side,book,rule,lead:Math.round(start-t),american:at(path,t),price:round(price),gap:round(gap),
            fair:Object.fromEntries(sharp.map(s=>[s,round(f[s])])),close,won:(res==='won')===(side==='Over')?1:0});
        }
        if(seen.size===5)break;
      }
    }
  }
  gameLines(sport,e,g,base);
}
// Moneyline, spread and total: the home (or Over) chance at each source's quoted number.
function gameLines(sport,e,g,base){
  const start=Date.parse(e.commence_time)/60000, H=Number(e.home_score), A=Number(e.away_score), table=new Map();
  for(const book of g.bookmakers||[]){
    if(!sources.includes(book.key)&&book.key!=='fanatics')continue;
    for(const m of book.markets||[]){
      if(m.period||m.team||m.outcomes?.length!==2||!['h2h','spreads','totals'].includes(m.key))continue;
      const first=m.outcomes.find(o=>m.key==='totals'?o.name==='Over':o.name===e.home_team), second=m.outcomes.find(o=>o!==first);
      if(!first||!second)continue;
      const snap=(o,t)=>(o.snapshots||[]).filter(s=>Date.parse(s.recorded_at)/60000<=t).at(-1);
      const pulled=t=>(m.suspensions||[]).some(s=>Date.parse(s.suspended_at)/60000<=t&&(!s.reopened_at||Date.parse(s.reopened_at)/60000>t));
      for(const [name,t] of [['m60',start-60],['close',start-.01]]){
        const a=snap(first,t),b=snap(second,t);if(!a||!b||pulled(t))continue;
        const point=m.key==='h2h'?0:Number(a.point);
        if(m.key!=='h2h'&&(!Number.isFinite(point)||Math.abs(m.key==='spreads'?a.point+b.point:a.point-b.point)>1e-9))continue;
        const f=fairFrom(a.price,b.price,book.key);if(f==null)continue;
        const k=m.key+'|'+point, row=table.get(k)??table.set(k,{m60:{},close:{}}).get(k);row[name][book.key]=round(f);
      }
    }
  }
  for(const [k,row] of table){
    const [market,point]=k.split('|'), v=market==='totals'?H+A-Number(point):H-A+Number(point);
    if(v===0||!Number.isFinite(v))continue;
    lines.push({...base,market,point:Number(point),won:v>0?1:0,...row});
  }
}
const files=readdirSync(raw).filter(f=>f.endsWith('.json.gz')).sort().filter((_,i)=>i%Number(shards)===Number(shard));
for(const f of files)try{game(f.slice(0,3),JSON.parse(gunzipSync(readFileSync(raw+'/'+f))));}catch(err){console.log(f,err.message);}
for(const [n,v] of Object.entries({props,plays,lines}))writeFileSync(`${out}/${n}-${shard}.json`,JSON.stringify(v));
console.log(shard,files.length,'games',props.length,'props',plays.length,'plays',lines.length,'lines');
