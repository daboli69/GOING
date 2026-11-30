import {createHash} from 'node:crypto';
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {trackerFiles} from '../site/tracker-layout.mjs';

const trackers=[['index','picks'],['parlay-legs-index','parlay-legs'],['nfl-parlay-legs-index','nfl-parlay-legs']];
export const historyVersion=data=>createHash('sha256').update(data).digest('hex').slice(0,16);

export async function publishTrackerHistory(dir){
  const history=join(dir,'history');
  await mkdir(history,{recursive:true});
  for(const [name,prefix] of trackers){
    const path=join(dir,name+'.json');
    const raw=await readFile(path,'utf8').catch(err=>{if(err.code!=='ENOENT')throw err;return null;});
    if(!raw)continue;
    const index=JSON.parse(raw);
    const files=trackerFiles(index,prefix);
    if(!files)throw new Error('Invalid tracker archive index in '+path);
    const versions={};
    for(const {stem,key,part} of files){
      const original=join(dir,stem+'.json'), data=await readFile(original);
      const version=historyVersion(data);
      const immutable=join(history,stem+'-'+version+'.json');
      if(part)await rename(original,immutable);
      else await writeFile(immutable,data);
      versions[key]=version;
    }
    index.versions=versions;
    await writeFile(path,JSON.stringify(index));
  }
}
