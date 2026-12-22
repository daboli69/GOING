// Daily archive of Fanatics' NBA player-prop board (tracker/fanatics-nba-props-YYYY-MM-DD.json), because the odds
// API keeps finished games' props for about a day and then only their in-game prices. One row per game, player,
// stat, line and kind, with every price change: [minute, Over or Yes odds, Under odds], and `seen`, the last minute the
// board still showed the line (a price that did not change is otherwise the same as a line that was taken down). The Jackpot forward test
// (site/jackpot-forward.mjs) and the promo-construction study read it against Kalshi's tracked prices at the same minute.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const stats=new Set(['points','rebounds','assists','threes']);
const pathLimit=40;
export function archiveNbaProps(rows,props){
  const byKey=new Map(rows.map(r=>[r.key,r]));
  for(const q of props){
    if(!stats.has(q.market))continue;
    const over=q.prices?.Yes??q.prices?.Over, under=q.prices?.Under??null;
    if(!Number.isSafeInteger(over)&&!Number.isSafeInteger(under))continue;
    const key=[q.game,q.player,q.market,q.line,q.kind].join('|'), minute=Math.floor(Date.parse(q.checked)/60000);
    if(!Number.isFinite(minute))continue;
    const row=byKey.get(key)??{key,game:q.game,iso:q.iso,a:q.a,h:q.h,team:q.team,player:q.player,market:q.market,line:q.line,kind:q.kind,path:[]};
    const last=row.path.at(-1);
    if(!last||minute>last[0]&&(last[1]!==(over??null)||last[2]!==under)){
      row.path.push([minute,over??null,under]);
      if(row.path.length>pathLimit)row.path.splice(1,1);
    }
    row.seen=Math.max(row.seen??0,minute);
    byKey.set(key,row);
  }
  return [...byKey.values()];
}

async function main(board,tracker){
  const data=await readFile(board,'utf8').then(JSON.parse).catch(()=>null);
  if(!data?.props?.length||!data.through){console.log('Fanatics NBA archive: no current board.');return;}
  await mkdir(tracker,{recursive:true});
  const file=join(tracker,'fanatics-nba-props-'+data.through+'.json');
  const rows=await readFile(file,'utf8').then(JSON.parse).catch(()=>[]);
  const out=archiveNbaProps(Array.isArray(rows)?rows:[],data.props);
  await writeFile(file,JSON.stringify(out));
  console.log('Fanatics NBA archive · '+out.length+' offers for '+data.through);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
  await main(process.argv[2]||'site/data/market-watch/ladder-fanatics-nba.json',process.argv[3]||'site/data/tracker');
