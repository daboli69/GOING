// What a bet cost at the owner's sportsbooks, and the fair chance at the sharp markets, when GOING made a pick. Data collection only: no
// page reads it and no pick, alert or +EV rule depends on it. docs/price-record.md describes the files.
// The alert loop passes on the answer it already has, so this costs no request at the odds provider.
//   node scripts/price-record.mjs before   just before scripts/track.mjs: keeps the latest prices and which picks were already recorded
//   node scripts/price-record.mjs after    just after it: writes the prices of the picks that run made, once and for good
import {readFile,writeFile,rename,mkdir,readdir} from 'node:fs/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {dec,normName} from '../site/quote-core.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {more} from '../site/book-lag-names.mjs';
import {propOffers} from './propline.mjs';
import {stats} from './propline-quotes.mjs';
import {liveKey} from './live-key.mjs';

export const mine=['draftkings','fanatics'], sharp=['kalshi','novig','pinnacle'], sources=[...mine,...sharp];
export const FRESH=600, CLOSE=300, BOARD_AGE=900;   // seconds: a price this old is stale, a close is seen this near the start, a board is usable this long
const HALF_DAY=12*3600, secs=t=>Math.floor((typeof t==='number'?t:Date.parse(t))/1000);
// GOING's pick markets under the provider's names. One that is not here is not in the answer the loop reads, so it stays missing.
const pickStat={nba:{Points:'Points',Rebounds:'Rebounds',Assists:'Assists',Threes:'Threes',Winner:'Moneyline'},
  nfl:{Passing:'Passing yards',Rushing:'Rushing yards',Receiving:'Receiving yards',Receptions:'Receptions','Anytime TD':'Anytime TD','First TD':'First TD',Winner:'Moneyline'}};

// Every line of a sport by game, stat, player and number: {game,stat,player,line,Over:{book:offer},Under:{...}}.
// Names the provider and ESPN write differently, for this record only: the shared list in site/nba-names.mjs also feeds the alerts and +EV rules.
const sameName={'carlton carrington':'bub carrington','cameron thomas':'cam thomas'}, nameOf=s=>{const n=normName(s);return sameName[n]??n;};
const lineKey=(game,stat,player,line)=>[game,stat,nameOf(player),Number(line)].join('|');
export function boardLines(sport,events,now){
  const names={...stats[sport],...more[sport]}, lines=new Map(), who=new Map(), t=secs(now);
  for(const o of propOffers(sport,events,now,{lines:true})){
    const stat=names[o.market];
    if(!stat||!sources.includes(o.book)||sharp.includes(o.book)&&o.kind==='milestone')continue;
    const key=lineKey(o.game.id,stat,o.player,o.line), id=who.get(key);
    // Two players with one name cannot be told apart, so neither is kept.
    if(id&&o.playerId&&id!==o.playerId){lines.set(key,null);continue;}
    if(o.playerId)who.set(key,o.playerId);
    if(lines.get(key)===null)continue;
    const line=lines.get(key)??lines.set(key,{game:o.game,stat,player:o.player,line:o.line,Over:{},Under:{}}).get(key), old=line[o.side][o.book];
    const fresh=x=>t-secs(x.checked)<=FRESH?1:0;
    if(!old||mine.includes(o.book)&&(fresh(o)-fresh(old)||dec(o.american)-dec(old.american))>0)line[o.side][o.book]=o;
  }
  for(const [k,v] of lines)if(!v)lines.delete(k);
  return lines;
}
// One side of a line: a sportsbook's odds, or a sharp market's fair chance for that side, each with the time it was last seen posted.
// `fairOver` is the +EV rule for a fair chance (scripts/plus-ev.mjs); a market it cannot read (one side, a wide spread) is null.
export function sideQuotes(line,side,fairOver){
  const other=side==='Over'?'Under':'Over';
  return Object.fromEntries(sources.map(b=>{
    const a=line?.[side]?.[b], z=line?.[other]?.[b];
    if(mine.includes(b))return [b,a?[a.american,secs(a.checked)]:null];
    const p=a&&z?fairOver(b,line.Over[b].american,line.Under[b].american):null;
    return [b,p==null?null:[+(side==='Over'?p:1-p).toFixed(4),Math.min(secs(a.checked),secs(z.checked))]];
  }));
}
export const consensus=(quotes,t)=>{const ps=sharp.map(b=>quotes[b]).filter(q=>q&&t-q[1]<=FRESH).map(q=>q[0]);return ps.length?+(ps.reduce((s,p)=>s+p,0)/ps.length).toFixed(4):null;};

