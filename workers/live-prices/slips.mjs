// Bet slips: the sportsbooks' own numbers for each bet, so a price on a page can open that bet in the book's app.
// scripts/bet-slips.mjs sends them as it reads prices. A page asks for the bets it is showing, never for a whole board.
// `store` is {games(sport), putGame(id,sport,start,body), dropGame(id), seen(sport), putSeen(sport,body)}.
// A price may be 3 hours old when the game is far off, 1 hour within 6 hours of the start, and 10 minutes once it has started.
export const LIMITS={bets:80,keys:4,staleMs:3*36e5,nearMs:36e5,near:6*36e5,playMs:10*60000,overMs:8*36e5,game:900_000};
const oldest=(g,now)=>{const left=Date.parse(g.iso)-now;return left<=0?LIMITS.playMs:left<LIMITS.near?LIMITS.nearMs:LIMITS.staleMs;};
const text=(x,n=120)=>typeof x==='string'&&x.length<=n;
const empty=x=>!Object.keys(x??{}).length;

// {sport, at, read:[market], seen:[game id], games:[{id,day,a,h,iso,e:{f,d},m:{market:{key:{f,d}}},main}]}. A market that was read replaces what was kept.
// Some reads skip bet types (First basket, halves), so the time each bet type was last read is kept as well, under "read".
export function save(store,x){
  if(!text(x?.sport,8)||!Number.isFinite(Date.parse(x.at))||!Array.isArray(x.games)||!Array.isArray(x.seen))throw new Error('unexpected format');
  const now=Date.parse(x.at), kept=new Map(store.games(x.sport).map(g=>[g.id,g])), seen=store.seen(x.sport)??{}, read=seen.read??{};
  delete seen.read;
  for(const m of Array.isArray(x.read)?x.read:x.games.flatMap(g=>Object.keys(g?.m??{})))if(text(m,40))read[m]=x.at;
  const skipped=new Set();
  for(const g of x.games){
    if(!text(g?.id)||!text(g.day,10)||!g.m||!Number.isFinite(Date.parse(g.iso)))throw new Error('unexpected format');
    const old=kept.get(g.id), m={...old?.m,...g.m};
    for(const k of Object.keys(m))if(empty(m[k]))delete m[k];
    const next={...g,m,e:{...old?.e,...g.e},main:{...old?.main,...g.main}};
    if(JSON.stringify(next).length<=LIMITS.game){store.putGame(g.id,x.sport,Date.parse(g.iso),next);kept.set(g.id,next);}
    else skipped.add(g.id);   // too big to keep, so its old prices must not count as just checked
  }
  for(const id of x.seen)if(kept.has(id)&&!skipped.has(id))seen[id]=x.at;
  for(const [id,g] of kept)if(now-Date.parse(g.iso)>LIMITS.overMs){store.dropGame(id);delete seen[id];}
  for(const id of Object.keys(seen))if(!kept.has(id))delete seen[id];
  store.putSeen(x.sport,{...seen,read});
  return x.games.length;
}

const books=['f','d'];
// The line a book has for this player and stat now, when the line asked for is gone.
const linesOf=new WeakMap();   // a market's lines by player and side, worked out once
function moved(market,key,book){
  if(!market)return null;
  let index=linesOf.get(market);
  if(!index){
    linesOf.set(market,index=new Map());
    for(const [k,v] of Object.entries(market)){const [w,l,s]=k.split('|'),at=w+'|'+s;if(!index.has(at))index.set(at,[]);index.get(at).push([Number(l),v]);}
  }
  // A line with both sides posted is the book's real line; an alternate has one side only, and is named as the closest line.
  const [who,line,side]=key.split('|'), other=side==='O'?'U':'O', both=new Set((index.get(who+'|'+other)??[]).filter(([,v])=>v[book]).map(([l])=>l));
  const posted=(index.get(who+'|'+side)??[]).filter(([,v])=>v[book]).map(([l])=>l), near=l=>l.reduce((a,x)=>a==null||Math.abs(x-line)<Math.abs(a-line)?x:a,null);
  const main=near(posted.filter(l=>both.has(l))), best=main??near(posted);
  return best==null?null:{line:best,...(main==null?{near:true}:{})};
}
// One bet: {s:sport, d:day or null, g:"AWAY@HOME" or null, m:market, k:[key, second choice]}, or {s,d,g,main:true} for a game's main lines.
// Answer: {tip, f:[price,outcome,market,event], d:[…]}, or {f:{line}} when the book moved, and nothing for a book without the bet.
export function find(store,bets,now=Date.now()){
  if(!Array.isArray(bets)||bets.length>LIMITS.bets)throw new Error('unexpected format');
  const boards=new Map();
  const board=s=>{
    if(!boards.has(s)){const seen=store.seen(s)??{};
      boards.set(s,store.games(s).filter(g=>now-Date.parse(seen[g.id])<=oldest(g,now)&&now-Date.parse(g.iso)<LIMITS.overMs)
        .map(g=>({...g,at:seen[g.id],m:Object.fromEntries(Object.entries(g.m).filter(([m])=>!(now-Date.parse(seen.read?.[m])>oldest(g,now))))})).sort((a,b)=>a.iso<b.iso?-1:1));}
    return boards.get(s);
  };
  return bets.map(b=>{
    if(!text(b?.s,8)||!b.main&&(!text(b.m,40)||!Array.isArray(b.k)||!b.k.length||b.k.length>LIMITS.keys||!b.k.every(k=>text(k))))return null;
    const games=board(b.s).filter(g=>(!b.d||g.day===b.d)&&(!b.g||g.a+'@'+g.h===b.g)), out={};
    const take=(g,m,k,c)=>{const v=g.m[m]?.[k]?.[c];return v?[...v,...(v.length<3?[null]:[]),g.e[c]]:null;};
    if(b.main){
      const g=games[0];
      if(!g)return null;
      for(const c of books){
        const {s,t}=g.main?.[c]??{}, all=g.a+'@'+g.h, row={away:take(g,'Moneyline',g.h+'|0|U',c),home:take(g,'Moneyline',g.h+'|0|O',c),
          ...(s==null?{}:{s,sa:take(g,'Spread',`${g.h}|${s}|U`,c),sh:take(g,'Spread',`${g.h}|${s}|O`,c)}),
          ...(t==null?{}:{t,o:take(g,'Total',`${all}|${t}|O`,c),u:take(g,'Total',`${all}|${t}|U`,c)})};
        if(row.away||row.home||row.sa||row.o)out[c]=row;
      }
      return {...out,at:g.at,tip:g.iso,g:g.id,a:g.a,h:g.h};
    }
    for(const g of games){
      for(const c of books)for(const k of b.k){const v=take(g,b.m,k,c);if(v){out[c]=v;break;}}
      if(!out.f||!out.d)for(const c of books)if(!out[c])for(const k of b.k){const at=moved(g.m[b.m],k,c);if(at){out[c]=at;break;}}
      if(out.f||out.d)return {...out,at:g.at,tip:g.iso,g:g.id};
    }
    return games.length?{at:games[0].at,tip:games[0].iso}:null;
  });
}
