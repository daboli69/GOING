// GOING CBB ensemble: season replay, members and stack.
// Inputs are Barttorvik's season schedule file (super_sked.csv) and the fitted model in scripts/data/cbb-model.json.
// Every feature for a game uses only games completed before that game's date, matching the research code that fitted the model.

// ---------- CSV and Python-literal parsing ----------
export function parseCsv(text){
  const rows=[];let row=[],field='',q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){
      if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else q=false;}
      else field+=c;
    }else if(c==='"')q=true;
    else if(c===','){row.push(field);field='';}
    else if(c==='\n'||c==='\r'){
      if(c==='\r'&&text[i+1]==='\n')i++;
      row.push(field);field='';if(row.length>1||row[0]!=='')rows.push(row);row=[];
    }else field+=c;
  }
  if(field!==''||row.length){row.push(field);rows.push(row);}
  return rows;
}
// Barttorvik writes some cells as Python list literals: ['a', "b's", 1.0, 0, '', nan].
export function parsePyList(s){
  const out=[];let i=s.indexOf('[')+1;
  while(i<s.length){
    const c=s[i];
    if(c===']')break;
    if(c===','||c===' '){i++;continue;}
    if(c==="'"||c==='"'){
      let v='';i++;
      while(i<s.length&&s[i]!==c){if(s[i]==='\\'){v+=s[i+1];i+=2;}else v+=s[i++];}
      out.push(v);i++;
    }else{
      let j=i;while(j<s.length&&s[j]!==','&&s[j]!==']')j++;
      const t=s.slice(i,j).trim();out.push(t==='nan'?NaN:t==='None'?null:Number(t));i=j;
    }
  }
  return out;
}
const num=x=>{if(x===''||x==null)return null;const v=Number(x);return Number.isFinite(v)?v:null;};
const PRED=/^(.+?) (-?\d+(?:\.\d+)?), (\d+)-(\d+) \((\d+)%\)$/;

