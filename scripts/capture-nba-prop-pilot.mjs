import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {nbaBdlReader} from './nba-balldontlie.mjs';
import {replayNbaOpening} from './nba-balldontlie-replay.mjs';

const out=process.argv[2]||'.cache/nba-prop-pilot';
const key=process.env.BALLDONTLIE_API_KEY;
if(!key)throw new Error('NBA pilot requires the repository Actions secret.');
const dates=['01','02','04','06','08','10','11','13','14','15','16','17','19','20','22','23','25','27','28','29']
  .map(day=>'2026-11-'+day);
const bounds={start_date:'2026-10-20',end_date:'2026-11-29',per_page:100};
const bdl=nbaBdlReader(key,{spacing:process.env.BDL_GOAT_PAID==='true'?250:12500});
const rows=await replayNbaOpening({dates,bdl,maxGames:40,gamesPerDate:2,study:true});
const pages={};
async function readAll(path,options,name,format,max=140){
  const data=[], statuses=[];
  let cursor=null;
  for(let page=0;page<max;page++){
    const r=await bdl(path,{...options,...(cursor==null?{}:{cursor})});
    statuses.push(r.status);
    if(r.status!==200||!Array.isArray(r.data))break;
    data.push(...r.data.map(format).filter(Boolean));
    cursor=r.more;
    if(cursor==null)break;
  }
  pages[name]={statuses,count:data.length,complete:statuses.at(-1)===200&&cursor==null};
  return data;
}
const games=await readAll('/nba/v1/games',bounds,'games',g=>({id:g.id,day:g.date,tip:g.datetime,
  final:g.status_state==='final'||g.status==='Final'}),8);
const stats=s=>({game:s.game?.id,player:s.player?.id,minutes:s.min,
  pts:s.pts,reb:s.reb,ast:s.ast,stl:s.stl,blk:s.blk});
const boxes=await readAll('/nba/v1/stats',bounds,'boxes',stats);
const quarters=await readAll('/nba/v1/stats',{...bounds,period:1},'quarters',stats);
const passing=await readAll('/nba/v1/stats/tracking',{...bounds,type:'passing'},'passing',
  x=>({game:x.game_id,player:x.player_id,value:x.stats?.potential_ast}));
const rebounding=await readAll('/nba/v1/stats/tracking',{...bounds,type:'rebounding'},'rebounding',
  x=>({game:x.game_id,player:x.player_id,value:x.stats?.reb_chances}));
await mkdir(out,{recursive:true});
await writeFile(join(out,'sample.json'),JSON.stringify({capturedAt:new Date().toISOString(),dates,pages,
  games,boxes,quarters,passing,rebounding,...rows})+'\n');
console.log('NBA pilot collected '+rows.snapshots.length+' games, '+rows.rows.length+' opening quote sides and '+boxes.length+' historical box rows.');
