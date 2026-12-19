// GOING FBS v2 early-line forward test (rules set in research/fbs-v2/PREREG.md before it started). Each game is logged
// once, the first time GOING publishes a v2 forecast and a line for it at least 2 days before kickoff: the forecast and
// the line at that moment. After the game it is graded against the last line before kickoff (the close) and the final
// score.
export const FBS_FORWARD_START='2026-12-19';
export const FBS_GAP=3, FBS_FORWARD_N=300;

export function logForward(log,games,now=new Date().toISOString()){
  const out={start:FBS_FORWARD_START,entries:[...(log?.entries||[])]};
  const have=new Set(out.entries.map(e=>e.id));
  for(const g of games){
    const f=g.forecast,m=g.market;
    if(g.model!=='v2'||!f||!m||have.has(g.id)||g.date<FBS_FORWARD_START||Date.parse(g.start)-Date.parse(now)<2*86400000)continue;
    if(m.spread==null&&m.total==null)continue;
    out.entries.push({id:g.id,at:now,start:g.start,a:g.a.abbr,h:g.h.abbr,margin:f.margin,total:f.total,line:m.spread??null,totalLine:m.total??null});
  }
  return out;
}

const tstat=a=>{
  if(a.length<3)return null;
  const mean=a.reduce((s,x)=>s+x,0)/a.length,sd=Math.sqrt(a.reduce((s,x)=>s+(x-mean)**2,0)/(a.length-1));
  return sd?mean/(sd/Math.sqrt(a.length)):null;
};
// Grade logged games with the closing line and final score from the FBS history (spread in ESPN's sign).
export function gradeForward(log,history){
  const by=new Map((history||[]).map(g=>[g.id,g]));
  const side={n:0,clv:[],w:0,l:0,p:0},tot={n:0,clv:[],w:0,l:0,p:0},games=[];
  for(const e of log?.entries||[]){
    const g=by.get(e.id);
    if(!g||g.as==null||g.hs==null)continue;
    const m=g.hs-g.as,t=g.hs+g.as,row={id:e.id,a:e.a,h:e.h,start:e.start};
    if(e.line!=null&&g.spread!=null){
      const edge=e.margin+e.line;
      if(Math.abs(edge)>=FBS_GAP){
        const s=Math.sign(edge),cover=m+e.line;side.n++;side.clv.push((e.line-g.spread)*s);
        if(cover===0)side.p++;else if(Math.sign(cover)===s)side.w++;else side.l++;
        row.side={pick:s>0?e.h:e.a,line:e.line,close:g.spread,clv:(e.line-g.spread)*s,result:cover===0?0:Math.sign(cover)===s?1:-1};
      }
    }
    if(e.totalLine!=null&&g.total!=null){
      const edge=e.total-e.totalLine;
      if(Math.abs(edge)>=FBS_GAP){
        const s=Math.sign(edge),over=t-e.totalLine;tot.n++;tot.clv.push((g.total-e.totalLine)*s);
        if(over===0)tot.p++;else if(Math.sign(over)===s)tot.w++;else tot.l++;
        row.total={pick:s>0?'Over':'Under',line:e.totalLine,close:g.total,clv:(g.total-e.totalLine)*s,result:over===0?0:Math.sign(over)===s?1:-1};
      }
    }
    if(row.side||row.total)games.push(row);
  }
  const sum=x=>{
    const mean=x.clv.length?x.clv.reduce((s,v)=>s+v,0)/x.clv.length:null,t=tstat(x.clv);
    return {n:x.n,w:x.w,l:x.l,p:x.p,clv:mean,t,done:x.n>=FBS_FORWARD_N,pass:x.n>=FBS_FORWARD_N&&mean>0&&t>=3};
  };
  return {start:log?.start||FBS_FORWARD_START,logged:(log?.entries||[]).length,spread:sum(side),total:sum(tot),games:games.slice(-40).reverse()};
}