// One game per schedule row. t2 is the home team unless the game is on a neutral floor.
export function parseSked(text){
  const games=[];
  for(const x of parseCsv(text)){
    if(x.length<55)continue;
    const [m,d,y]=x[1].split('/');
    const date=`${2000+ +y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
    const g={date,t1:x[8],t2:x[14],neutral:x[7]==='1',type:Math.trunc(num(x[6])||0),done:x[23]==='1',tv:null};
    if(x[54].trim()){
      try{const L=parsePyList(x[54]);const s1=num(L[3]),s2=num(L[4]);if(s1!=null&&s2!=null)g.tv={s1,s2};}catch{}
    }
    if(!g.tv&&!g.done&&PRED.test(x[4].trim())){const s1=num(x[13]),s2=num(x[19]);if(s1!=null&&s2!=null)g.tv={s1,s2};}
    if(g.done){
      g.p1=num(x[27]);g.p2=num(x[28]);g.poss=num(x[25]);
      try{const B=parsePyList(x[50]);if(B.length>=35){g.b1=B.slice(4,19).map(v=>+v||0);g.b2=B.slice(19,34).map(v=>+v||0);}}catch{}
    }
    games.push(g);
  }
  return games;
}

// ---------- season replay ----------
const FF=['efg','tov','orb','ftr','tpr'];
function fourFactors(b,ob){
  const [fgm,fga,tpm,tpa,ftm,fta,oreb]=b,tov=b[12];
  const poss=fga-oreb+tov+.475*fta;
  return {efg:(fgm+.5*tpm)/Math.max(fga,1),tov:tov/Math.max(poss,1),orb:oreb/Math.max(oreb+ob[7],1),ftr:fta/Math.max(fga,1),tpr:tpa/Math.max(fga,1)};
}
const dayDiff=(a,b)=>Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000);

// Adjusted offense, defense and tempo: eff_i = mu + o_i - d_j + h*loc_i and poss = tmu + t_i + t_j,
// solved by alternating weighted means, with last season's ratings as a prior worth a few games.
function solve(rows,n,po,pd,pt,P){
  const h=P.hca*100/68/2,pw=P.prior_games;
  let o=po.slice(),d=pd.slice(),t=pt.slice();
  let sw=0,se=0,sp=0;
  for(const r of rows){sw+=r.w;se+=r.w*(r.ei+r.ej);sp+=r.w*r.ps;}
  const mu=se/(2*sw),tmu=sp/sw;
  const W=new Float64Array(n);
  for(const r of rows){W[r.i]+=r.w;W[r.j]+=r.w;}
  for(let it=0;it<25;it++){
    const ro=new Float64Array(n);
    for(const r of rows){ro[r.i]+=r.w*(r.ei-mu+d[r.j]-h*r.loc);ro[r.j]+=r.w*(r.ej-mu+d[r.i]+h*r.loc);}
    o=o.map((_,k)=>(ro[k]+pw*po[k])/(W[k]+pw));
    const rd=new Float64Array(n);
    for(const r of rows){rd[r.i]+=r.w*(mu+o[r.j]-h*r.loc-r.ej);rd[r.j]+=r.w*(mu+o[r.i]+h*r.loc-r.ei);}
    d=d.map((_,k)=>(rd[k]+pw*pd[k])/(W[k]+pw));
    const rt=new Float64Array(n);
    for(const r of rows){rt[r.i]+=r.w*(r.ps-tmu-t[r.j]);rt[r.j]+=r.w*(r.ps-tmu-t[r.i]);}
    t=t.map((_,k)=>(rt[k]+pw*pt[k])/(W[k]+pw));
  }
  return {o,d,t,mu,tmu};
}

// Replays a season and returns the feature row for every game (completed or upcoming) plus end-state ratings.
export function replaySeason(games,seed){
  const P=seed.P;
  const G=games.slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  const names=[...new Set(G.flatMap(g=>[g.t1,g.t2]))].sort(),idx=new Map(names.map((k,i)=>[k,i])),n=names.length;
  const has=names.map(k=>k in seed.last_final);
  const po=names.map((k,i)=>has[i]?seed.last_final[k][0]*P.carry:-8),pd=names.map((k,i)=>has[i]?seed.last_final[k][1]*P.carry:-8),pt=names.map((k,i)=>has[i]?seed.last_final[k][2]*P.carry:0);
  const elo={};for(const k of names)elo[k]=k in seed.elo?1500+(seed.elo[k]-1500)*P.elo_carry:1350;
  const ffsum=Object.fromEntries(names.map(k=>[k,{}])),ffn={},gp={},last={};
  const rows=[];let mu=103,tmu=68,o=po.slice(),d=pd.slice(),t=pt.slice();
  const byDay=new Map();for(const g of G){if(!byDay.has(g.date))byDay.set(g.date,[]);byDay.get(g.date).push(g);}
  const out=[];
  for(const [day,list] of byDay){
    if(rows.length){
      const R=rows.map(r=>({...r,w:Math.pow(.5,dayDiff(day,r.date)/P.half)}));
      ({o,d,t,mu,tmu}=solve(R,n,po,pd,pt,P));
    }
    const lg={};
    for(const f of [...FF,...FF.map(x=>'d_'+x)]){
      const v=names.filter(k=>(ffn[k]||0)>3).map(k=>ffsum[k][f]/ffn[k]);
      lg[f]=v.length?v.reduce((a,b)=>a+b,0)/v.length:null;
    }
    for(const g of list){
      const i=idx.get(g.t1),j=idx.get(g.t2),loc2=g.neutral?0:1,h=P.hca*100/68/2;
      const poss=tmu+t[i]+t[j],e1=mu+o[i]-d[j]-h*loc2,e2=mu+o[j]-d[i]+h*loc2;
      const f={date:g.date,t1:g.t1,t2:g.t2,neutral:g.neutral,type:g.type,done:g.done,
        adj_s1:e1*poss/100,adj_s2:e2*poss/100,adj_poss:poss,o1:o[i],d1:d[i],o2:o[j],d2:d[j],t1t:t[i],t2t:t[j],
        gp1:gp[g.t1]||0,gp2:gp[g.t2]||0,elo1:elo[g.t1],elo2:elo[g.t2],
        rest1:g.t1 in last?Math.min(dayDiff(day,last[g.t1]),7):7,rest2:g.t2 in last?Math.min(dayDiff(day,last[g.t2]),7):7,
        prior1:has[i],prior2:has[j],tv_s1:g.tv?.s1??null,tv_s2:g.tv?.s2??null};
      for(const [side,k] of [['1',g.t1],['2',g.t2]])for(const fn of [...FF,...FF.map(x=>'d_'+x)])
        f[fn+side]=lg[fn]==null?null:((ffsum[k][fn]||0)+P.shrink*lg[fn])/((ffn[k]||0)+P.shrink);
      if(g.done){f.p1=g.p1;f.p2=g.p2;}
      out.push(f);
    }
    for(const g of list){
      if(!g.done||g.p1==null||!g.poss)continue;
      const i=idx.get(g.t1),j=idx.get(g.t2),loc2=g.neutral?0:1,ps=g.poss;
      rows.push({i:j,j:i,loc:loc2,ei:g.p2/ps*100,ej:g.p1/ps*100,ps,date:day});
      const dr=elo[g.t2]+P.elo_home*loc2-elo[g.t1],exp2=1/(1+10**(-dr/400)),mar=g.p2-g.p1,win2=mar>0?1:0;
      const mult=Math.log(Math.abs(mar)+1)*2.2/((win2?dr:-dr)*.001+2.2),delta=P.elo_k*mult*(win2-exp2);
      elo[g.t2]+=delta;elo[g.t1]-=delta;
      gp[g.t1]=(gp[g.t1]||0)+1;gp[g.t2]=(gp[g.t2]||0)+1;last[g.t1]=day;last[g.t2]=day;
      if(g.b1&&g.b2)for(const [k,b,ob] of [[g.t1,g.b1,g.b2],[g.t2,g.b2,g.b1]]){
        const a=fourFactors(b,ob),dd=fourFactors(ob,b);
        for(const fn of FF){ffsum[k][fn]=(ffsum[k][fn]||0)+a[fn];ffsum[k]['d_'+fn]=(ffsum[k]['d_'+fn]||0)+dd[fn];}
        ffn[k]=(ffn[k]||0)+1;
      }
    }
  }
  const ratings=Object.fromEntries(names.map((k,i)=>[k,{o:o[i],d:d[i],t:t[i],elo:elo[k],gp:gp[k]||0}]));
  return {rows:out,ratings,mu,tmu};
}

import {normCdf} from '../site/cbb-math.mjs';
export {normCdf};
// ---------- members and stack ----------
export function featureVector(f){
  const v=[f.tv_s2-f.tv_s1,f.tv_s2+f.tv_s1,f.adj_s2-f.adj_s1,f.adj_s2+f.adj_s1,f.adj_poss,f.elo2-f.elo1,f.neutral?0:1,
    f.o1,f.d1,f.o2,f.d2,f.t1t,f.t2t,Math.min(f.gp1,30),Math.min(f.gp2,30),f.rest2-f.rest1,f.type,+f.prior1+ +f.prior2];
  for(const fn of FF)for(const s of ['1','2'])v.push(f[fn+s]??NaN,f['d_'+fn+s]??NaN);
  return v;
}
export function treeSum(m,x){
  let s=m.base;
  for(const t of m.trees){
    let k=0;
    while(!t[k][5]){const [f,thr,ml,l,r]=t[k],v=x[f];k=Number.isNaN(v)?(ml?l:r):(v<=thr?l:r);}
    s+=t[k][6];
  }
  return s;
}
const lin=(m,x)=>m.coef.reduce((s,c,k)=>s+c*x[m.cols[k]],m.b);
// Returns null when Torvik has no line for the game (the stack needs every member).
export function predict(model,f){
  if(f.tv_s1==null||f.tv_s2==null)return null;
  const x=featureVector(f),early=f.gp1+f.gp2<12?1:0;
  const mm={torvik:x[0],adj:lin(model.adj_margin,x),elo:lin(model.elo_margin,x),gbm:treeSum(model.gbm_margin,x)};
  const mt={torvik:x[1],adj:lin(model.adj_total,x),gbm:treeSum(model.gbm_total,x)};
  const stack=(s,keys,m)=>{const v=keys.map(k=>m[k]);return [...v,...v.map(z=>z*early)].reduce((a,z,k)=>a+s.coef[k]*z,s.b);};
  const margin=stack(model.stack_margin,model.members_margin,mm),total=stack(model.stack_total,model.members_total,mt);
  return {margin,total,wp2:normCdf(margin/model.sd),members:{margin:mm,total:mt},early:!!early};
}
