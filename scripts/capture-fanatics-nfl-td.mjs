// Fanatics Anytime TD prices for the GOING LONG jackpot, from GOING's licensed odds provider (scripts/propline.mjs).
// Writes the live board the jackpot page reads, and appends each price change to a monthly archive in the
// tracker so Fanatics prices can later be measured against Kalshi.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {keyMissing,propOffers,proplineReader,readBoard,signed} from './propline.mjs';

const pathLimit=48;

// Fresh pregame Anytime TD offers from Fanatics, in GOING's quote format.
export function fanaticsTdQuotes(events,now=Date.now()){
  const out=new Map();
  for(const o of propOffers('nfl',events,now)){
    if(o.book!=='fanatics'||o.market!=='player_anytime_td'||o.side!=='Over'||!o.team)continue;
    const player=o.playerId??o.player;
    out.set(o.game.id+'|'+player,{player:o.player,team:o.team,pos:null,market:'Anytime TD',line:.5,date:o.game.date,kickoff:o.game.iso,a:o.game.a,h:o.game.h,
      over:signed(o.american),provider:'Fanatics',capturedAt:o.checked,source:{game:o.game.id,player}});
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

async function capture(out,tracker){
  const key=process.env.PROPLINE_API_KEY;
  if(!key){console.log('Fanatics NFL TD prices: '+keyMissing+'.');return;}
  const now=Date.now(), events=(await readBoard(proplineReader(key,{behind:true,timeout:90000}),'nfl','player_anytime_td','fanatics')).filter(e=>Date.parse(e.commence_time)-now<8*86400000);
  const quotes=fanaticsTdQuotes(events,now);
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({checked:new Date(now).toISOString(),quotes})+'\n');
  if(tracker&&quotes.length){
    const file=join(tracker,'fanatics-nfl-td-'+new Date(now).toISOString().slice(0,7)+'.json');
    const rows=await readFile(file,'utf8').then(JSON.parse).catch(()=>[]);
    await writeFile(file,JSON.stringify(archiveTdQuotes(Array.isArray(rows)?rows:[],quotes)));
  }
  console.log('Fanatics NFL TD prices · '+quotes.length+' players across '+new Set(quotes.map(q=>q.source.game)).size+' games');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await capture(process.argv[2]||'site/data/market-watch/fanatics-nfl-td.json',process.argv[3]||'site/data/tracker');
