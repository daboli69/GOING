const monthKey=/^\d{4}-(?:0[1-9]|1[0-2])$/;
const partKey=/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])-\d{3,}$/;

export function trackerFiles(index,prefix){
  const months=index?.months, parts=index?.parts, versions=index?.versions;
  if(!Array.isArray(months)||new Set(months).size!==months.length||months.some(m=>!monthKey.test(m)))return null;
  const files=[];
  for(const month of months){
    const keys=parts?parts[month]:[month];
    if(!Array.isArray(keys)||!keys.length||new Set(keys).size!==keys.length||
      parts&&keys.some(key=>!partKey.test(key)||!key.startsWith(month+'-')))return null;
    for(const key of keys){
      const version=versions?.[key], stem=prefix+'-'+key;
      if(versions&&!/^[a-f0-9]{16}$/.test(version))return null;
      files.push({month,key,stem,version,part:!!parts,path:version?'history/'+stem+'-'+version:stem,
        // The build publishes gzip copies; monthly pick files also store records as columns (site/columns.mjs).
        file:version?'history/'+stem+'-'+version+(index.packed?(parts?'':'.cols')+'.json.gz':'.json'):stem+'.json'});
    }
  }
  return files;
}
