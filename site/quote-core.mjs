// Quote book: what each book is offering RIGHT NOW, checked before any ticket is built from it.
//
// Why this exists. The price archives (tracker/fanatics-nba-props-*, parlay-legs-*) keep every row they ever saw and record only
// price CHANGES, so a line a book has taken down still looks like a live price (Harper +100 after Fanatics moved him to -300;
// Oubre Under 2.5 after the board moved to 1.5; Wells and Wolf assists that Fanatics no longer offers at all). Tickets must be
// priced from the CURRENT board, one row at a time, and every row has to pass the gates below. Pure functions: no I/O.
//
//   buildQuoteBook({now, fanatics, dkMain, dkAlt, kalshi, injuries, ...}) -> {quotes, health}
//
// A quote is one side of one line at one book, with the market's fair chance for that side attached. A quote's `status` is 'ok'
// only if it passed every gate; anything else is kept (so the health report can say what was dropped) but never used in a ticket.
import {commonName} from './nba-names.mjs';
import {nflNicknames} from './nfl-names.mjs';
export const LIMITS={
  maxAgeMin:30,        // a row (or the Kalshi price it is compared with) older than this, at build time, is not "now"
  boardStaleMin:45,    // a whole book snapshot older than this means the capture is failing: nothing from it is used
  tipBufferMin:20,     // props come down near tip; do not build on a game that is about to start
  maxSpread:.04,       // Kalshi's own bid/ask gap: wider than this is not a price
  suspectGap:.10,      // a book 10+ points off the market is almost always a stale row or news, not an edge
  disputeGap:.08,      // two independent fair prices (Kalshi, DraftKings) farther apart than this: neither is trusted
  overround:[.995,1.16],// a two-sided quote must carry a believable margin
  ladderTol:.02        // milestone ladders must not get more likely as the line goes up
};
export const MARKETS={points:'Points',rebounds:'Rebounds',assists:'Assists',threes:'Threes'};

