// NHL player id -> ESPN player id, so photos can come from ESPN's resizer (about 7 KB). The NHL's own photos are 336 px
// files of 60 KB or more, and GOING shows them 33 px wide. Matched by name. A name shared by two current
// players is left out, and the page falls back to the NHL photo.
const plain=s=>String(s||'').normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'').toLowerCase();
const espn='https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/teams';
export function matchPhotos(players,athletes){
  const index=(rows,name,id)=>{const m=new Map();for(const r of rows){const k=plain(name(r));if(k)m.set(k,m.has(k)&&m.get(k)!==String(id(r))?null:String(id(r)));}return m;};
  const ours=index(players,p=>p.skaterFullName||p.goalieFullName,p=>p.playerId), theirs=index(athletes,a=>a.fullName||a.displayName,a=>a.id);
  return Object.fromEntries([...ours].flatMap(([name,id])=>id&&theirs.get(name)?[[id,theirs.get(name)]]:[]));
}
export async function nhlPhotos(players,previous,read){
  try{
    const teams=(await read(espn)).sports[0].leagues[0].teams.map(t=>t.team.id), athletes=[];
    for(let i=0;i<teams.length;i+=6)for(const j of await Promise.all(teams.slice(i,i+6).map(id=>read(espn+'/'+id+'/roster').catch(()=>null))))
      for(const group of j?.athletes||[])athletes.push(...(group.items||[group]).filter(a=>a.headshot));
    return {...previous,...matchPhotos(players,athletes)};
  }catch(e){console.log('::warning::NHL photo ids could not refresh: '+e.message);return previous||{};}
}
