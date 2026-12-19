// GOING FBS Ensemble Forecasts: three rating models, replayed game by game so every forecast uses only earlier games.
//   elo    margin Elo with season carryover and a margin-of-victory multiplier
//   power  ridge power ratings on capped margins (this season, last season at reduced weight)
//   offdef ridge offense and defense ratings on points scored (gives a margin and a total)
// The stack scales each member on past forecasts, then weights them by inverse squared error.
// Games come from scripts/fbs-history.mjs (spread in ESPN's sign: negative = home favored).

export const ELO={k:40,hfa:55,perPoint:25,carry:.85,fbs:1500,fcs:1100};
export const RIDGE={lambda:.25,last:.7,cap:28,iters:40};

// Teams with six or more games in a season are FBS; the rest (FCS visitors) start lower.
export function teamClass(games){
  const n=new Map();
  for(const g of games)for(const t of [g.awayId,g.homeId]){const k=g.season+':'+t;n.set(k,(n.get(k)||0)+1);}
  return (season,t)=>(n.get(season+':'+t)||0)>=6?'fbs':'fcs';
}

export function eloModel(cls){
  const r=new Map();let season=null;
  const get=(t,s)=>{if(!r.has(t))r.set(t,cls(s,t)==='fbs'?ELO.fbs:ELO.fcs);return r.get(t);};
  const newSeason=s=>{
    if(season===s)return;
    if(season!=null)for(const [t,v] of r){const base=cls(s,t)==='fbs'?ELO.fbs:ELO.fcs;r.set(t,ELO.carry*v+(1-ELO.carry)*base);}
    season=s;
  };
  return {
    predict(g){newSeason(g.season);return (get(g.homeId,g.season)-get(g.awayId,g.season)+(g.neutral?0:ELO.hfa))/ELO.perPoint;},
    update(g){
      newSeason(g.season);
      const h=get(g.homeId,g.season),a=get(g.awayId,g.season),d=h-a+(g.neutral?0:ELO.hfa);
      const exp=1/(1+10**(-d/400)),m=g.hs-g.as,won=m>0?1:m<0?0:.5;
      const mult=Math.log(Math.abs(m)+1)*2.2/((won===1?d:-d)*.001+2.2);
      const delta=ELO.k*mult*(won-exp);
      r.set(g.homeId,h+delta);r.set(g.awayId,a-delta);
    },
    ratings:()=>r
  };
}

// Ridge fits by coordinate descent. Weighted games: this season 1, last season RIDGE.last.
function trainSet(done,season){
  return done.filter(g=>g.season===season||g.season===season-1).map(g=>({g,w:g.season===season?1:RIDGE.last}));
}
export function fitPower(done,season){
  const set=trainSet(done,season),r=new Map();let hfa=2.5;
  for(const {g} of set){r.set(g.homeId,0);r.set(g.awayId,0);}
  const by=new Map();for(const x of set)for(const t of [x.g.homeId,x.g.awayId]){if(!by.has(t))by.set(t,[]);by.get(t).push(x);}
  const cap=m=>Math.max(-RIDGE.cap,Math.min(RIDGE.cap,m));
  for(let it=0;it<RIDGE.iters;it++){
    for(const [t,list] of by){
      let num=0,den=RIDGE.lambda;
      for(const {g,w} of list){
        const home=g.homeId===t,m=cap(g.hs-g.as)-(g.neutral?0:hfa);
        num+=w*(home?m+r.get(g.awayId):-m+r.get(g.homeId));den+=w;
      }
      r.set(t,num/den);
    }
    let num=0,den=0;
    for(const {g,w} of set)if(!g.neutral){num+=w*(cap(g.hs-g.as)-r.get(g.homeId)+r.get(g.awayId));den+=w;}
    hfa=den?num/den:hfa;
  }
  return {r,hfa,predict:g=>(r.get(g.homeId)??-10)-(r.get(g.awayId)??-10)+(g.neutral?0:hfa)};
}
export function fitOffDef(done,season){
  const set=trainSet(done,season),o=new Map(),d=new Map();
  let mu=27,hfa=2.5;
  for(const {g} of set)for(const t of [g.homeId,g.awayId]){o.set(t,0);d.set(t,0);}
  const by=new Map();for(const x of set)for(const t of [x.g.homeId,x.g.awayId]){if(!by.has(t))by.set(t,[]);by.get(t).push(x);}
  const side=(g,home)=>g.neutral?0:(home?hfa/2:-hfa/2);
  for(let it=0;it<RIDGE.iters;it++){
    for(const [t,list] of by){
      let no=0,nd=0,den=RIDGE.lambda;
      for(const {g,w} of list){
        const home=g.homeId===t,opp=home?g.awayId:g.homeId,pf=home?g.hs:g.as,pa=home?g.as:g.hs;
        no+=w*(pf-mu-side(g,home)+d.get(opp));
        nd+=w*(mu+side(g,!home)+o.get(opp)-pa);den+=w;
      }
      o.set(t,no/den);d.set(t,nd/den);
    }
    let s=0,n=0,hs=0,hn=0;
    for(const {g,w} of set){
      const eh=o.get(g.homeId)-d.get(g.awayId),ea=o.get(g.awayId)-d.get(g.homeId);
      s+=w*(g.hs-eh+g.as-ea);n+=2*w;
      if(!g.neutral){hs+=w*((g.hs-eh)-(g.as-ea));hn+=w;}
    }
    mu=s/n;hfa=hn?hs/hn:hfa;
  }
  const pts=(g,home)=>{const t=home?g.homeId:g.awayId,opp=home?g.awayId:g.homeId;return mu+side(g,home)+(o.get(t)??-6)-(d.get(opp)??6);};
  return {o,d,mu,hfa,predict:g=>{const h=pts(g,true),a=pts(g,false);return {margin:h-a,total:h+a};}};
}

