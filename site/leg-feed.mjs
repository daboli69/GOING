// Loads the leg trackers' small daily files, only for the days a view needs, and one day's full records on request.
import {dataURL,get} from './ui.mjs';
import {trackerFiles} from './tracker-layout.mjs';
import {unpackLegs} from './columns.mjs';

export function legFeed(prefix,recent,read=get){
  const parsed=new Map(), full=new Map();
  let index=null;
  const files=()=>trackerFiles(index,prefix)||[];
  const needs=(from,dates)=>files().filter(f=>f.key.slice(0,10)>=from||dates.has(f.key.slice(0,10)));
  const isLoaded=(from,dates=new Set())=>needs(from,dates).every(f=>parsed.get(f.key)?.version===index.lite?.[f.key]);
  return {
    isLoaded,
    async load(from='',dates=new Set(),refresh=true){
      const next=refresh||!index?await read(dataURL('tracker/'+prefix+'-index.json'),null):index;
      if(trackerFiles(next,prefix)&&next.lite)index=next;
      if(!index)return {index:{},rows:[],notice:'The tracker index could not load. Try again in a moment.'};
      const wanted=needs(from,dates);
      let missing=0;
      for(let i=0;i<wanted.length;i+=6)await Promise.all(wanted.slice(i,i+6).map(async ({key})=>{
        const version=index.lite[key];
        if(parsed.get(key)?.version===version)return;
        const pack=await read(dataURL('tracker/history/'+prefix+'-lite-'+key+'-'+version+'.json.gz'),null);
        if(pack?.n>=0)parsed.set(key,{version,rows:unpackLegs(pack,recent)});else missing++;
      }));
      const rows=files().flatMap(f=>parsed.get(f.key)?.rows||[]);
      return {index,rows,notice:missing?`${missing} of ${wanted.length} days could not load. Totals use the days that did.`:
        next?.lite?'':'The latest tracker index could not load. Showing the last complete one.'};
    },
    // Full records carry notes, form splits and price history: about 1 MB a day.
    async day(date){
      if(!full.has(date)){
        const parts=await Promise.all(files().filter(f=>f.key.startsWith(date)).map(f=>read(dataURL('tracker/'+f.file))));
        full.set(date,parts.flat());
      }
      return full.get(date);
    }
  };
}
