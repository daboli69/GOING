import {readFile,readdir,rename,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {trackerFiles} from '../site/tracker-layout.mjs';

// Daily leg files of at most 16 MB, for the NBA (parlay-legs) and NFL (nfl-parlay-legs) trackers.
export const trackerPartLimit=16*1024*1024;

export async function readLegTracker(dir,prefix='parlay-legs'){
  const read=async name=>JSON.parse(await readFile(join(dir,name),'utf8'));
  const indexName=prefix+'-index.json';
  const previous=await read(indexName).catch(err=>{if(err.code==='ENOENT')return null;throw err;});
  const legacy=(await readdir(dir)).filter(file=>file.startsWith(prefix+'-')&&/^\d{4}-\d\d\.json$/.test(file.slice(prefix.length+1)));
  const files=previous?.parts?trackerFiles(previous,prefix):null;
  if(previous?.parts&&!files)throw new Error('Invalid Leg tracker archive index.');
  const names=files?files.map(f=>f.stem+'.json'):legacy;
  const store=new Map(), changed=new Set();
  for(const name of names){
    const records=await read(name);
    if(!Array.isArray(records))throw new Error('Invalid Leg tracker records in '+name);
    for(const leg of records){
      if(!leg?.k||!/^\d{4}-\d\d-\d\d$/.test(leg.date)||store.has(leg.k))throw new Error('Invalid or duplicate tracked leg in '+name);
      store.set(leg.k,leg);
      if(!files)changed.add(leg.date);
    }
  }
  if(previous&&store.size!==previous.count)throw new Error('Leg tracker stored count does not match the index.');
  return {previous,legacy,files:files||[],store,changed};
}

export async function saveLegTracker(dir,state,metadata,{limit=trackerPartLimit,prefix='parlay-legs'}={}){
  const indexName=prefix+'-index.json';
  const {legacy,files,store,changed}=state;
  const retained=new Map(), updated=new Map(), parts={};
  for(const file of files){
    const date=file.key.slice(0,10);
    if(!changed.has(date))retained.set(file.key,file);
  }
  for(const leg of store.values()){
    if(!changed.has(leg.date))continue;
    if(!updated.has(leg.date))updated.set(leg.date,[]);
    updated.get(leg.date).push(leg);
  }
  const addPart=(month,key)=>(parts[month]??=[]).push(key);
  for(const file of retained.values())addPart(file.month,file.key);
  const staged=[];
  for(const [date,records] of updated){
    records.sort((a,b)=>a.tip.localeCompare(b.tip)||a.k.localeCompare(b.k));
    let chunk=[], bytes=2, sequence=0;
    const stage=async ()=>{
      const key=date+'-'+String(++sequence).padStart(3,'0');
      const file=join(dir,prefix+'-'+key+'.json');
      await writeFile(file+'.tmp','['+chunk.join(',')+']');
      staged.push(file);
      addPart(date.slice(0,7),key);
      chunk=[];bytes=2;
    };
    for(const record of records){
      const text=JSON.stringify(record), size=Buffer.byteLength(text);
      if(size+2>limit)throw new Error('A single Leg tracker record exceeds the archive file limit.');
      if(bytes+size+(chunk.length?1:0)>limit)await stage();
      bytes+=size+(chunk.length?1:0);
      chunk.push(text);
    }
    if(chunk.length)await stage();
  }
  for(const keys of Object.values(parts))keys.sort();
  const months=Object.keys(parts).sort();
  const expected=new Set(Object.values(parts).flat());
  const index=join(dir,indexName);
  await writeFile(index+'.tmp',JSON.stringify({...metadata,months,parts,count:store.size}));
  for(const path of staged)await rename(path+'.tmp',path);
  await rename(index+'.tmp',index);
  const retired=files.filter(f=>!expected.has(f.key)).map(f=>f.stem+'.json');
  for(const name of [...legacy,...retired])await rm(join(dir,name),{force:true});
}
