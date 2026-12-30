// Ends the process, as a cancelled job would, at the write step numbered STOP_AT (openings, flushes, renames and removals in the
// tracker folder count). Prints how many steps there were when it gets to the end. Used by test/record-files.test.mjs.
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
if(process.env.STOP_AT){
  const stop=+process.env.STOP_AT;let step=0;
  const count=path=>{if(/[\\/]tracker[\\/]/.test(String(path))&&++step===stop)process.kill(process.pid,'SIGKILL');};
  for(const name of ['rename','rm']){const real=fs[name];fs[name]=async(path,...rest)=>{count(path);return real(path,...rest);};}
  const open=fs.open;
  fs.open=async(path,flags)=>{
    const file=await open(path,flags);
    // Half of the text reaches the disk before the stop.
    if(flags==='w'){count(path);const write=file.writeFile.bind(file);file.writeFile=async text=>{await write(text.slice(0,text.length>>1));count(path);await write(text.slice(text.length>>1));};}
    return file;
  };
  syncBuiltinESMExports();
  process.on('exit',()=>console.log('write steps '+step));
}
