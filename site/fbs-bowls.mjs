// Bowl games and missing players (rules and results: research/fbs-bowls). In a bowl, regulars who do not play move the
// result by far more than the FBS v2 model knows. The sportsbooks' player props show who they expect to play: a regular
// that few books list is treated as likely out.
const phi=z=>{const t=1/(1+.2316419*Math.abs(z)),d=.3989423*Math.exp(-z*z/2);
  const p=1-d*t*(.31938153+t*(-.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));return z>=0?p:1-p;};
const r1=x=>Math.round(x*10)/10, r3=x=>Math.round(x*1000)/1000;

// Fitted on 2015-2023 (research/fbs-bowls/results.json, B1 bowls, B3 all, B4 blend). `sd` is the forecast's margin spread.
export const MISSING={qb:-6.4,skill:-9.06,qbval:-.46}, BEST={margin:[-.184,.054,.941],total:[1.729,.071,.905],sd:15.79}, MODEL_SD=16.67;
export const MIN_BOOKS=8, FEW_LISTED=.2;   // a team is read once 8 books list its best-covered player; out = under a fifth of that

export const playerKey=name=>String(name??'').normalize('NFKD').replace(/\(.*?\)/g,'').toLowerCase().replace(/[^a-z ]/g,'')
  .replace(/\s+(jr|sr|ii|iii|iv|v)\s*$/,'').replace(/ /g,'');

// One team: its regulars (fbs-v2.json players), and how many books list each player ({id or name key: books}).
export function readTeam(players,listed,passers={}){
  if(!players)return null;
  const books=(id,name)=>Math.max(listed['id:'+id]||0,listed[playerKey(name)]||0);
  const top=Math.max(0,...players.roster.map(([id,name])=>books(id,name)));
  if(top<MIN_BOOKS)return {top,read:false,out:[]};
  const missing=p=>books(p.id,p.name)<FEW_LISTED*top, out=[];
  if(players.qb&&missing(players.qb))out.push({id:players.qb.id,name:players.qb.name,qb:true,value:players.qb.value,books:books(players.qb.id,players.qb.name)});
  for(const p of players.skill)if(missing(p))out.push({id:p.id,name:p.name,share:p.share,books:books(p.id,p.name)});
  // The quarterback most books list for passing yards.
  const starter=Object.values(passers).filter(p=>players.roster.some(([id,n])=>id===p.id||playerKey(n)===playerKey(p.name))||p.own)
    .sort((a,b)=>b.books-a.books)[0];
  return {top,read:true,out,starter:starter&&starter.books>=3?starter.name:null};
}
const load=t=>{const q=t?.out?.find(p=>p.qb);return {qb:q?1:0,qbval:q?q.value:0,skill:(t?.out||[]).reduce((s,p)=>s+(p.share||0),0)};};
// The model's forecast with the missing players counted. null when nobody is flagged.
export function withMissing(forecast,away,home){
  if(!forecast||!(away?.out?.length||home?.out?.length))return null;
  const a=load(away),h=load(home),margin=forecast.margin+Object.keys(MISSING).reduce((s,k)=>s+MISSING[k]*(h[k]-a[k]),0);
  return {margin:r1(margin),total:forecast.total,wpH:r3(phi(margin/MODEL_SD))};
}
// The most accurate number tested: nearly all of it is the current line, with a little of the model.
export function bestEstimate(forecast,market){
  if(!forecast||market?.spread==null)return null;
  const [c,m,l]=BEST.margin,margin=c+m*forecast.margin-l*market.spread,[ct,mt,lt]=BEST.total;
  return {margin:r1(margin),wpH:r3(phi(margin/BEST.sd)),total:forecast.total!=null&&market.total!=null?r1(ct+mt*forecast.total+lt*market.total):null};
}
// What the pages lead with: the best estimate when there is a line, otherwise the model with missing players counted.
export const headline=g=>g.best||g.adjusted||g.forecast||null;

