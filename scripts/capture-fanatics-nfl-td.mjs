// Fanatics Anytime TD prices for the GOING LONG jackpot, from the balldontlie NFL player-prop feed.
// Writes the live board the jackpot page reads, and appends each price change to a monthly archive in the
// tracker so Fanatics prices can later be measured against Kalshi. The provider keeps no history itself.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {teamCode} from '../site/market-watch-data.mjs';

const etDate=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
const american=v=>Number.isSafeInteger(v)&&Math.abs(v)>=100?v:null;
const signed=v=>v>0?'+'+v:String(v);
const pathLimit=48;

// Fresh pregame Anytime TD offers from Fanatics, in GOING's quote format.
export function fanaticsTdQuotes(games,players,offers,now=Date.now()){
  const gameById=new Map(games.filter(g=>Number.isSafeInteger(g.id)&&Date.parse(g.date)>now&&!['in','post'].includes(g.status_state))
    .map(g=>[g.id,g]));
  const people=new Map(players.map(p=>[p.id,p]));
  const out=new Map();
  for(const offer of offers){
    const game=gameById.get(offer.game_id),p=people.get(offer.player_id),odds=american(offer.market?.odds);
    if(offer.vendor!=='fanatics'||offer.prop_type!=='anytime_td'||!game||!p||odds==null)continue;
    const a=teamCode('nfl',game.visitor_team?.abbreviation),h=teamCode('nfl',game.home_team?.abbreviation);
    const team=teamCode('nfl',p.team?.abbreviation);
    if(!a||!h||![a,h].includes(team))continue;
    const quote={player:`${p.first_name} ${p.last_name}`.trim(),team,pos:p.position_abbreviation??null,market:'Anytime TD',line:.5,
      date:etDate(game.date),kickoff:game.date,a,h,over:signed(odds),provider:'Fanatics',capturedAt:offer.updated_at,source:{game:game.id,player:p.id}};
    const key=game.id+'|'+p.id,old=out.get(key);
    if(!old||Date.parse(old.capturedAt)<Date.parse(quote.capturedAt))out.set(key,quote);
  }
  return [...out.values()].sort((x,y)=>x.kickoff.localeCompare(y.kickoff)||x.player.localeCompare(y.player));
}

// Monthly archive: one row per game and player with every price change (minute, odds), first entry kept.
export function archiveTdQuotes(rows,quotes){
  const byKey=new Map(rows.map(r=>[r.key,r]));
  for(const q of quotes){
    const key=q.source.game+'|'+q.source.player,minute=Math.floor(Date.parse(q.capturedAt)/60000),odds=Number(q.over);
    const row=byKey.get(key)??{key,date:q.date,kickoff:q.kickoff,a:q.a,h:q.h,team:q.team,player:q.player,pos:q.pos,path:[]};
    const last=row.path.at(-1);
    if(!last||last[1]!==odds&&minute>last[0]){
      row.path.push([minute,odds]);
      if(row.path.length>pathLimit)row.path.splice(1,1);
    }
    byKey.set(key,row);
  }
  return [...byKey.values()];
}

function reader(key){
  const spacing=process.env.BDL_GOAT_PAID==='true'?250:12500;
  let next=0;
  return async(path,params)=>{
    const url=new URL(path,'https://api.balldontlie.io');
    for(const [k,v] of Object.entries(params))for(const value of Array.isArray(v)?v:[v])url.searchParams.append(k,value);
    const slot=Math.max(next,Date.now());
    next=slot+spacing;
    await wait(Math.max(0,slot-Date.now()));
    const response=await fetch(url,{headers:{Authorization:key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
    if(!response.ok)throw new Error('NFL odds provider returned '+response.status+' for '+path);
    const {data,meta}=await response.json();
    if(!Array.isArray(data))throw new Error('NFL odds provider response was unexpected');
    return {data,more:meta?.next_cursor??null};
  };
}

async function capture(out,tracker){
  const key=process.env.BALLDONTLIE_API_KEY;
  if(!key){console.log('Fanatics NFL TD prices unavailable without the odds credential.');return;}
  const read=reader(key),now=Date.now();
  const dates=Array.from({length:8},(_,i)=>etDate(new Date(now+i*86400000).toISOString()));
  const games=(await read('/nfl/v1/games',{'dates[]':dates,per_page:100})).data.filter(g=>Date.parse(g.date)>now);
  const results=await Promise.allSettled(games.map(g=>read('/nfl/v1/odds/player_props',{game_id:g.id,prop_type:'anytime_td','vendors[]':['fanatics']})));
  const failed=results.filter(r=>r.status==='rejected');
  if(failed.length)console.warn('Fanatics NFL TD prices: '+failed.length+' of '+games.length+' game requests failed ('+failed[0].reason.message+').');
  const offers=results.flatMap(r=>r.status==='fulfilled'?r.value.data:[]);
  const ids=[...new Set(offers.map(o=>o.player_id).filter(Number.isSafeInteger))];
  const players=[];
  for(let i=0;i<ids.length;i+=100){
    try{players.push(...(await read('/nfl/v1/players',{'player_ids[]':ids.slice(i,i+100),per_page:100})).data);}
    catch(e){console.warn('Fanatics NFL TD prices could not resolve one player batch: '+e.message);}
  }
  const quotes=fanaticsTdQuotes(games,players,offers,now);
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({checked:new Date(now).toISOString(),quotes})+'\n');
  if(tracker&&quotes.length){
    const file=join(tracker,'fanatics-nfl-td-'+new Date(now).toISOString().slice(0,7)+'.json');
    const rows=await readFile(file,'utf8').then(JSON.parse).catch(()=>[]);
    await writeFile(file,JSON.stringify(archiveTdQuotes(Array.isArray(rows)?rows:[],quotes)));
  }
  console.log('Fanatics NFL TD prices · '+quotes.length+' players across '+new Set(quotes.map(q=>q.source.game)).size+' of '+games.length+' upcoming games');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await capture(process.argv[2]||'site/data/market-watch/fanatics-nfl-td.json',process.argv[3]||'site/data/tracker');
