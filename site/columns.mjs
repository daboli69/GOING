// Small per-day files for the leg trackers. A full record carries every screening note and price move (2 to 3 KB); the
// totals, filters and tables need a fraction of that. scripts/tracker-history.mjs packs them; parlay-tracker-ui.mjs reads
// them and fetches a day's full records only when someone opens a leg.
const fields=['k','date','game','player','name','team','opp','tip','provider','stat','side','line','odds','alternate','decision','everSelected','cut',
  'result','value','resultSource','chance'];
// Repeated values are stored once with a list of positions.
function column(values){
  const seen=new Map(), at=values.map(v=>{const key=v===undefined?null:v;if(!seen.has(key))seen.set(key,seen.size);return seen.get(key);});
  return seen.size<values.length/2?{d:[...seen.keys()],i:at}:{v:values.map(v=>v===undefined?null:v)};
}
const values=c=>c.v||c.i.map(i=>c.d[i]);
// A record that lacks a field a breakdown needs is grouped as Unknown instead of stopping the build.
const label=(of,leg)=>{try{return of(leg)??'Unknown';}catch{return 'Unknown';}};
export function packLegs(rows,{breakdowns,recent}){
  const rules=[...new Set(rows.flatMap(l=>Object.keys(l.checks||{})))];
  const cols=Object.fromEntries(fields.map(f=>[f,column(rows.map(l=>l[f]))]));
  for(const [name,key] of [['season','season'],['recent',recent]])for(const f of ['hits','n'])cols[name+'.'+f]=column(rows.map(l=>l.form?.[key]?.[f]));
  // Each rule: 0 not checked, 1 passed, 2 failed.
  cols.checks=column(rows.map(l=>rules.map(r=>!l.checks||!(r in l.checks)?0:l.checks[r]?2:1).join('')));
  return {n:rows.length,rules,cols,groups:Object.fromEntries(Object.entries(breakdowns).map(([name,of])=>[name,column(rows.map(l=>label(of,l)))]))};
}
export function unpackLegs(pack,recent){
  const cols=Object.fromEntries(Object.entries(pack.cols).map(([k,c])=>[k,values(c)]));
  const groups=Object.entries(pack.groups).map(([k,c])=>[k,values(c)]);
  const form=(name,i)=>{const n=cols[name+'.n'][i],hits=cols[name+'.hits'][i];return n==null?undefined:{n,hits,rate:n?hits/n:null};};
  return Array.from({length:pack.n},(_,i)=>{
    const leg=Object.fromEntries(fields.map(f=>[f,cols[f][i]]));
    leg.form={season:form('season',i),[recent]:form('recent',i)};
    leg.checks=Object.fromEntries(pack.rules.flatMap((r,j)=>{const c=cols.checks[i][j];return c==='0'?[]:[[r,c==='2'?'Failed':null]];}));
    leg.groups=Object.fromEntries(groups.map(([k,v])=>[k,v[i]]));
    return leg;
  });
}
// Any list of records, without loss: one column per field, plus which fields each record had. Used for tracker picks.
export function packRows(rows){
  const keys=[...new Set(rows.flatMap(Object.keys))];
  const shapes=column(rows.map(r=>Object.keys(r).map(k=>keys.indexOf(k)).join(',')));
  return {columns:1,n:rows.length,keys,shapes,cols:keys.map(k=>{
    const v=rows.map(r=>r[k]), nested=v.some(x=>x&&typeof x==='object');
    return nested?{j:column(v.map(x=>x===undefined?null:JSON.stringify(x)))}:column(v);
  })};
}
export function unpackRows(pack){
  const cols=pack.cols.map(c=>c.j?values(c.j).map(x=>x==null?undefined:JSON.parse(x)):values(c)), shapes=values(pack.shapes);
  return shapes.map((shape,i)=>Object.fromEntries((shape?shape.split(','):[]).map(k=>[pack.keys[k],cols[k][i]])));
}
