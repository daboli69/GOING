// Tonight's Fanatics NBA Jackpot entries (research/jackpot-v4). Three separate studies agreed on what raises the chance of a +2000 entry:
// ask for exactly +2000 at current prices, leave out players who may sit, keep to a few legs priced -400 to +400, and believe Kalshi
// over DraftKings. Prop leans and GOING's projection move a leg a little; nothing else tested (night themes, stars, stacks) helped.
import {bookChance} from './market-chance.mjs';
import {implied} from './math.mjs';
import {priceNow,pricesFor} from './bet-slip.mjs';
import {teamGameDates} from './nba-jackpot-players.mjs';
import {chanceOver,leanDay,leanStats,read} from './nba-prop-leans.mjs';
import {jackpotLegRange,jackpotMinLegs,jackpotMinimum,jackpotRules} from './nba-jackpot-engine.mjs';

export const RULES={kalshi:.87,other:.2,projection:.18428,lean:.708,missed:4,unlisted:.15,maxLegs:6,sameGame:23};
const statOf=Object.fromEntries(Object.entries(leanStats).map(([k,v])=>[v[0],k]));
const logit=p=>{const x=Math.min(.995,Math.max(.005,p));return Math.log(x/(1-x));}, expit=x=>1/(1+Math.exp(-x));
const times=(list,f)=>list.reduce((a,x)=>a*f(x),1);

// Kalshi's own chance for one side: the middle of its two prices, when they are close together.
const middles=new WeakMap();   // the entries are built several times from the same rows
export function kalshiMiddle(rows){
  if(middles.has(rows))return middles.get(rows);
  const mid=new Map();
  for(const {quote:q,player} of rows){
    if(q?.provider!=='Kalshi'||!player?.id)continue;
    const over=implied(q.over), under=implied(q.under), gap=over+under-1;
    if(!(over>0&&under>0)||gap<-.02||gap>.04)continue;
    const p=(over+1-under)/2;
    mid.set([player.id,q.market??q.stat,q.line,'Over'].join('|'),p);mid.set([player.id,q.market??q.stat,q.line,'Under'].join('|'),1-p);
  }
  middles.set(rows,mid);
  return mid;
}
// Did he miss his team's last game? Such players sat four times as often.
const absent=new WeakMap();
export function missedLast(logs,date){
  const known=logs&&absent.get(logs);if(known?.date===date)return known.out;
  const teams=teamGameDates(logs), out=new Set();
  for(const [id,rows] of Object.entries(logs||{})){
    const days=(rows||[]).filter(r=>r?.[1]&&r[2]&&String(r[1]).slice(0,10)<date).sort((a,b)=>a[1]<b[1]?1:-1);
    if(!days.length)continue;
    const last=(teams.get(days[0][2])||[]).filter(d=>d<date).at(-1);
    if(last&&String(days[0][1]).slice(0,10)<last)out.add(String(id));
  }
  if(logs)absent.set(logs,{date,out});
  return out;
}
// Fanatics' legs with the chance that each one wins. `hit` is the chance if he plays, `chance` counts sitting, `plain` is the price alone.
export function readLegs(props,{rows=[],logs={},leans=null,date}={}){
  const mid=kalshiMiddle(rows), listed=new Set([...mid.keys()].map(k=>k.split('|')[0])), missed=missedLast(logs,date);
  const legs=props.filter(l=>l.provider==='Fanatics'), players=new Set(legs.map(l=>String(l.player)));
  // Kalshi leaves out players it expects to sit. When it is missing for most of the slate, that says nothing.
  const quiet=[...players].filter(id=>!listed.has(id)).length>.4*players.size;
  const byId=new Map((leanDay(leans,date)?.players??[]).map(p=>[String(p.id),p]));
  return legs.map(l=>{
    const id=String(l.player), own=bookChance(l.price,'Fanatics')??l.priceChance, kalshi=mid.get([l.player,l.stat,l.line,l.side].join('|'))??null;
    const base=kalshi!=null?RULES.kalshi*logit(kalshi)+(1-RULES.kalshi)*logit(own):l.outside?RULES.other*logit(l.priceChance)+(1-RULES.other)*logit(own):logit(own);
    const k=statOf[l.stat], x=read(byId.get(id)?.s?.[k]), over=x?chanceOver(leans,k,x.base,l.line):null, sign=l.side==='Under'?-1:1;
    const model=over==null?l.modeled?.chance:sign>0?over:1-over;
    const hit=expit(base+(model!=null?RULES.projection*(logit(model)-base):0)+(x?RULES.lean*x.boost*sign:0));
    let sit=l.sit||0;const away=missed.has(id), noMarket=!quiet&&!listed.has(id);
    if(away)sit=RULES.missed*sit/(1-sit+RULES.missed*sit);
    if(noMarket)sit=Math.max(sit,RULES.unlisted);
    return {...l,plain:expit(base),hit,sit,missed:away,noMarket,kalshi,own,lean:x?x.boost*sign:0,decimal:1/implied(l.price),chance:hit*(1-sit)};
  });
}