// Replay every game in time order. Ridge members refit once per season-week from games already final.
export function replay(games){
  const sorted=[...games].sort((a,b)=>a.start.localeCompare(b.start));
  const cls=teamClass(sorted),elo=eloModel(cls),done=[],out=[];
  let key=null,power=null,offdef=null;
  for(const g of sorted){
    const k=g.season+':'+g.type+':'+g.week;
    if(k!==key){key=k;power=done.length?fitPower(done,g.season):null;offdef=done.length?fitOffDef(done,g.season):null;}
    const od=offdef?.predict(g);
    out.push({g,elo:elo.predict(g),power:power?power.predict(g):null,offdef:od?.margin??null,total:od?.total??null});
    if(g.as!=null&&g.hs!=null){elo.update(g);done.push(g);}
  }
  const ratings=power?.r;
  return {rows:out,elo:elo.ratings(),power:fitPower(done,sorted.at(-1).season),offdef:fitOffDef(done,sorted.at(-1).season)};
}

// Least-squares line through the origin plus intercept: y = a + b x.
function line(xs,ys){
  const n=xs.length,mx=xs.reduce((s,x)=>s+x,0)/n,my=ys.reduce((s,y)=>s+y,0)/n;
  let sxy=0,sxx=0;for(let i=0;i<n;i++){sxy+=(xs[i]-mx)*(ys[i]-my);sxx+=(xs[i]-mx)**2;}
  const b=sxx?sxy/sxx:1;return {a:my-b*mx,b};
}
export const MEMBERS=['elo','power','offdef'];
// Fit the stack on training rows (finished, every member present): member scale, inverse-MSE weights, total line, SDs.
export function fitStack(rows){
  const use=rows.filter(x=>x.g.as!=null&&MEMBERS.every(m=>x[m]!=null)&&x.total!=null);
  const y=use.map(x=>x.g.hs-x.g.as),tot=use.map(x=>x.g.hs+x.g.as);
  const scale={},mse={};
  for(const m of MEMBERS){
    scale[m]=line(use.map(x=>x[m]),y);
    mse[m]=use.reduce((s,x,i)=>s+(scale[m].a+scale[m].b*x[m]-y[i])**2,0)/use.length;
  }
  const inv=MEMBERS.reduce((s,m)=>s+1/mse[m],0),weights=Object.fromEntries(MEMBERS.map(m=>[m,(1/mse[m])/inv]));
  const totalLine=line(use.map(x=>x.total),tot);
  const stack={scale,weights,totalLine};
  const res=use.map((x,i)=>predictStack(stack,x).margin-y[i]),tres=use.map((x,i)=>predictStack(stack,x).total-tot[i]);
  const sd=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/a.length);
  return {...stack,sd:sd(res),totalSd:sd(tres),n:use.length};
}
export function predictStack(stack,x){
  const have=MEMBERS.filter(m=>x[m]!=null);
  if(!have.length)return null;
  const wsum=have.reduce((s,m)=>s+stack.weights[m],0);
  const margin=have.reduce((s,m)=>s+stack.weights[m]*(stack.scale[m].a+stack.scale[m].b*x[m]),0)/wsum;
  const total=x.total!=null?stack.totalLine.a+stack.totalLine.b*x.total:null;
  return {margin,total};
}
// Normal CDF (Abramowitz-Stegun 7.1.26 via erf).
export function phi(z){
  const t=1/(1+.3275911*Math.abs(z)/Math.SQRT2),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-z*z/2);
  return .5*(1+(z<0?-y:y));
}

// Holdout check for one season against the closing line: error, winners, and bets where the ensemble is 3+ points off.
export function grade(stack,rows,gap=3){
  const r={n:0,mae:0,mktMae:0,tMae:0,mktTMae:0,tn:0,wins:0,winN:0,ats:{w:0,l:0,p:0},ou:{w:0,l:0,p:0}};
  for(const x of rows){
    if(x.g.as==null)continue;
    const p=predictStack(stack,x);if(!p)continue;
    const m=x.g.hs-x.g.as,t=x.g.hs+x.g.as;
    if(m!==0){r.winN++;if((p.margin>0)===(m>0))r.wins++;}
    if(x.g.spread!=null){
      r.n++;r.mae+=Math.abs(p.margin-m);r.mktMae+=Math.abs(-x.g.spread-m);
      const edge=p.margin+x.g.spread,cover=m+x.g.spread;
      if(Math.abs(edge)>=gap){const k=cover===0?'p':(cover>0)===(edge>0)?'w':'l';r.ats[k]++;}
    }
    if(x.g.total!=null&&p.total!=null){
      r.tn++;r.tMae+=Math.abs(p.total-t);r.mktTMae+=Math.abs(x.g.total-t);
      const edge=p.total-x.g.total,over=t-x.g.total;
      if(Math.abs(edge)>=gap){const k=over===0?'p':(over>0)===(edge>0)?'w':'l';r.ou[k]++;}
    }
  }
  return {...r,mae:r.mae/r.n,mktMae:r.mktMae/r.n,tMae:r.tMae/r.tn,mktTMae:r.mktTMae/r.tn,winPct:r.wins/r.winN};
}