export const imp=a=>{
  const n=Number(String(a??'').replace(/^\++/,'+').replace('+',''));
  if(!Number.isFinite(n)||Math.abs(n)<100)return null;
  return n>0?100/(n+100):-n/(-n+100);
};
export const dec=a=>{const n=Number(String(a).replace('+',''));return n>0?1+n/100:1+100/-n;};
export const toAmerican=p=>p>=.5?String(Math.round(-100*p/(1-p))):'+'+Math.round(100*(1-p)/p);
const plainName=s=>commonName(String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[.'’`]/g,'').replace(/\b(jr|sr|ii|iii|iv|v)\b/g,'').replace(/[^a-z0-9]+/g,' ').trim());
export const normName=s=>{const name=plainName(s);return nflNicknames[name]??name;};
const minutes=(a,b)=>(Date.parse(a)-Date.parse(b))/60000;

// Kalshi strike -> {mid, spread, age}. over/under are the Yes and No asks of one strike (cents as American odds).
function kalshiFair(rows,now){
  const m=new Map();
  for(const r of rows||[]){
    const market=MARKETS[String(r.market).toLowerCase()]??r.market, o=imp(r.over), u=imp(r.under);
    if(o==null||u==null)continue;
    m.set([r.game??'',normName(r.player),market,Number(r.line)].join('|'),{mid:(o+1-u)/2,spread:o+u-1,age:minutes(now,r.capturedAt),capturedAt:r.capturedAt});
  }
  return m;
}
// DraftKings main lines (two-sided): no-vig chance of the Over, used to cross-check Kalshi.
function dkFair(rows,now){
  const m=new Map();
  for(const r of rows||[]){
    const market=MARKETS[String(r.market).toLowerCase()]??r.market, o=imp(r.over), u=imp(r.under);
    if(o==null||u==null)continue;
    m.set([r.game??'',normName(r.player),market,Number(r.line)].join('|'),{over:o/(o+u),age:minutes(now,r.capturedAt)});
  }
  return m;
}
// Injury report -> level(player, teams): 'out' | 'questionable' | null. Two players can share a name (Vikings WR Justin Jefferson and a
// Browns linebacker), so with `teamCode` (report team name -> code) and the two teams of the game, a namesake elsewhere is ignored.
export function injuryLevels(injuries,teamCode=()=>null){
  const m=new Map();
  for(const [report,list] of Object.entries(injuries||{}))for(const p of list||[]){
    const s=String(p.status||'').toLowerCase();
    const level=/\bout\b|doubtful|suspend|inactive/.test(s)?'out':/question|day|gtd|probable/.test(s)?'questionable':null;
    if(level){const name=normName(p.name);(m.get(name)??m.set(name,[]).get(name)).push({team:teamCode(report),level});}
  }
  return (player,teams=[])=>{
    const found=(m.get(normName(player))||[]).filter(x=>!x.team||!teams.length||teams.includes(x.team));
    return found.some(x=>x.level==='out')?'out':found[0]?.level??null;
  };
}

// One book row -> quotes. milestone N ("N+") is the Over of N-0.5; over_under rows carry both sides.
export function fanaticsQuotes(board){
  const out=[];
  for(const r of board?.props||[]){
    const market=MARKETS[r.market];if(!market)continue;
    const line=r.kind==='milestone'?Number(r.line)-.5:Number(r.line);
    const over=r.prices?.Yes??r.prices?.Over, under=r.prices?.Under??null;
    for(const [side,price] of [['Over',over],['Under',under]]){
      if(price==null||imp(price)==null)continue;
      out.push({sport:'NBA',book:'Fanatics',game:r.game,tip:r.iso,matchup:r.a+'@'+r.h,team:r.team,player:r.player,market,line,side,american:Number(price),
        checked:r.checked,kind:r.kind,pair:side==='Over'?under:over});
    }
  }
  return out;
}
export function dkQuotes(main,alt,gameByPlayer={}){
  const out=[];
  for(const r of main||[]){
    const market=MARKETS[String(r.market).toLowerCase()];if(!market)continue;
    for(const [side,price,pair] of [['Over',r.over,r.under],['Under',r.under,r.over]])
      if(imp(price)!=null)out.push({sport:'NBA',book:'DraftKings',player:r.player,market,line:Number(r.line),side,american:Number(String(price).replace('+','')),checked:r.capturedAt,
        matchup:r.a+'@'+r.h,date:r.date,team:r.team,kind:'over_under',pair:imp(pair)!=null?Number(String(pair).replace('+','')):null});
  }
  for(const r of alt||[]){
    const market=MARKETS[String(r.market).toLowerCase()];if(!market||imp(r.over)==null)continue;
    out.push({sport:'NBA',book:'DraftKings',player:r.player,market,line:Number(r.line),side:'Over',american:Number(String(r.over).replace('+','')),checked:r.capturedAt,
      matchup:r.a+'@'+r.h,date:r.date,team:r.team,kind:'milestone',pair:null});
  }
  return out;
}

// Gate every quote and attach the market fair chance. Returns quotes in the same order, each with status, why[] and fair.
export function gate(quotes,{now,kalshi,dkMain,injuries,boardChecked={},limits=LIMITS,tipByPlayer={},tipByGame=null,teamCode}){
  const K=kalshiFair(kalshi,now), D=dkFair(dkMain,now), injury=injuryLevels(injuries,teamCode);
  const boardStale=Object.fromEntries(Object.entries(boardChecked).map(([b,t])=>[b,t?minutes(now,t)>limits.boardStaleMin:true]));
  // Milestone ladder coherence per book/player/market: a longer milestone can't be likelier than a shorter one.
  const ladders=new Map();
  for(const q of quotes)if(q.side==='Over'&&q.kind==='milestone'){const k=[q.book,normName(q.player),q.market].join('|');(ladders.get(k)??ladders.set(k,[]).get(k)).push(q);}
  const broken=new Set();
  for(const list of ladders.values()){
    list.sort((a,b)=>a.line-b.line);
    for(let i=1;i<list.length;i++)if(imp(list[i].american)>imp(list[i-1].american)+limits.ladderTol){broken.add(list[i]);broken.add(list[i-1]);}
  }
  return quotes.map(q=>{
    // Rows that name their game are only compared with that game. A 7-day NFL board holds one player's lines for two weeks.
    const why=[], key=[normName(q.player),q.market,q.line].join('|'), k=K.get(q.game+'|'+key)??K.get('|'+key), d=D.get(q.game+'|'+key)??D.get('|'+key), p=imp(q.american);
    const tip=q.tip||(tipByGame?tipByGame[q.date+'|'+q.matchup]:tipByPlayer[normName(q.player)]), age=minutes(now,q.checked);
    let fair=null, fairSrc=null, spread=null, fairAgeMin=null;
    if(boardStale[q.book])why.push('book snapshot is stale');
    if(!(age<=limits.maxAgeMin))why.push('quote is '+(Number.isFinite(age)?Math.round(age)+' min':'of unknown age')+' old');
    if(tip&&minutes(tip,now)<limits.tipBufferMin)why.push('game is about to start or started');
    if(tipByGame&&!tip)why.push('start time is unknown');
    if(broken.has(q))why.push('milestone ladder is inconsistent');
    if(q.pair!=null&&q.kind==='over_under'){const s=p+imp(q.pair);if(s<limits.overround[0]||s>limits.overround[1])why.push('two-sided margin is not believable');}
    const level=injury(q.player,teamCode&&q.matchup?q.matchup.split('@'):[]);
    if(level==='out')why.push('listed out or doubtful');
    if(k&&k.spread<=limits.maxSpread&&k.age<=limits.maxAgeMin){fair=q.side==='Over'?k.mid:1-k.mid;fairSrc='Kalshi';spread=k.spread;fairAgeMin=Number.isFinite(k.age)?Math.max(0,Math.round(k.age)):null;}
    else if(k)why.push(k.spread>limits.maxSpread?'Kalshi spread too wide':'Kalshi price is stale');
    if(fair!=null&&d&&d.age<=limits.maxAgeMin){
      const dk=q.side==='Over'?d.over:1-d.over;
      if(Math.abs(dk-fair)>limits.disputeGap)why.push('Kalshi and DraftKings disagree by '+Math.round(Math.abs(dk-fair)*100)+' per 100');
    }
    if(fair==null&&!k)why.push('no market price to compare against');
    const gap=fair==null?null:fair-p;
    if(gap!=null&&Math.abs(gap)>limits.suspectGap)why.push('price is '+Math.round(Math.abs(gap)*100)+' per 100 off the market (stale row or news)');
    const flags=level==='questionable'?['questionable']:[];
    return {...q,tip:tip||null,bookP:p,fair,fairSrc,fairAgeMin,spread,gap,ageMin:Number.isFinite(age)?Math.round(age):null,flags,status:why.length?'dropped':'ok',why};
  });
}

export function health(quotes,{now,boardChecked={}}){
  const by={};
  for(const q of quotes){
    const h=by[q.book]??(by[q.book]={rows:0,ok:0,dropped:{}});
    h.rows++;if(q.status==='ok')h.ok++;
    for(const w of q.why){const key=w.replace(/\d+/g,'N');h.dropped[key]=(h.dropped[key]||0)+1;}
  }
  for(const [b,t] of Object.entries(boardChecked))(by[b]??(by[b]={rows:0,ok:0,dropped:{}})).checkedAgoMin=t?Math.round(minutes(now,t)):null;
  return by;
}

export function buildQuoteBook({now=new Date().toISOString(),fanatics,dkMain,dkAlt,kalshi,injuries,slate=null,limits=LIMITS}={}){
  const boardChecked={Fanatics:fanatics?.checked??null,DraftKings:(dkMain||[])[0]?.capturedAt??null};
  const tipByPlayer={};for(const r of fanatics?.props||[])tipByPlayer[normName(r.player)]=r.iso;
  // DraftKings rows carry no start time. The schedule supplies it, and a quote whose game is not on the schedule is dropped.
  const tipByGame=slate?Object.fromEntries(slate.map(g=>[g.date+'|'+g.a+'@'+g.h,g.iso])):null;
  const raw=[...fanaticsQuotes(fanatics),...dkQuotes(dkMain,dkAlt)];
  const quotes=gate(raw,{now,kalshi,dkMain,injuries,boardChecked,limits,tipByPlayer,tipByGame});
  return {generatedAt:now,quotes,health:health(quotes,{now,boardChecked})};
}
