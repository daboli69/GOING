// Protects season archives. When a league's season ends, some upstream feeds go empty; saving that empty answer would replace
// a full season with nothing, and the forward-test records that read it would go with it.
// Returns the reason to refuse the save, or null when the new archive is safe to publish.
const count=v=>Array.isArray(v)?v.length:v&&typeof v==='object'?Object.keys(v).length:0;
export function archiveLoss(previous,next,{keys,allow=.98}){
  if(!previous)return null;
  for(const key of keys){
    const was=count(previous[key]),is=count(next?.[key]);
    if(was&&is<was*allow)return `${key} fell from ${was} to ${is}`;
  }
  return null;
}