/* ---------- in the alert loop ---------- */
const packed=(sport,lines)=>{
  const wanted=new Set(Object.values(pickStat[sport])), games={}, rows=[], pair=(l,b)=>{const o=l.Over[b],u=l.Under[b];return o||u?[o?.american??null,o?secs(o.checked):null,u?.american??null,u?secs(u.checked):null]:null;};
  for(const l of lines.values())if(wanted.has(l.stat)){games[l.game.id]=[l.game.a,l.game.h,l.game.iso];rows.push([l.game.id,l.stat,l.player,l.line,...sources.map(b=>pair(l,b))]);}
  return {games,lines:rows};
};
export const unpacked=board=>new Map((board?.lines??[]).map(([id,stat,player,line,...by])=>{
  const [a,h,iso]=board.games[id], x={game:{id,a,h,iso},stat,player,line,Over:{},Under:{}};
  by.forEach((q,i)=>{if(q?.[0]!=null)x.Over[sources[i]]={american:q[0],checked:q[1]*1000};if(q?.[2]!=null)x.Under[sources[i]]={american:q[2],checked:q[3]*1000};});
  return [lineKey(id,stat,player,line),x];
}));
const find=(lines,stat,player,line,a,h,start)=>[...new Map([...lines.values()].map(l=>[l.game.id,l.game])).values()]
  .filter(g=>g.a===a&&g.h===h&&Math.abs(secs(g.iso)-start)<=HALF_DAY).flatMap((g,_,all)=>all.length===1?[{game:g,line:lines.get(lineKey(g.id,stat,player,line))}]:[])[0];

// The prices of the Strong bets, kept up to the start. open: at the check that registered the bet, never changed. last: for each source the
// last price before the start and `seen`, the last check that found it posted. check: the last check of that game. All in seconds.
export function followBets(kept,tracked,lines,now,fairOver){
  const t=secs(now), refs=new Set(tracked.map(b=>b.ref)), out=Object.fromEntries(Object.entries(kept).filter(([ref])=>refs.has(ref)));
  for(const b of tracked){
    const old=out[b.ref], [a,h]=b.game.split('@'), found=find(lines,b.stat,b.player,b.line,a,h,old?.start??secs(b.tip));
    if(!found||secs(found.game.iso)<=t||old?.check>t)continue;
    const quotes=sideQuotes(found.line,b.side,fairOver), last={...old?.last};
    for(const [s,q] of Object.entries(quotes))if(q)last[s]=[...q,t];
    out[b.ref]={...(old?.open?{open:old.open}:secs(b.at)===t?{open:{at:t,...quotes}}:{}),start:secs(found.game.iso),check:t,last};
  }
  return out;
}
// send(sport, events, tracked, fairOver, now). A failure is logged and never reaches the alerts or the +EV list.
export function priceSender({token=process.env.CLOUDFLARE_API_TOKEN,url=process.env.EV_URL?.trim()||'https://live.goingplaybook.com/ev/',post=fetch,log=console.log}={}){
  const key=liveKey(token), auth={authorization:'Bearer '+key}, kept=new Map(), busy=new Set();
  if(!key)return async()=>null;
  return async(sport,events,tracked,fairOver,now)=>{
    if(busy.has(sport))return null;
    busy.add(sport);
    try{
      const path=url+sport+'/prices';
      // A new run goes on from what the last one kept. If that cannot be read, nothing is sent, so it is never overwritten.
      if(!kept.has(sport)){
        const old=await post(path,{headers:auth,signal:AbortSignal.timeout(15000)});
        if(!old.ok)throw new Error('the live Worker answered HTTP '+old.status);
        kept.set(sport,(await old.json()).bets??{});
      }
      const lines=boardLines(sport,events,now), bets=followBets(kept.get(sport),tracked,lines,now,fairOver);
      kept.set(sport,bets);
      const r=await post(path,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(15000),headers:{...auth,'content-type':'application/json'},body:JSON.stringify({at:secs(now),...packed(sport,lines),bets})});
      if(!r.ok)throw new Error('the live Worker answered HTTP '+r.status);
      return lines.size;
    }catch(e){log('::warning::Prices for the record were not saved ('+sport+'): '+e.message);return null;}
    finally{busy.delete(sport);}
  };
}
export async function readPrices({token=process.env.CLOUDFLARE_API_TOKEN,url=process.env.EV_URL?.trim()||'https://live.goingplaybook.com/ev/',get=fetch}={}){
  const key=liveKey(token), out={};
  if(key)await Promise.all(['nba','nfl'].map(async sport=>{try{
    const r=await get(url+sport+'/prices',{headers:{authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)});
    if(!r.ok)throw new Error('HTTP '+r.status);
    const d=await r.json();if(d.at)out[sport]=d;
  }catch(e){console.log('::warning::Prices for the record, '+sport+': '+e.message);}}));
  return out;
}

/* ---------- Strong +EV bets ---------- */
// How far each source's last price can be trusted as the close. verified: still posted at a check in the last five minutes before the
// scheduled start. last: seen earlier than that, or gone from the board by the last check. stale: already ten minutes old when it was read.
export function closing(prices){
  const {start,check,last={}}=prices;
  return Object.fromEntries(sources.map(s=>{
    const q=last[s];
    return [s,!q?'missing':q[2]-q[1]>FRESH?'stale':q[2]===check&&check<start&&start-check<=CLOSE?'verified':'last'];
  }));
}
// Adds the prices to the saved rows. The first `open` stays; `last` only moves forward; once the game started the row is final.
export function mergePrices(rows,files,now=Date.now()){
  const bets=Object.assign({},...Object.values(files).map(f=>f.bets??{})), t=secs(now);
  return rows.map(r=>{
    const old=r.prices, fresh=bets[r.ref], use=fresh&&!(old?.check>=fresh.check)?fresh:old;
    if(!use)return r;
    const {closing:_,open:__,...rest}=use, open=old?.open??fresh?.open, prices={...(open?{open}:{}),...rest};
    return {...r,prices:prices.start<=t?{...prices,closing:closing(prices)}:prices};
  });
}

