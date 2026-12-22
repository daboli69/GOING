// Which season archives are due. Two groups refresh on their own: 'main' (nflverse and hoopR: NFL, NBA) and 'nhl'.
// site/data/archive.json: {updated: the older group's date, groups: {main: {updated, tried}, nhl: {updated, tried}}}.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export const groups=['main','nhl'];
const time=x=>Date.parse(x)||0;
// Older files had one date for everything.
export function normalizeArchive(raw){
  const of=k=>({updated:raw?.groups?.[k]?.updated??(raw?.groups?null:raw?.updated??null),tried:raw?.groups?.[k]?.tried??null});
  return {groups:Object.fromEntries(groups.map(k=>[k,of(k)]))};
}
export const oldest=stamp=>groups.map(k=>stamp.groups[k].updated).reduce((a,b)=>time(a)<=time(b)?a:b);
// dues: the refresh times that apply today, in ms. A group is due when a passed due time is newer than its last success.
// After a failure it waits an hour before the next try.
export function archivePlan(raw,dues,now,retry=3600000){
  const stamp=normalizeArchive(raw), due=Math.max(0,...dues.filter(d=>d<=now));
  return groups.filter(k=>{const g=stamp.groups[k];return time(g.updated)<due&&now-time(g.tried)>=retry;});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const raw=await readFile(new URL('../site/data/archive.json',import.meta.url),'utf8').then(JSON.parse).catch(()=>null);
  console.log(archivePlan(raw,process.argv.slice(2).map(s=>Number(s)*1000),Date.now()).join(','));
}
