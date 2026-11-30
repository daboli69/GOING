import {dataURL,get} from './ui.mjs';
import {trackerFiles} from './tracker-layout.mjs';

export function trackerFeed(prefix,indexName=prefix+'-index',read=get,{requireComplete=false}={}){
  let lastComplete;
  const parsed=new Map();
  return async function load(){
    const index=await read(dataURL('tracker/'+indexName+'.json'),null);
    const count=index?.count??index?.picks;
    const files=trackerFiles(index,prefix);
    const valid=!!files&&Number.isInteger(count)&&count>=0&&Number.isFinite(Date.parse(index.updated));
    const groups=[];
    if(valid)for(let i=0;i<files.length;i+=6){
      groups.push(...await Promise.all(files.slice(i,i+6).map(async ({key,version,path})=>{
        const saved=parsed.get(key);
        if(version&&saved?.version===version)return saved.rows;
        const rows=await read(dataURL('tracker/'+path+'.json'),null);
        if(version&&Array.isArray(rows))parsed.set(key,{version,rows});
        return rows;
      })));
    }
    const rows=groups.filter(Array.isArray).flat();
    if(valid&&groups.every(Array.isArray)&&rows.length===count){
      if(!lastComplete||Date.parse(index.updated)>=Date.parse(lastComplete.index.updated))lastComplete={index,rows};
      return {...lastComplete,notice:''};
    }
    if(lastComplete)return {...lastComplete,notice:'The latest tracker files could not be verified. Showing the last complete snapshot.'};
    if(requireComplete)return {index:{},rows:[],notice:valid?
      'Some tracker files could not be verified. Results will appear when a complete snapshot loads.':
      'The tracker index could not load. Try again in a moment.'};
    return {index:valid?index:{},rows,notice:valid?
      `Loaded ${rows.length} of ${count} expected records. Statistics use the records available.`:
      'The tracker index could not load. Try again in a moment.'};
  };
}
