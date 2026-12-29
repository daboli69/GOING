import {mkdir,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
import {ladderPropQuoteRecent} from '../site/christmas-ladder-alts.mjs';
import {dateKey} from '../site/ui.mjs';
import {joinNba} from './nba-book-lines.mjs';
import {american,keyMissing,propOffers,proplineReader,readBoard,teamOf} from './propline.mjs';

const teams=t=>teamCode('nba',t);
// Provider stat -> the name GOING's pages use. Only stats a page reads are kept.
export const fanaticsStats={player_points:'points',player_rebounds:'rebounds',player_assists:'assists',player_threes:'threes',
  player_points_rebounds_assists:'points_rebounds_assists',player_double_double:'double_double',player_triple_double:'triple_double',
  player_steals:'steals',player_blocks:'blocks',player_blocks_steals:'steals_blocks'};

export function fanaticsMoneylines(slate,events,now=Date.now()){
  const matched=joinNba(slate,events,now,{statuses:['FUT'],tolerance:15*60000}), games=[];
  for(const event of events){
    const game=matched.get(String(event.id)), market=event.bookmakers?.find(b=>b.key==='fanatics')?.markets?.find(m=>m.key==='h2h'&&!m.period&&!m.suspended_at);
    if(!game||!market||!ladderPropQuoteRecent(market.last_update,now))continue;
    const price=side=>{const rows=(market.outcomes||[]).filter(o=>teams(teamOf('nba',o.name))===teams(game[side]));return rows.length===1?american(rows[0].price):null;};
    const home=price('h'), away=price('a');
    if(home==null||away==null)continue;
    games.push({id:game.id,iso:game.iso,a:teams(game.a),h:teams(game.h),aName:game.aName,hName:game.hName,
      checked:market.last_update,exchanges:[],books:[{name:'Fanatics',home,away,checked:market.last_update}]});
  }
  return games;
}

export function fanaticsPlayerProps(slate,events,now=Date.now()){
  const matched=joinNba(slate,events,now), props=new Map();
  for(const o of propOffers('nba',events,now)){
    const game=matched.get(o.game.id), market=fanaticsStats[o.market];
    if(o.book!=='fanatics'||!game||!market||!o.team)continue;
    // The pages show a milestone as N ("15+") and a double-double as the 0.5 line.
    const kind=o.kind==='over_under'?'over_under':'milestone', line=o.kind==='milestone'?o.milestone:o.line;
    const side=kind==='over_under'?o.side:o.side==='Over'?'Yes':'No', key=[game.id,o.playerId??o.player,market,line,kind].join('|');
    const old=props.get(key);
    if(old?.prices[side]!=null&&old.prices[side]!==o.american){props.set(key,{...old,bad:true});continue;}
    props.set(key,{game:game.id,iso:game.iso,a:teams(game.a),h:teams(game.h),team:teams(o.team),player:o.player,book:'Fanatics',market,line,kind,
      ...old,prices:{...old?.prices,[side]:o.american},checked:o.checked});
  }
  return [...props.values()].filter(q=>!q.bad)
    .sort((a,b)=>a.iso.localeCompare(b.iso)||a.player.localeCompare(b.player)||a.market.localeCompare(b.market)||a.line-b.line);
}

async function capture(out){
  const key=process.env.PROPLINE_API_KEY;
  if(!key){console.log('Fanatics NBA prices: '+keyMissing+'.');return;}
  const date=dateKey();
  const official=await fetch(ESPN+'/'+sportPath.nba+'/scoreboard?dates='+date.replaceAll('-',''),
    {signal:AbortSignal.timeout(10000)});
  if(!official.ok)throw new Error('ESPN NBA scoreboard unavailable');
  const payload=await official.json();
  if(!Array.isArray(payload?.events))throw new Error('ESPN NBA scoreboard format was unexpected');
  const schedules=scoreboard({events:payload.events.filter(e=>e.status?.type?.state==='pre')},'nba');
  const events=new Map(payload.events.map(e=>[String(e.id),e]));
  for(const game of schedules){
    const sides=events.get(String(game.id))?.competitions?.[0]?.competitors;
    game.aName=sides?.find(c=>c.homeAway==='away')?.team?.displayName;
    game.hName=sides?.find(c=>c.homeAway==='home')?.team?.displayName;
  }
  const now=Date.now(), offers=await readBoard(proplineReader(key,{behind:true,timeout:90000}),'nba',['h2h',...Object.keys(fanaticsStats)],'fanatics,draftkings');   // DraftKings' spelling of names is used
  const games=fanaticsMoneylines(schedules,offers,now), props=fanaticsPlayerProps(schedules,offers,now);
  if(schedules.some(g=>Date.parse(g.iso)>now)&&!joinNba(schedules,offers,now).size)throw new Error('The odds provider matched none of today’s NBA games.');
  await mkdir(dirname(out),{recursive:true});
  await writeFile(out,JSON.stringify({checked:new Date(now).toISOString(),through:date,games,props})+'\n');
  console.log('Fanatics NBA board · '+games.length+' moneylines and '+props.length+' player offers for '+schedules.length+' pregame games');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await capture(process.argv[2]||'site/data/market-watch/ladder-fanatics-nba.json');
