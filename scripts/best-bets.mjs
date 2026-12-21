// Best Bets by Evidence: one board across sports, written to site/data/best-bets.json, plus the leg pool for the payout builder.
//   Tier A  evidence level 3 or better (Book Lag: priced below Kalshi, closing value proven)
//   Tier B  backtested or pattern evidence, not yet proven forward (FBS v2 early lines, NFL prop pattern, NFL teaser legs)
// Plays are only listed when their own rules say so; nothing here is rated by raw model edge.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data');
const read=n=>readFile(join(data,n),'utf8').then(JSON.parse).catch(()=>null);
const impliedChance=a=>{const n=Number(a);return !Number.isFinite(n)?null:n<0?-n/(-n+100):100/(n+100);};
const day=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);

export function fbsEarly(feed,now=Date.now()){
  const out=[];
  for(const g of feed?.games||[]){
    if(g.model!=='v2'||!g.forecast||!g.market)continue;
    const start=Date.parse(g.start),first=g.first;
    if(!first||start-now<=86400000)continue;
    const early=k=>first[k]!=null&&g.market[k]===first[k]&&start-Date.parse(first.at)>=3*86400000;
    const game=g.a.abbr+'@'+g.h.abbr;
    if(early('spread')&&g.market.spread!=null){
      const gap=g.forecast.margin+g.market.spread;
      if(Math.abs(gap)>=3){const pick=gap>0?g.h.abbr:g.a.abbr,line=gap>0?g.market.spread:-g.market.spread;
        out.push({sport:'FBS',kind:'Spread',game,date:g.date,start:g.start,label:`${pick} ${line>0?'+':''}${line}`,detail:`GOING v2 has ${g.forecast.margin>=0?g.h.abbr:g.a.abbr} by ${Math.abs(g.forecast.margin).toFixed(1)}; the line is ${g.h.abbr} ${g.market.spread>0?'+':'−'}${Math.abs(g.market.spread)}. ${Math.abs(gap).toFixed(1)} points apart, line unmoved since first seen`,price:-110,chance:.526});}
    }
    if(early('total')&&g.market.total!=null&&g.forecast.total!=null){
      const gap=g.forecast.total-g.market.total;
      if(Math.abs(gap)>=3)out.push({sport:'FBS',kind:'Total',game,date:g.date,start:g.start,label:`${gap>0?'Over':'Under'} ${g.market.total}`,detail:`GOING v2 total ${g.forecast.total.toFixed(1)}; ${Math.abs(gap).toFixed(1)} points apart, line unmoved since first seen`,price:-110,chance:.563});
    }
  }
  return out;
}
export function build({bookLag,fbs,teasers,pattern},now=new Date()){
  const A=[],B=[],legs=[];
  for(const f of bookLag?.open||[]){
    if(!f.takeable)continue;
    const label=`${f.name} ${f.side} ${f.line} ${f.stat.toLowerCase()}`;
    A.push({sport:'NBA',kind:'Book Lag',game:f.game,date:f.date,start:f.tip,label,detail:`${f.book} ${f.american>0?'+':''}${f.american} is ${(f.gap*100).toFixed(1)} points below Kalshi's fair ${(f.kalshiMid*100).toFixed(0)}%`,price:f.american,chance:f.kalshiMid,book:f.book});
    legs.push({id:'bl:'+f.id,label:`${label} (${f.book})`,game:'nba:'+f.game,price:f.american,chance:Math.min(.99,f.kalshiMid+.01),tier:'A',source:'Book Lag'});
  }
  for(const e of fbsEarly(fbs,now.getTime())){
    B.push(e);
    legs.push({id:'fbs:'+e.game+e.kind,label:`${e.label} (${e.game})`,game:'fbs:'+e.game,price:e.price,chance:e.chance,tier:'B',source:'FBS early line'});
  }
  for(const p of pattern?.picks||[]){
    const g=p.game;
    B.push({sport:'NFL',kind:'Prop pattern',game:g,date:p.date,label:`${p.player} ${p.side} ${p.line} ${p.market.toLowerCase()}`,detail:`Kalshi ${p.price}; no-vig ${(p.fair*100).toFixed(0)}%, calibrated ${(p.chance*100).toFixed(0)}%`,price:p.price,chance:p.chance});
    legs.push({id:'pp:'+g+p.player+p.key,label:`${p.player} ${p.side} ${p.line} ${p.market.toLowerCase()} (${g})`,game:'nfl:'+g,price:Number(String(p.price).replace('+','')),chance:p.chance,tier:'B',source:'NFL prop pattern'});
  }
  const strong=(teasers?.legs||[]).filter(l=>l.tier==='Strong');
  for(const l of strong)B.push({sport:'NFL',kind:'Teaser leg',game:l.game,date:l.date,label:`${l.text} → ${l.teased}`,detail:`Covered ${(l.record.y2018.rate*100).toFixed(0)}% since 2018 (${l.record.y2018.n} games), ${l.record.y2022.rate==null?'—':(l.record.y2022.rate*100).toFixed(0)+'% since 2022'}`,price:null,chance:l.shrunk});
  return {updated:now.toISOString(),today:day(now),tierA:A,tierB:B,legs,counts:{a:A.length,b:B.length,teaser:strong.length},
    notes:{A:'Evidence level 3: priced below Kalshi and the closing line has moved the bettor’s way in a pre-registered test.',
      B:'Backtested or pattern evidence that has not yet passed a forward test. Treat as leans: the edge is a few points at most.'}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [bookLag,fbs,teasers,pattern]=await Promise.all([read('book-lag.json'),read('college/fbs-ensemble.json'),read('nfl-teasers.json'),read('nfl-prop-pattern.json')]);
  const out=build({bookLag,fbs,teasers,pattern});
  const f=join(data,'best-bets.json');await writeFile(f+'.tmp',JSON.stringify(out));await rename(f+'.tmp',f);
  console.log(`Best bets: ${out.counts.a} tier A, ${out.counts.b} tier B, ${out.legs.length} legs for the payout builder.`);
}
