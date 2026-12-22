// Publishes an empty archive for a season that has started but has no results yet. Names of teams carry over from last season.
// It writes nothing when last season's archive is missing too, or once a season is 60 days old: by then a missing file is a
// failed download, not a new season.
import {access,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {emptySeason,seasonFor,seasonStart} from '../site/season.mjs';

export async function ensureSeasons(dir,day){
  const read=file=>readFile(join(dir,file),'utf8').then(JSON.parse).catch(()=>null),made=[];
  for(const sport of Object.keys(emptySeason)){
    const year=seasonFor(sport,day),files=emptySeason[sport](year),last=await read(Object.keys(emptySeason[sport](year-1))[0]);
    const opened=Date.parse((sport==='nba'?year-1:year)+'-'+seasonStart[sport]);
    if(!last||Date.parse(day)-opened>60*86400000)continue;
    for(const [file,empty] of Object.entries(files)){
      if(await access(join(dir,file)).then(()=>true,()=>false))continue;
      await writeFile(join(dir,file),JSON.stringify(empty.teams?{...empty,teams:last.teams||{}}:empty));made.push(file);
    }
  }
  return made;
}
