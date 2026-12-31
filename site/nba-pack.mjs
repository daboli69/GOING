// The season file behind the NBA parlay pages, packed for the download: every column is a list of its values and one text of positions in
// that list. Same rows in the same order after unpacking, for about half the download. The build packs it (scripts/build.mjs), app.mjs unpacks it.
const base=90, first=35;   // characters 35 to 125 without the backslash, which JSON writes as two
const char=i=>String.fromCharCode(i+first<92?i+first:i+first+1), at=(s,i)=>{const c=s.charCodeAt(i);return c<92?c-first:c-first-1;};
const seasonTables=['pg','tg','assists','shots'];

function packTable(table){
  const keys=Object.keys(table), rows=keys.flatMap(k=>table[k]), width=rows[0]?.length??0;
  if(rows.some(r=>r.length!==width||r.some(v=>v!==null&&typeof v==='object')))return null;
  const columns=Array.from({length:width},(_,c)=>{
    const index=new Map();for(const r of rows){const v=r[c]??null;if(!index.has(v))index.set(v,index.size);}
    const size=index.size<=base?1:index.size<=base*base?2:3, parts=Array.from({length:size},()=>[]);
    for(const r of rows){let i=index.get(r[c]??null);for(let d=0;d<size;d++){parts[d].push(char(i%base));i=Math.floor(i/base);}}
    return [[...index.keys()],...(index.size>1?parts.map(p=>p.join('')):[])];
  });
  return {keys,counts:keys.map(k=>table[k].length),columns};
}
function unpackTable({keys,counts,columns}){
  const total=counts.reduce((s,n)=>s+n,0), width=columns.length, out={}, rows=Array.from({length:total},()=>new Array(width));
  columns.forEach(([values,...parts],c)=>{
    if(!parts.length){for(let i=0;i<total;i++)rows[i][c]=values[0];return;}
    const [a,b,d]=parts;
    for(let i=0;i<total;i++)rows[i][c]=values[at(a,i)+(b?base*at(b,i):0)+(d?base*base*at(d,i):0)];
  });
  let from=0;keys.forEach((k,i)=>{out[k]=rows.slice(from,from+=counts[i]);});
  return out;
}
export function pack(data,tables=seasonTables){
  const {...rest}=data, packed={};
  for(const name of tables){const t=data[name]&&packTable(data[name]);if(t){packed[name]=t;delete rest[name];}}
  return {...rest,packed};
}
// A file from before the packing is returned as it is.
export function unpack(file){
  if(!file?.packed)return file;
  const {packed,...rest}=file;
  for(const [name,t] of Object.entries(packed))rest[name]=unpackTable(t);
  return rest;
}