// Kept until kickoff, then graded: were the flagged players really out, and did counting them help?
export function logOuts(log,games,now=Date.now()){
  const out={entries:[...(log?.entries||[])]};
  for(const g of games){
    if(!g.outs||Date.parse(g.start)<=now)continue;
    const row={id:g.id,at:new Date(now).toISOString(),start:g.start,a:g.a.abbr,h:g.h.abbr,model:g.forecast?.margin??null,adjusted:(g.adjusted||g.forecast)?.margin??null,
      out:[...(g.outs.a?.out||[]).map(p=>({id:p.id,name:p.name,qb:!!p.qb,team:g.a.abbr})),...(g.outs.h?.out||[]).map(p=>({id:p.id,name:p.name,qb:!!p.qb,team:g.h.abbr}))]};
    const i=out.entries.findIndex(e=>e.id===g.id);
    if(i<0)out.entries.push(row);else out.entries[i]=row;
  }
  return out;
}
export function gradeOuts(log,history,played={}){
  const by=new Map((history||[]).map(g=>[g.id,g])),r={games:0,modelMiss:0,adjustedMiss:0,flagged:0,sat:0};
  for(const e of log?.entries||[]){
    const g=by.get(e.id);
    if(g?.as!=null&&g.hs!=null&&e.out.length&&e.model!=null){r.games++;r.modelMiss+=Math.abs(g.hs-g.as-e.model);r.adjustedMiss+=Math.abs(g.hs-g.as-e.adjusted);}
    const had=played[e.id]&&new Set(played[e.id]);
    if(had)for(const p of e.out){r.flagged++;if(!had.has(p.id))r.sat++;}
  }
  if(r.games){r.modelMiss=r1(r.modelMiss/r.games);r.adjustedMiss=r1(r.adjustedMiss/r.games);}
  return r;
}
// This season's bowls: the first forecast GOING published for each against the closing line.
export function bowlRecord(log,history){
  const by=new Map((history||[]).map(g=>[g.id,g])),r={n:0,miss:0,line:0,right:0,favorite:0,favorites:0};
  for(const e of log?.entries||[]){
    const g=by.get(e.id);
    if(!g||g.type!=='POST'||g.as==null||g.hs==null||g.spread==null||e.margin==null)continue;
    const m=g.hs-g.as;
    r.n++;r.miss+=Math.abs(m-e.margin);r.line+=Math.abs(m+g.spread);if(e.margin*m>0)r.right++;
    if(g.spread){r.favorites++;if(-g.spread*m>0)r.favorite++;}
  }
  if(r.n){r.miss=r1(r.miss/r.n);r.line=r1(r.line/r.n);}
  return r;
}

// Puts the Ensemble Forecasts numbers on the other FBS pages (college/fbs.json). `use` picks which forecast leads.
export function withFbs(snapshot,feed,use=headline){
  if(!Array.isArray(snapshot?.games)||!feed?.games)return snapshot;
  const by=new Map(feed.games.map(g=>[String(g.id),g]));
  return {...snapshot,games:snapshot.games.map(g=>{
    const e=by.get(String(g.id)),same=e&&e.h.id===String(g.home.id),flip=e&&e.h.id===String(g.away.id),f=same||flip?use(e):null;
    if(!f||g.status!=='scheduled')return g;
    const own=e.adjusted||e.forecast,k=flip?-1:1,margin=k*f.margin,total=f.total??own.total;
    return {...g,forecast:{...g.forecast,ensemble:true,pHome:Math.min(.999,Math.max(.001,flip?1-f.wpH:f.wpH)),
      homePts:total==null?null:(total+margin)/2,awayPts:total==null?null:(total-margin)/2,model:{margin:k*own.margin,total:own.total},
      outs:e.outs?{a:flip?e.outs.h:e.outs.a,h:flip?e.outs.a:e.outs.h}:null}};
  })};
}