// The likeliest ticket of 3 to 6 legs, one from each group, that pays at least `target`. Exact, on a fine grid of log prices.
export function bestTicket(legs,{target=jackpotMinimum,group=l=>String(l.game),chance=l=>l.chance,range=jackpotLegRange,step=.001}={}){
  const need=Math.ceil(Math.log(target)/step-1e-9), by=new Map();
  for(const l of legs){
    const p=chance(l);
    if(!(p>.03&&p<.97)||l.decimal<range.min-1e-9||l.decimal>range.max+1e-9)continue;
    const g=group(l), row={l,w:Math.floor(Math.log(l.decimal)/step+1e-9),v:Math.log(p)};
    if(!by.has(g))by.set(g,[]);by.get(g).push(row);
  }
  const at=(n,w)=>n*(need+1)+w, size=(RULES.maxLegs+1)*(need+1);
  // For every count of legs and payout: the best chance so far, and the leg that got there (`added` and `from` hold the trail).
  const added=[null], from=[0];
  let best=new Float64Array(size).fill(-Infinity), trail=new Int32Array(size);best[0]=0;
  for(const list of by.values()){
    let top=-Infinity;const keep=[];
    for(const x of list.sort((a,b)=>b.w-a.w||b.v-a.v))if(x.v>top){keep.push(x);top=x.v;}
    const next=best.slice(), path=trail.slice();
    for(let n=0;n<RULES.maxLegs;n++){
      // A start that pays less and is less likely than another with as many legs can never end up best.
      const live=[];let above=-Infinity;
      for(let w=need;w>=0;w--){const have=best[at(n,w)];if(have>-Infinity&&have>=above){live.push(w);above=have;}}
      for(let k=live.length;k--;){const w=live[k], have=best[at(n,w)];
      for(const x of keep){const i=at(n+1,Math.min(need,w+x.w)), v=have+x.v;if(v>next[i]){next[i]=v;path[i]=added.push(x.l)-1;from.push(trail[at(n,w)]);}}
      }
    }
    best=next;trail=path;
  }
  let win=-1;
  for(let n=jackpotMinLegs;n<=RULES.maxLegs;n++){const i=at(n,need);if(best[i]>-Infinity&&(win<0||best[i]>best[win]))win=i;}
  if(win<0)return null;
  const out=[];for(let x=trail[win];x;x=from[x])out.push(added[x]);
  return out;
}
export const ticketOf=(legs,sameGame=false)=>({legs,sameGame,decimal:times(legs,l=>l.decimal),chance:times(legs,l=>l.chance),plain:times(legs,l=>l.plain*(1-l.sit)),sit:1-times(legs,l=>1-l.sit)});
// Reached when a Fanatics price lags; a usual entry is near 4.5% (research/jackpot-v4, Dec 30).
export const strongAt=.055, isStrong=t=>t.chance>=strongAt;
export const anyHits=tickets=>1-times(tickets,t=>1-t.chance);
// Up to five entries that share no player. With too few games for one leg a game, legs may share a game; the book pays less for those,
// so they aim higher.
export function planNight(legs,{entries=jackpotRules.entries,used=[],plain=false}={}){
  const gone=new Set(used.map(String)), tickets=[], chance=plain?l=>l.plain*(1-l.sit):l=>l.chance;
  while(tickets.length<entries){
    const open=legs.filter(l=>!gone.has(String(l.player)));
    let t=bestTicket(open,{chance}), same=false;
    if(!t){t=bestTicket(open,{chance,target:RULES.sameGame,group:l=>String(l.player)});same=true;}
    if(!t)break;
    tickets.push(ticketOf(t,same));t.forEach(l=>gone.add(String(l.player)));
  }
  return tickets;
}

