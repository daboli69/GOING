// Is a recorded pick's line really gone, or can its price just not be read? Used by scripts/track.mjs; pure functions, no files.
//
// The answer comes from the price rows themselves, one pick at a time, never from how many picks are missing:
//   - A row that names him, his market and his game is still posted. Every tool accounts for the rows it can match, listing the
//     ones its own rule leaves out as `skip`. A row no tool accounts for was not matched, so the pick stays.
//   - A damaged row (no name, an unknown market, a game that is not on the slate, no line) might be his if nothing readable in it
//     says otherwise. Picks it might be stay; every other pick is judged as usual.
//   - A name nobody recognises is normal for a rookie, but it may also be his, spelled in a way that does not match. What tells
//     them apart is having been posted together: a name that was already there when his own price was last seen is someone else.
//     So the tracker keeps when each such name first appeared. Without that, the name may be his. A sighting in an incomplete
//     feed proves nothing, since an old row can stand next to its own replacement: then `confirmed` keeps the time before it.
// No row that is or might be his: the line was withdrawn.
import {nbaName} from '../site/nba-names.mjs';
import {marketOf} from '../site/pick-core.mjs';
import {series} from './market-data.mjs';

const plain=x=>typeof x==='string'?nbaName(x):'';
// Bets the feed lists like players: a team's defense, and nobody scoring.
const noPlayer=x=>/ D\/ST$|^No Touchdown$/i.test(x);
const isId=x=>typeof x==='number'||typeof x==='string'&&x.trim()!=='';
const isLine=x=>(typeof x==='number'||typeof x==='string'&&x.trim()!=='')&&Number.isFinite(+x)&&+x>=0;
const isPrice=x=>(typeof x==='number'||typeof x==='string'&&/^[+-]?\d+$/.test(x))&&Number.isFinite(+x)&&Math.abs(+x)>=100;

// Splits posted rows into the ones the tools may use and the damaged ones. `games` are the ones a row may be for: [{id, a, h, day}].
export function readQuotes(sport,quotes,games){
  const usable=[], rows=[], damaged=[], known=new Set(Object.keys(series[sport]||{}).map(m=>m.toLowerCase()));
  for(const q of quotes){
    if(!q||typeof q!=='object'){damaged.push({why:'is not a price record',name:'',games:null,market:null});continue;}
    const market=marketOf(q.market), name=plain(q.player), id=isId(q.id)?String(q.id):null;
    if(!market&&typeof q.market==='string'&&known.has(q.market.toLowerCase()))continue;   // a market no pick tool uses
    const places=games.filter(g=>(!q.a||q.a===g.a)&&(!q.h||q.h===g.h)&&(!q.date||q.date===g.day)&&(!q.team||q.team===g.a||q.team===g.h));
    const row={name,id,market,games:places.length?new Set(places.map(g=>String(g.id))):null,noPlayer:typeof q.player==='string'&&noPlayer(q.player.trim()),bad:{}};
    const why=!name&&!id?'has no player name':!market?'has an unknown market':!places.length?'does not match a game on the slate':!isLine(q.line)?'has no usable line':null;
    // The feed itself leaves out a listing that has no line, so an empty one is only worth a report when a pick depends on it.
    if(why){damaged.push({...row,why,quiet:q.line==null&&why==='has no usable line'});continue;}
    for(const side of ['over','under'])if(q[side]!=null&&!isPrice(q[side]))row.bad[side]=true;
    if(q.over==null&&q.under==null)row.bad={over:true,under:true};
    rows.push(row);
    usable.push(row.bad.over||row.bad.under?{...q,over:row.bad.over?null:q.over,under:row.bad.under?null:q.under}:q);
  }
  return {usable,rows,damaged};
}

