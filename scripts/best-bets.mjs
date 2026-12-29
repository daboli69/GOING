// Best Bets by Evidence: one board across sports, written to site/data/best-bets.json, plus the leg pool for the payout builder.
//   Tier A  evidence level 3 or better. Nothing qualifies today.
//   Tier B  evidence still being tested (Book Lag, FBS v2 early lines, NFL prop pattern, classic NFL teaser legs)
// Plays are only listed when their own rules say so; nothing here is rated by raw model edge.
import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {patternBehind} from '../site/prop-pattern-core.mjs';
import {todayPlays} from '../site/book-lag-page.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),data=join(root,'site','data');
const read=n=>readFile(join(data,n),'utf8').then(JSON.parse).catch(()=>null);
export const impliedChance=a=>{const n=a==null||a===''?NaN:Number(a);return !Number.isFinite(n)||Math.abs(n)<100?null:n<0?-n/(-n+100):100/(n+100);};
// The FBS backtest covers whole seasons, not bowls, and its bowl totals all lean Over: one opinion repeated, not many plays.
export const isBowl=date=>/-(12-(1[4-9]|2\d|3\d)|01-\d\d)$/.test(date||'');
const day=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'}).format(d);

// Book Lag counts for the homepage and the Tracker: picks for today (NFL: this week), their results so far, and when the open ones start.
export function lagCounts({bookLag,nflBookLag,sent,added}){
  const one=(d,sport)=>{
    if(!d?.updated)return null;
    const all=todayPlays({...d,alerts:sent?.today?.[sport]??[],more:added?.[sport]}), n=r=>all.filter(f=>f.result===r).length;
    return {n:all.length,won:n('won'),lost:n('lost'),open:all.filter(f=>f.open&&!f.result).map(f=>f.tip)};
  };
  return {nba:one(bookLag,'nba'),nfl:one(nflBookLag,'nfl')};
}
export function fbsEarly(feed,now=Date.now()){
  const out=[];
  for(const g of feed?.games||[]){
    if(g.model!=='v2'||!g.forecast||!g.market||isBowl(g.date))continue;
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
    B.push({sport:'NBA',kind:'Book Lag',game:f.game,date:f.date,start:f.tip,label,detail:`${f.book} ${f.american>0?'+':''}${f.american}: about ${(f.gap*100).toFixed(1)} extra wins per 100 bets if Kalshi’s ${(f.kalshiMid*100).toFixed(0)}% is right`,price:f.american,chance:f.kalshiMid,book:f.book,bet:{player:f.name,market:f.stat,side:f.side,line:f.line}});
    legs.push({id:'bl:'+f.id,label:`${label} (${f.book})`,game:'nba:'+f.game,price:f.american,chance:f.kalshiMid,tier:'B',source:'Book Lag'});
  }
  for(const e of fbsEarly(fbs,now.getTime())){
    B.push(e);
    legs.push({id:'fbs:'+e.game+e.kind,label:`${e.label} (${e.game})`,game:'fbs:'+e.game,price:e.price,chance:e.chance,tier:'B',source:'FBS early line'});
  }
  // A pattern pick is a bet only when its chance still beats the price with Kalshi's fee added.
  const behind=patternBehind(pattern?.record);
  for(const p of (behind?[]:pattern?.picks||[]).filter(p=>p.after==null||p.after>0)){
    const g=p.game;
    B.push({sport:'NFL',kind:'Prop pattern',game:g,date:p.date,label:`${p.player} ${p.side} ${p.line} ${p.market.toLowerCase()}`,detail:`Kalshi ${p.price}; no-vig ${(p.fair*100).toFixed(0)}%, calibrated ${(p.chance*100).toFixed(0)}%`,price:p.price,chance:p.chance,book:'Kalshi',bet:{player:p.player,market:p.market,side:p.side,line:p.line,game:g,day:p.date}});
    legs.push({id:'pp:'+g+p.player+p.key,label:`${p.player} ${p.side} ${p.line} ${p.market.toLowerCase()} (${g})`,game:'nfl:'+g,price:Number(String(p.price).replace('+','')),chance:p.chance,tier:'B',source:'NFL prop pattern'});
  }
  const classic=(teasers?.legs||[]).filter(l=>l.classic),rate=teasers?.classic?.y2018?.rate;
  if(rate)for(const l of classic)B.push({sport:'NFL',kind:'Teaser leg',game:l.game,date:l.date,label:`${l.text} → ${l.teased}`,detail:`Classic spots covered ${(rate*100).toFixed(0)}% since 2018. Worth it only at the right price: check the Teaser Finder`,price:null,chance:rate});
  const fw=fbs?.forward, graded=(fw?.spread?.n||0)+(fw?.total?.n||0);
  return {updated:now.toISOString(),fbsForward:graded?(fw.spread.n*(fw.spread.clv||0)+fw.total.n*(fw.total.clv||0))/graded:null,held:behind?['Prop pattern']:[],today:day(now),tierA:A,tierB:B,legs,counts:{a:A.length,b:B.length,bookLag:B.filter(x=>x.kind==='Book Lag').length,teaser:rate?classic.length:0},
    notes:{A:'Evidence level 3 or better: results have beaten the price paid by more than luck explains.',
      B:'Still being tested. Results so far could be luck, so treat these as leans.'}};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const [bookLag,fbs,teasers,pattern,nflBookLag,sent,added]=await Promise.all(['book-lag.json','college/fbs-ensemble.json','nfl-teasers.json','nfl-prop-pattern.json','nfl-book-lag.json','alert-record.json','book-lag-more.json'].map(read));
  const out={...build({bookLag,fbs,teasers,pattern}),lag:lagCounts({bookLag,nflBookLag,sent,added})};
  const f=join(data,'best-bets.json');await writeFile(f+'.tmp',JSON.stringify(out));await rename(f+'.tmp',f);
  console.log(`Best bets: ${out.counts.a} tier A, ${out.counts.b} tier B, ${out.legs.length} legs for the payout builder.`);
}