// Who may be on an entry. Stars: each team's top scorers and creators (l.stud) with 28+ projected minutes, Overs at any of Fanatics' lines
// (23+, 26+ and so on), first the ones tonight's signals point up for. Regulars: anyone with 28+ projected minutes. When the night has too
// few stars for five entries, the rest use regulars. Tested in research/jackpot-v4 (stars.py): stars cost some chance, regulars about none.
export const groups=['Stars','Regulars','Everyone'], regularMinutes=28;
export function planFor(who,legs,{minutes=()=>null,entries=jackpotRules.entries,used=[]}={}){
  const regular=legs.filter(l=>minutes(l.player)>=regularMinutes), star=regular.filter(l=>l.stud&&l.side!=='Under');
  const pools=who==='Stars'?[star.filter(l=>l.lean>0),star,regular]:who==='Regulars'?[regular]:[legs], out=[];
  for(const pool of pools){
    if(out.length>=entries)break;
    out.push(...planNight(pool,{entries:entries-out.length,used:[...used,...out.flatMap(t=>t.legs.map(l=>l.player))]}).filter(t=>!t.sameGame));
  }
  return out;
}

// The saved board is up to 90 minutes old, and a ticket built at exactly +2000 needs today's prices. Every leg picked is looked up at Fanatics;
// a leg that is gone is replaced, a new price is used, and the entries are built again until all of them stand on current prices.
const keepMs=2*60000;
export const live={by:new Map(),busy:false,at:null,failed:false};
export const checked=(l,now=Date.now())=>{const x=live.by.get(l.key);return x&&now-x.at<keepMs?x:null;};
export const applyLive=(props,look=checked)=>props.flatMap(l=>{const x=look(l);return !x?[l]:x.price==null?[]:[{...l,price:x.price,saved:l.price}];});
export const slipOf=l=>({sport:'nba',player:l.name,market:l.stat,side:l.side,...(l.milestone!=null?{milestone:l.milestone}:{line:l.line}),...(l.tip?{tip:l.tip}:{day:l.date})});
const usable=x=>Math.abs(Number(x?.f))>=100?Number(x.f):null;
// Takes over a newer price the slip buttons have already read, so an entry and its button never disagree. True when it is a different price.
export function follow(l,read=priceNow){
  const x=read(slipOf(l)), have=live.by.get(l.key);
  if(!x||have&&have.at>=x.at)return false;
  const price=usable(x.now);live.by.set(l.key,{price,at:x.at});
  return price!==(have?have.price:l.price);
}
export async function checkPrices(build,{ask=pricesFor,look=checked,rounds=30,also=()=>[]}={}){
  let changed=false;
  for(let i=0;i<rounds;i++){
    let need=build().flatMap(t=>t.legs).filter(l=>!look(l));
    // The first time, the most promising other legs are asked for too, so replacements are already checked.
    if(!i&&need.length)need=[...new Map([...need,...also().filter(l=>!look(l))].map(l=>[l.key,l])).values()];
    if(!need.length){live.at=Date.now();live.failed=false;return changed;}
    const got=await ask(need.map(slipOf));
    if(!got.some(Boolean)){live.failed=true;return changed;}
    need.forEach((l,n)=>{
      const price=usable(got[n]);   // no answer for this game: its price cannot be confirmed, so the leg is left out
      live.by.set(l.key,{price,at:Date.now()});changed||=price!==l.price;
    });
  }
  return changed;
}