// `captures` come from runCapture, `games` (Map by id) are the ones still to start, `pending` the recorded picks on them. `since`
// says when each unknown name ('sport|game|market|name') first appeared, in an unbroken run of complete feeds.
export function quoteJudge(sport,{rows,damaged},captures,{games,pending=[],since={},now}){
  const accounts=new Map(), recognised=new Set();
  for(const c of captures)for(const pick of [...c.picks,...c.skipped]){
    if(pick.line==null)continue;
    const key=[pick.game,pick.market,pick.id].join('|'), place=pick.game+'|'+pick.market;
    if(!accounts.has(key))accounts.set(key,new Set());
    accounts.get(key).add(c.tool);
    recognised.add(place+'|'+pick.id);recognised.add(place+'|'+plain(String(pick.title||'').split(' · ')[0]));
  }
  const ran=new Set(captures.map(c=>c.tool)), strangers=[], recorded=new Set(pending.map(p=>p.game+'|'+plain(p.player)));
  // Where every tool of a market failed nobody was recognised, so the names there say nothing about who is new.
  const failed=(game,market)=>captures.filter(c=>c.markets.includes(market)&&(!c.games||c.games.map(String).includes(game))).every(c=>c.status==='failed');
  for(const row of rows)for(const game of row.games)if(games.has(game)){
    const place=game+'|'+row.market;
    if(!row.noPlayer&&!recognised.has(place+'|'+row.name)&&!recognised.has(place+'|'+row.id)&&!recorded.has(game+'|'+row.name)&&!failed(game,row.market))strangers.push({game,market:row.market,key:[sport,game,row.market,row.name||row.id].join('|')});
  }
  // A name on two prices of one market belongs to nobody, so it is never taken for a known one.
  const times=new Map();
  for(const x of strangers)times.set(x.key,(times.get(x.key)||0)+1);
  for(const x of strangers)x.since=times.get(x.key)===1&&Date.parse(since[x.key])<=now?since[x.key]:null;
  const names=(row,p)=>row.id===p.id||!!row.name&&row.name===plain(p.player);
  const at=(row,p)=>(!row.market||row.market===p.market)&&(!row.games||row.games.has(p.game));
  const accounted=p=>Object.keys(p.tools||{}).every(tool=>!ran.has(tool)||accounts.get([p.game,p.market,p.id].join('|'))?.has(tool));
  // Why this pick's line cannot be called withdrawn, or null when it can.
  function doubt(p){
    const own=rows.filter(row=>names(row,p)&&at(row,p));
    if(own.length)return own.some(row=>row.bad[p.side.toLowerCase()])?'has an unreadable price':accounted(p)?null:'is posted but was not matched';
    if(p.odds==null&&accounted(p))return null;
    const row=damaged.find(row=>(!row.name&&!row.id||names(row,p))&&at(row,p));
    if(row)return row.why;
    const together=x=>Date.parse(x.since)<=Date.parse(p.confirmed===undefined?p.at:p.confirmed);
    return strangers.some(x=>x.game===p.game&&x.market===p.market&&!together(x))?'has a name that matches no player':null;
  }
  // When each unknown name first appeared, for the next run. Only for a complete feed: an incomplete one can hold an old row next to
  // the damaged one that replaced it. For the same reason a new name is not added while a damaged row may be from its market.
  // A name that is gone is forgotten, unless prices of its market are damaged or new to us (then its own may be one of them) or no
  // tool could read that market.
  const damage=x=>damaged.some(row=>at(row,x)), there=new Set(strangers.map(x=>x.key));
  const absent=Object.keys(since).map(key=>{const [of,game,market]=key.split('|');return {key,of,game,market};})
    .filter(x=>x.of===sport&&games.has(x.game)&&!there.has(x.key)&&(damage(x)||failed(x.game,x.market)||strangers.some(y=>y.game===x.game&&y.market===x.market&&!y.since)));
  const firstSeen=()=>Object.fromEntries([
    ...strangers.filter(x=>x.since||times.get(x.key)===1&&!damage(x)).map(x=>[x.key,x.since||new Date(now).toISOString()]),
    ...absent.map(x=>[x.key,since[x.key]])]);
  // Whether being seen in this feed puts a pick beside every listed name of its market. Not while one of those names is absent.
  const beside=p=>!absent.some(x=>x.game===String(p.game)&&x.market===p.market);
  return {doubt,firstSeen,beside};
}

// One problem per kind of fault: how many rows, how many recorded picks were kept, and where.
export function quoteProblems(damaged,kept,games){
  const kinds=new Map(), kind=why=>{if(!kinds.has(why))kinds.set(why,{rows:0,kept:0,places:new Set()});return kinds.get(why);};
  const place=(ids,market)=>[...ids||[]].length===1?`${games.get([...ids][0])?.a}@${games.get([...ids][0])?.h} ${market||'all markets'}`:market||'any market';
  const live=damaged.filter(row=>!row.games||[...row.games].some(id=>games.has(id)));
  for(const {p,why} of kept){const x=kind(why);x.kept++;x.places.add(place([p.game],p.market));}
  for(const row of live)if(!row.quiet||kinds.has(row.why)){const x=kind(row.why);x.rows++;if(!x.kept)x.places.add(place(row.games,row.market));}
  return [...kinds].map(([why,{rows,kept,places}])=>{
    const list=[...places], where=list.slice(0,4).join(', ')+(list.length>4?` and ${list.length-4} more`:'');
    return {why,text:kept?`${kept} recorded picks kept. The price row that is or may be theirs ${why}${rows?` (${rows} such rows)`:''}: ${where}`:`${rows} price rows were not used. Each ${why}: ${where}`};
  });
}
