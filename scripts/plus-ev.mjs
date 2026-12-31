// +EV Bets: Fanatics and DraftKings prices that pay more than the fair chance at the sharp markets the odds provider carries (Kalshi,
// Novig and Pinnacle). The Book Lag loop reads every price once a minute anyway and passes its answer on, so this costs no extra requests.
// Only the short list goes out, to GOING's Worker (/ev/nba, /ev/nfl and, from scripts/college-ev.mjs, /ev/fbs), where site/plus-ev-page.mjs reads it.
// A Strong bet seen in two checks in a row is registered once with the provider's bet tracker, which settles it. The Worker keeps the
// tracked bets for ten days; scripts/ev-record.mjs copies them and their results to the record. Rule: research/sharp-books/FORWARD.md.
// "All agree" is the rule tested in research/sharp-books/RESULTS.md: two or more sharp markets, each 2 to 10 wins per 100 above the price.
import {createHash} from 'node:crypto';
import {dec,imp,injuryLevels,normName} from '../site/quote-core.mjs';
import {more} from '../site/book-lag-names.mjs';
import {gameLine,propOffers,teamOf} from './propline.mjs';
import {providerBet,stats} from './propline-quotes.mjs';
import {liveKey} from './live-key.mjs';

export const sharpBooks=['kalshi','novig','pinnacle'];
const mine={fanatics:'Fanatics',draftkings:'DraftKings'};
export const RULES={maxAgeMin:10,leadMin:5,days:7,minChance:.10,minEv:.01,agreeGap:.02,maxGap:.10,maxApart:.08,exchangeSpread:.04,maxMargin:.10,rows:80};
// The chance of the Over at one sharp market. Kalshi and Novig are exchanges: the middle of a narrow bid and ask. Pinnacle is a
// sportsbook: its margin is taken out of both sides equally.
export function fairOver(book,over,under,rules=RULES){
  const a=imp(over), b=imp(under);
  if(a==null||b==null)return null;
  const extra=a+b-1;
  if(book==='pinnacle')return extra>=0&&extra<=rules.maxMargin?a/(a+b):null;
  return extra>=-.005&&extra<=rules.exchangeSpread+1e-9?(a+1-b)/2:null;
}
// One player, stat and side in one game is one idea, whatever its line.
const ideaOf=r=>[r.game,r.tip,r.stat,normName(r.player),r.side].join('|');
export const evPrefix='goingev-', evRef=(sport,r)=>evPrefix+createHash('sha256').update(sport+'|'+ideaOf(r)).digest('hex').slice(0,24);
// Every line with the newest price at each book we read, by side. Kept for the board it was made from: two lists use it.
let last={};
function linesOf(sport,events,{now,rules}){
  if(last.events!==events||last.now!==now||last.rules!==rules||last.sport!==sport)last={sport,events,now,rules,lines:readLines(sport,events,{now,rules})};
  return last.lines;
}
function readLines(sport,events,{now,rules}){
  const names=namesOf(sport), lines=new Map();
  for(const o of propOffers(sport,events,now,{lines:true})){
    const start=Date.parse(o.game.iso)-now;
    if(!names[o.market]||now-Date.parse(o.checked)>rules.maxAgeMin*60000||start<rules.leadMin*60000||start>rules.days*864e5)continue;
    const id=[o.game.id,o.market,normName(o.player),o.line].join('|'), line=lines.get(id)??lines.set(id,{Over:{},Under:{}}).get(id), old=line[o.side][o.book];
    if(sharpBooks.includes(o.book)&&o.kind==='milestone')continue;
    if(!old||mine[o.book]&&dec(o.american)>dec(old.american))line[o.side][o.book]=o;
  }
  return lines;
}
const namesOf=sport=>({...stats[sport],...more[sport]});
// The chance of the Over at each sharp market with a usable price, or null when there is none or they are far apart.
function sharpChances(line,rules){
  const fair=sharpBooks.flatMap(b=>{const p=line.Over[b]&&line.Under[b]?fairOver(b,line.Over[b].american,line.Under[b].american,rules):null;return p==null?[]:[[b,p]];});
  return !fair.length||Math.max(...fair.map(f=>f[1]))-Math.min(...fair.map(f=>f[1]))>rules.maxApart?null:fair;
}
export function plusEv(sport,events,{now=Date.now(),injuries,rules=RULES}={}){
  const names=namesOf(sport), hurt=injuryLevels(injuries,name=>teamOf(sport,name)), lines=linesOf(sport,events,{now,rules});
  const rows=[];
  for(const line of lines.values()){
    const fair=sharpChances(line,rules);if(!fair)continue;
    for(const side of ['Over','Under']){
      const offers=Object.keys(mine).map(b=>line[side][b]).filter(Boolean).sort((x,y)=>dec(y.american)-dec(x.american)), o=offers[0];
      if(!o)continue;
      const need=imp(o.american), by=fair.map(([b,p])=>[b,side==='Over'?p:1-p]), chance=by.reduce((s,[,p])=>s+p,0)/by.length, ev=chance*dec(o.american)-1;
      const team=[o.game.a,o.game.h], status=gameLine(o.market)?null:hurt(o.player,team);
      // More than 10 wins per 100 above the price is nearly always an old price or news.
      if(need<rules.minChance||ev<rules.minEv||by.some(([,p])=>p-need>rules.maxGap)||status==='out')continue;
      rows.push({player:o.player,...(o.team?{team:o.team}:{}),stat:names[o.market],side,line:o.line,...(o.milestone!=null?{milestone:o.milestone}:{}),game:o.game.a+'@'+o.game.h,tip:o.game.iso,
        book:mine[o.book],american:o.american,fair:+chance.toFixed(4),ev:+ev.toFixed(4),by:Object.fromEntries(by.map(([b,p])=>[b,+p.toFixed(4)])),
        agree:by.length>=2&&by.every(([,p])=>p-need>=rules.agreeGap),...(status==='questionable'?{questionable:true}:{}),checked:o.checked,
        source:{event:o.game.id,market:o.market.split(':')[0],...o.bet},...(more[sport][o.market]?{more:true}:{})});
    }
  }
  // A ladder of one stat is one idea, so only its best step is listed. Bets every sharp market backs come first.
  const best=new Map();
  for(const r of rows.sort((a,b)=>b.agree-a.agree||b.ev-a.ev)){const k=ideaOf(r);if(!best.has(k))best.set(k,r);}
  return [...best.values()].slice(0,rules.rows);
}
// The likeliest legs of each game at each book, for the parlay builder on the homepage (site/home-parlay.mjs): in every range of chance the
// two props and the one game line that give up least to the book. A short list, never the board. Only bet types GOING has tested (no steals,
// quarters, halves or team totals), a chance from Kalshi or from two sharp markets, no whole-number lines, which can push, and nobody with an
// injury tag.
export const LEGS={chance:[.45,.6,.7,.8,.88,.965],props:2,lines:1,maxCost:.12,rows:300};
export function safeLegs(sport,events,{now=Date.now(),injuries,rules=RULES,legs=LEGS}={}){
  const names=namesOf(sport), hurt=injuryLevels(injuries,name=>teamOf(sport,name)), groups=new Map(), tested=id=>!more[sport][id]||/^(h2h|spreads|totals)$/.test(id);
  for(const line of linesOf(sport,events,{now,rules}).values()){
    const fair=sharpChances(line,rules);if(!fair||fair.length<2&&fair[0][0]!=='kalshi')continue;
    for(const side of ['Over','Under']){
      const by=fair.map(([b,p])=>[b,side==='Over'?p:1-p]), chance=by.reduce((s,[,p])=>s+p,0)/by.length, band=legs.chance.findLastIndex(x=>chance>=x);
      if(band<0||band===legs.chance.length-1)continue;
      for(const b of Object.keys(mine)){
        const o=line[side][b];if(!o||!tested(o.market))continue;
        const game=gameLine(o.market), need=imp(o.american), ev=chance*dec(o.american)-1;
        if(o.line%1===0&&!/^h2h/.test(o.market)||ev<-legs.maxCost||by.some(([,p])=>Math.abs(p-need)>rules.maxGap)||!game&&hurt(o.player,[o.game.a,o.game.h]))continue;
        const row={player:o.player,...(o.team?{team:o.team}:{}),stat:names[o.market],side,line:o.line,...(o.milestone!=null?{milestone:o.milestone}:{}),game:o.game.a+'@'+o.game.h,tip:o.game.iso,
          book:mine[b],american:o.american,fair:+chance.toFixed(4),markets:by.length,...(game?{main:true}:{})}, key=[o.game.id,b,band,game].join('|');
        (groups.get(key)??groups.set(key,[]).get(key)).push({row,rank:ev-(by.length>1?0:.01)});
      }
    }
  }
  const out=[];
  for(const list of groups.values()){
    const seen=new Set(), most=list[0].row.main?legs.lines:legs.props;
    for(const {row} of list.sort((a,b)=>b.rank-a.rank)){if(seen.size>=most)break;const who=normName(row.player);if(!seen.has(who)){seen.add(who);out.push(row);}}
  }
  return out.sort((a,b)=>a.tip.localeCompare(b.tip)).slice(0,legs.rows);
}
const shown=({source,more:_,...r})=>r;   // what the page gets
const keepMs=10*864e5, sameOffer=r=>[ideaOf(r),r.line,r.book].join('|');
// Strong bets that were also there in the last check, on the same line at the same book, and are not tracked yet.
export const newStrong=(sport,rows,before,tracked)=>{const have=new Set(tracked.map(t=>t.ref));return rows.filter(r=>r.agree&&before?.has(sameOffer(r))&&!have.has(evRef(sport,r)));};
// Returns send(sport, events, injuries). A failure is logged and never stops the alerts.
export function evSender({read=null,token=process.env.CLOUDFLARE_API_TOKEN,url=process.env.EV_URL?.trim()||'https://live.goingplaybook.com/ev/',post=fetch,now=()=>Date.now(),log=console.log,prices=null}={}){
  const key=liveKey(token), busy=new Set(), before=new Map(), kept=new Map();
  if(!key)return async()=>null;
  return async(sport,events,injuries)=>{
    if(busy.has(sport))return null;
    busy.add(sport);
    try{
      const seen=now(), rows=plusEv(sport,events,{now:seen,injuries}), at=new Date(seen).toISOString();
      // A new run picks up the bets the last one tracked. If they cannot be read, nothing is sent, so they are never overwritten.
      if(!kept.has(sport)){
        const old=await post(url+sport,{signal:AbortSignal.timeout(15000)});
        if(!old.ok)throw new Error('the live Worker answered HTTP '+old.status);
        kept.set(sport,(await old.json()).tracked??[]);
      }
      const tracked=kept.get(sport).filter(t=>now()-Date.parse(t.tip)<keepMs), fresh=read?newStrong(sport,rows,before.get(sport),tracked):[];
      before.set(sport,new Set(rows.filter(r=>r.agree).map(sameOffer)));
      if(fresh.length)try{
        const answer=await read('bets',{},fresh.map(r=>providerBet({...r,sport},evRef(sport,r)))), no=new Set((answer.bets||[]).filter(b=>b.status==='rejected').map(b=>b.ref));
        if(no.size)log('::warning::'+no.size+' +EV bets could not be tracked: '+[...new Set(answer.bets.filter(b=>b.status==='rejected').map(b=>b.reason))].join(', '));
        for(const r of fresh)tracked.push({ref:evRef(sport,r),at,...(no.has(evRef(sport,r))?{refused:true}:{}),...shown(r)});
      }catch(e){log('::warning::+EV bets were not tracked ('+sport+'): '+e.message);}
      kept.set(sport,tracked);
      let legs=[];try{legs=safeLegs(sport,events,{now:seen,injuries});}catch(e){log('::warning::no parlay legs ('+sport+'): '+e.message);}
      last={};
      if(sport!=='fbs')void prices?.(sport,events,tracked,fairOver,seen);   // for the record only (scripts/price-record.mjs); not waited for
      const r=await post(url+sport,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},
        body:JSON.stringify({updated:at,rows:rows.map(shown),tracked,legs})});
      if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
      return rows.length;
    }catch(e){log('::warning::+EV Bets were not updated ('+sport+'): '+e.message);return null;}
    finally{busy.delete(sport);}
  };
}
