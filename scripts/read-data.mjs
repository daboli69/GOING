// Reads a published data file in any of its forms: plain JSON, gzip, or gzip with records stored as columns.
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { unpackRows } from '../site/columns.mjs';

export function parseData(buffer,name){
  const value=JSON.parse((name.endsWith('.gz')?gunzipSync(buffer):buffer).toString('utf8'));
  return value?.columns===1?unpackRows(value):value;
}
export const readData=path=>readFile(path).then(b=>parseData(b,path));
export async function fetchData(url,options={}){
  const r=await fetch(url,{signal:AbortSignal.timeout(20000),...options});
  if(!r.ok)throw new Error('HTTP '+r.status+' for '+url);
  return parseData(Buffer.from(await r.arrayBuffer()),new URL(url).pathname);
}