/* ---------- picks ---------- */
export const pickKey=p=>p.k+'|'+(p.market==='Winner'?p.side:p.line);
export const ours=p=>['nba','nfl'].includes(p.sport)&&['prop','model'].includes(p.kind);
// Rows for the picks this run made: recorded at `at`, not known before it, and not in the file yet.
export function newRows({picks,at,known,have,files,fairOver}){
  const t=secs(at), lines={}, out=[];
  for(const p of picks){
    const key=pickKey(p);
    if(!ours(p)||p.at!==at||known.has(key)||have.has(key)||secs(p.start)<=t)continue;
    const file=files[p.sport], usable=file&&file.at<=t&&t-file.at<=BOARD_AGE, stat=pickStat[p.sport][p.market], model=p.market==='Winner';
    let quotes=sideQuotes(null,'Over',fairOver);
    if(usable&&stat){
      const all=lines[p.sport]??=new Map([...unpacked(file)].map(([k,l])=>[k,{...l,game:{...l.game,a:teamCode(p.sport,l.game.a),h:teamCode(p.sport,l.game.h)}}]));
      const h=teamCode(p.sport,p.h), side=model?(teamCode(p.sport,p.side)===h?'Over':'Under'):p.side;
      // A moneyline is the provider's line 0 of the home team, whatever it is called there.
      const found=model?[...all.values()].filter(l=>l.stat===stat&&l.game.a===teamCode(p.sport,p.a)&&l.game.h===h&&Math.abs(secs(l.game.iso)-secs(p.start))<=HALF_DAY):[find(all,stat,p.player,p.line,teamCode(p.sport,p.a),h,secs(p.start))?.line];
      if(found.length===1&&found[0])quotes=sideQuotes(found[0],side,fairOver);
      for(const [s,q] of Object.entries(quotes))if(q&&q[1]>t)quotes[s]=null;   // nothing seen after the pick
    }
    const stale=sources.filter(s=>quotes[s]&&t-quotes[s][1]>FRESH);
    const prob=Object.fromEntries(Object.entries(p.tools??{}).filter(([,v])=>v?.prob!=null).map(([k,v])=>[k,v.prob]));
    out.push({key,at:t,original:!!p.first&&p.first.at===at,start:secs(p.start),odds:p.odds??null,provider:p.provider??null,...(Object.keys(prob).length?{prob}:{}),board:usable?file.at:null,...quotes,...(stale.length?{stale}:{}),fair:consensus(quotes,t)});
  }
  return out;
}
const data=process.env.GOING_DATA||fileURLToPath(new URL('../site/data/',import.meta.url)), dir=join(data,'tracker'), temp=join(process.env.RUNNER_TEMP||tmpdir(),'price-record.json');
const json=async f=>JSON.parse(await readFile(f,'utf8'));
const save=async(f,x)=>{await writeFile(f+'.tmp',JSON.stringify(x));await rename(f+'.tmp',f);};
const recorded=async()=>(await Promise.all((await readdir(dir).catch(()=>[])).filter(f=>/^picks-\d{4}-\d\d\.json$/.test(f)).map(f=>json(join(dir,f))))).flat();
async function main(step){
  if(step==='before'){
    const [files,picks]=await Promise.all([readPrices(),recorded()]);
    await save(temp,{files,known:picks.filter(p=>ours(p)&&!p.result).map(pickKey)});
    return console.log('Prices for the record: '+(Object.entries(files).map(([s,f])=>`${s} ${f.lines.length} lines, ${secs(Date.now())-f.at}s old`).join('; ')||'none')+'.');
  }
  const {fairOver}=await import('./plus-ev.mjs');
  const {files,known}=await json(temp), [picks,index]=await Promise.all([recorded(),json(join(dir,'index.json'))]), at=index.updated;
  await mkdir(dir,{recursive:true});
  // A file that is there but cannot be read stops the step: it is never replaced by a shorter one.
  const old={};for(const f of (await readdir(dir)).filter(f=>/^pick-prices-\d{4}-\d\d\.json$/.test(f)))old[f]=await json(join(dir,f));
  const rows=newRows({picks,at,known:new Set(known),have:new Set(Object.values(old).flat().map(r=>r.key)),files,fairOver}), by={};
  for(const r of rows)(by['pick-prices-'+new Date(r.start*1000).toISOString().slice(0,7)+'.json']??=[]).push(r);
  for(const [f,list] of Object.entries(by))await save(join(dir,f),[...(old[f]??[]),...list]);
  console.log(`Pick prices: ${rows.length} new picks, `+sources.map(s=>s+' '+rows.filter(r=>r[s]).length).join(', ')+'.');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)main(process.argv[2]).catch(e=>{console.error(e.message);process.exit(1);});
