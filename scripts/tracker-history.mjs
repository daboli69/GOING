// Publishes tracker files under names that carry a hash of their contents, so a browser can keep them for good.
// They are gzip files: the record is about 400 MB as plain JSON, and a Pages site may hold 1 GB. Leg days also get a
// small summary file, which is what the leg tracker pages read.
import {createHash} from 'node:crypto';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {gzip} from 'node:zlib';
import {trackerFiles} from '../site/tracker-layout.mjs';
import {packLegs,packRows} from '../site/columns.mjs';
import * as nba from '../site/nba-parlay-tracker.mjs';
import * as nfl from '../site/nfl-parlay-tracker.mjs';

const zip=promisify(gzip);
const trackers=[['index','picks'],['parlay-legs-index','parlay-legs',{breakdowns:nba.breakdowns,recent:'last10'}],
  ['nfl-parlay-legs-index','nfl-parlay-legs',{breakdowns:nfl.breakdowns,recent:'last8'}]];
export const historyVersion=data=>createHash('sha256').update(data).digest('hex').slice(0,16);

export async function publishTrackerHistory(dir){
  const history=join(dir,'history');
  await mkdir(history,{recursive:true});
  const write=async (name,data)=>{const path=join(dir,name);await writeFile(path+'.tmp',await zip(data,{level:6}));await rename(path+'.tmp',path);};
  for(const [name,prefix,legs] of trackers){
    const path=join(dir,name+'.json');
    const raw=await readFile(path,'utf8').catch(err=>{if(err.code!=='ENOENT')throw err;return null;});
    if(!raw)continue;
    const index=JSON.parse(raw);
    if(!trackerFiles(index,prefix))throw new Error('Invalid tracker archive index in '+path);
    const data=new Map(), versions={}, lite={};
    for(const {stem,key} of trackerFiles(index,prefix)){
      const d=await readFile(join(dir,stem+'.json'));
      data.set(key,d);versions[key]=historyVersion(d);
    }
    index.versions=versions;index.packed=true;
    for(const file of trackerFiles(index,prefix)){
      const d=data.get(file.key);data.delete(file.key);
      const rows=!file.part||legs?JSON.parse(d):null, jobs=[write(file.file,file.part?d:JSON.stringify(packRows(rows)))];
      if(legs){
        const text=JSON.stringify(packLegs(rows,legs));
        lite[file.key]=historyVersion(text);
        jobs.push(write(liteFile(prefix,file.key,lite[file.key]),text));
      }
      await Promise.all(jobs);
      // Later build steps read the monthly pick files. Daily leg files have no other reader.
      if(file.part)await rm(join(dir,file.stem+'.json'));
    }
    if(legs)index.lite=lite;
    await writeFile(path,JSON.stringify(index));
  }
}
export const liteFile=(prefix,key,version)=>'history/'+prefix+'-lite-'+key+'-'+version+'.json.gz';
