// Replays a finished game's stored prices minute by minute and applies the Book Lag rule, so the record does not depend on when
// the site happened to refresh. PropLine keeps 30 days of price history, closing prices and results on GOING's plan.
//
// A play: DraftKings or Fanatics 2 to 10 points below Kalshi's midpoint for the same line and side, Kalshi's spread 4 cents or
// less, 60+ minutes before the start, DraftKings' own two-sided chance within 8 points of Kalshi. The first one per
// player, stat, line, side and book counts. The first price is only counted as playable if the play was still open one minute
// later, about the time a one-minute alert needs.
import {normName,imp} from '../site/quote-core.mjs';
import {gameLine,gameOf,legIn,marketId,sportKey} from './propline.mjs';

export const RULE={minGap:.02,maxGap:.10,spread:.04,leadMin:60,dispute:.08,days:7};
export const nflStats={player_pass_yds:'Passing yards',player_rush_yds:'Rushing yards',player_reception_yds:'Receiving yards',
  player_receptions:'Receptions',player_pass_tds:'Passing TDs',player_anytime_td:'Anytime TD'};
const bookName={draftkings:'DraftKings',fanatics:'Fanatics'}, EPS=1e-9;
const mins=iso=>Date.parse(iso)/60000;

// [minute, price or null] in order; null means the line was off the board from then on.
export function at(path,t){
  let lo=0,hi=path.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(path[mid][0]<=t)lo=mid+1;else hi=mid;}
  return lo?path[lo-1][1]:null;
}
// History answer -> 'book|stat|player|side|line' -> path. A book's main line moves, so one outcome can cover several lines.
export function pricePaths(event,sport='nfl'){
  const game=gameOf(sport,event)??{}, start=mins(event.commence_time), paths=new Map(), names=new Map();
  for(const book of event.bookmakers||[])for(const market of book.markets||[]){
    const id=marketId(market);if(market.period&&!gameLine(id))continue;
    const pulled=(market.suspensions||[]).map(s=>[mins(s.suspended_at),s.reopened_at?mins(s.reopened_at):Infinity]);
    for(const o of market.outcomes||[]){
      const line=point=>legIn(sport,game,market,{name:o.name,description:o.description,point}), rows=[];
      for(const s of o.snapshots||[]){
        const leg=s.price==null?null:line(s.point??null), t=mins(s.recorded_at);
        if(!leg||t>start)continue;
        names.set(normName(leg.player),leg.player);
        rows.push([t,['',id,normName(leg.player),leg.side,leg.line].join('|'),s.price]);
      }
      if(!rows.length)continue;
      rows.sort((a,b)=>a[0]-b[0]);
      const put=(key,t,price)=>{key=book.key+key;(paths.get(key)??paths.set(key,[]).get(key)).push([t,price]);};
      rows.forEach(([t,key,price],i)=>{put(key,t,price);if(rows[i+1]&&rows[i+1][1]!==key)put(key,rows[i+1][0],null);});
      const held=t=>rows.findLast(r=>r[0]<=t);
      for(const [from,to] of pulled){
        const before=held(from);if(!before)continue;
        put(before[1],from+1e-4,null);
        if(to<start){const after=held(to);put(after[1],to,after[2]);}
      }
      const seen=o.last_seen_at?mins(o.last_seen_at):Infinity;
      if(seen<start)put(rows.at(-1)[1],seen+1,null);
    }
  }
  for(const p of paths.values())p.sort((a,b)=>a[0]-b[0]);
  return {start,paths,names};
}
// Results answer -> 'stat|player' -> the player's full-game number, or 'void' when he sat out. Lines are graded from the number:
// a line that moved before kickoff has no stored grade, and first-half props share the stat's name (their `period` is set).
export function finals(event,sport='nfl'){
  const out=new Map(), game=gameOf(sport,event)??{};
  for(const book of event?.bookmakers||[])for(const market of book.markets||[])for(const o of market.outcomes||[]){
    const id=marketId(market), leg=legIn(sport,game,market,o);
    if(!leg||!o.resolution)continue;
    // These are graded side by side: their stored number is missing or counts something else.
    if(/^(h2h|spreads|player_1st_td|player_double_double|player_triple_double)/.test(id)){out.set([id,normName(leg.player),leg.side,leg.line].join('|'),o.resolution);continue;}
    const key=id+'|'+normName(leg.player), old=out.get(key), value=o.resolution==='void'||o.actual_value==null?'void':o.actual_value;
    if(old===undefined)out.set(key,value);
    else if(old!==value)out.set(key,old==='void'||value==='void'?'void':null);   // two different numbers: not graded
  }
  return out;
}
export function grade(value,side,line){
  if(value==='void')return 'void';
  if(!Number.isFinite(value))return null;
  return value===line?'push':(value>line)===(side==='Over')?'won':'lost';
}
export function replay(event,results,{stats=nflStats,rule=RULE,sport='nfl'}={}){
  const {start,paths,names}=pricePaths(event,sport), done=finals(results,sport), plays=[];
  for(const [key,path] of paths){
    const [book,stat,player,side,lineText]=key.split('|'), line=Number(lineText);
    if(!bookName[book]||!stats[stat])continue;
    const leg=(b,s)=>paths.get([b,stat,player,s,lineText].join('|'));
    const over=leg('kalshi','Over'), under=leg('kalshi','Under'), dkOver=leg('draftkings','Over'), dkUnder=leg('draftkings','Under');
    if(!over||!under)continue;
    const kalshi=t=>{const o=imp(at(over,t)),u=imp(at(under,t));if(o==null||u==null)return null;
      const mid=(o+1-u)/2;return {mid:side==='Over'?mid:1-mid,spread:o+u-1};};
    const play=t=>{
      const american=at(path,t), price=imp(american), k=price==null?null:kalshi(t);
      if(!k||k.spread>rule.spread+EPS)return null;
      const gap=k.mid-price;
      if(gap<rule.minGap-EPS||gap>rule.maxGap+EPS)return null;
      const a=dkOver&&dkUnder?imp(at(dkOver,t)):null, b=a==null?null:imp(at(dkUnder,t));
      if(b!=null&&Math.abs((side==='Over'?a:b)/(a+b)-k.mid)>rule.dispute)return null;
      return {american,price,mid:k.mid,gap};
    };
    const times=[...new Set([...path,...over,...under].map(p=>p[0]))].filter(t=>t>=start-rule.days*1440&&t<=start-rule.leadMin).sort((a,b)=>a-b);
    for(const t of times){
      const p=play(t);if(!p)continue;
      let open=0;while(open<60&&play(t+open+1))open++;
      const close=kalshi(start), result=done.get([stat,player,side,line].join('|'))??grade(done.get(stat+'|'+player),side,line);
      const r=x=>x==null?null:+x.toFixed(4);
      plays.push({game:String(event.id),tip:event.commence_time,name:names.get(player),stat:stats[stat],side,line,book:bookName[book],
        flaggedAt:new Date(t*60000).toISOString(),american:p.american,price:r(p.price),kalshiMid:r(p.mid),gap:r(p.gap),openMin:open,
        close:r(close?.mid),clv:close?r(close.mid-p.price):null,result});
      break;
    }
  }
  return plays.sort((a,b)=>a.flaggedAt.localeCompare(b.flaggedAt));
}

export async function replayGame(read,sport,event,stats=nflStats){
  const base='sports/'+sportKey[sport]+'/events/'+event.id, markets=[...new Set(Object.keys(stats).map(k=>k.split(':')[0]))],
    period=Object.keys(stats).some(k=>/:[hq]\d$/.test(k))?'all':undefined;
  const results=await read(base+'/results',{markets,bookmakers:'draftkings,fanatics,kalshi',period});
  if(!finals(results,sport).size)return null;   // not graded yet
  const history=await read(base+'/odds/history',{markets,bookmakers:'draftkings,fanatics,kalshi',relative_from:'-168h',relative_to:'0',interval:'1m',changes_only:'true',period});
  return replay(history,results,{stats,sport});
}
