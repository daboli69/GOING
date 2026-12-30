// Saves the pick record so that a run stopped at any moment leaves either the whole old record or the whole new one.
//   1. Every changed file is written in full beside the old one, as NAME.new, and flushed to disk.
//   2. record.commit is put in place. It lists those files: from here on the new record counts.
//   3. Each NAME.new replaces NAME, and record.commit is removed.
// Stopped before 2: the old files were never touched and the .new files are thrown away. Stopped after 2: `recoverRecord`
// finishes step 3. The tracker does that when it starts and tracker-store.sh before it saves (`node record-files.mjs recover DIR`).
import {open,readFile,readdir,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const commit='record.commit', extra='.new';
const missing=error=>{if(error.code==='ENOENT')return null;throw error;};
async function flushed(path,text){
  const file=await open(path,'w');
  try{await file.writeFile(text);await file.sync();}finally{await file.close();}
}
// Makes the renames themselves last through a power cut, where the system allows it.
async function flushFolder(dir){const folder=await open(dir,'r').catch(()=>null);await folder?.sync().catch(()=>{});await folder?.close();}

async function finish(dir,names){
  for(const name of names)await rename(join(dir,name+extra),join(dir,name)).catch(missing);   // already moved before the stop
  await flushFolder(dir);
  await rm(join(dir,commit),{force:true});
}
// Returns 'finished' when an interrupted save was completed, 'discarded' when it was undone, null when there was none.
export async function recoverRecord(dir){
  const files=await readdir(dir).catch(missing)||[], plan=files.includes(commit)?JSON.parse(await readFile(join(dir,commit),'utf8')):null;
  if(plan)await finish(dir,plan);
  const left=files.filter(f=>f.endsWith(extra)&&!plan?.includes(f.slice(0,-extra.length)));
  for(const f of left)await rm(join(dir,f),{force:true});
  return plan?'finished':left.length?'discarded':null;
}
// `files` is {name: text}. Files whose text did not change are left alone. Returns the names written.
export async function saveRecord(dir,files){
  const changed=[];
  for(const [name,text] of Object.entries(files))if(await readFile(join(dir,name),'utf8').catch(missing)!==text)changed.push(name);
  if(!changed.length)return changed;
  for(const name of changed)await flushed(join(dir,name+extra),files[name]);
  await flushed(join(dir,commit+extra),JSON.stringify(changed));
  await rename(join(dir,commit+extra),join(dir,commit));
  await flushFolder(dir);
  await finish(dir,changed);
  return changed;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [verb,dir]=process.argv.slice(2);
  if(verb!=='recover'||!dir){console.error('Usage: record-files.mjs recover DIR');process.exit(2);}
  const done=await recoverRecord(dir);
  if(done)console.log(`An interrupted save of the pick record was ${done}.`);
}
