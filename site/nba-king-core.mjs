// King of the Court trends: what players who led a whole slate had in common, and what tonight's players have of it. Shared by the page
// and the research (research/king-trends), so both count the same way. `log` is the season archive's row:
// [game, date, team, opponent, home/away, minutes, points, threes, assists, rebounds, shots, ...].
export const boards={pra:'PRA',pts:'Points',reb:'Rebounds',ast:'Assists'};
export const statOf={pra:l=>l[6]+l[8]+l[9],pts:l=>l[6],reb:l=>l[9],ast:l=>l[8]};
const keys=Object.keys(boards), mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:0;
const days=(a,b)=>Math.round((Date.parse(a+'T12:00Z')-Date.parse(b+'T12:00Z'))/864e5);
// Spread of a night around the projection: scale x square root of it (fitted on 2018-19 to 2023-24).
export const spreads={pra:1.65,pts:1.6,reb:1.2,ast:1.15};

const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-((((1.061405429*t-1.453152027)*t+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y;};
const cdf=z=>.5*(1+erf(z/Math.SQRT2));
// Each player's chance of the highest number, by adding up over what that number could be.
export function leadChances(rows,mu,sd){
  const top=Math.max(...rows.map(mu)), field=rows.map((r,i)=>({i,m:mu(r),s:sd(r)})).filter(x=>x.m+4.5*x.s>top), out=rows.map(()=>0);
  if(!field.length)return out;
  const hi=Math.max(...field.map(x=>x.m+4.5*x.s)), lo=Math.max(0,top-3*Math.max(...field.map(x=>x.s))), step=(hi-lo)/90;
  let before=field.map(x=>cdf((lo-x.m)/x.s));
  for(let k=1;k<=90;k++){
    const at=field.map(x=>cdf((lo+k*step-x.m)/x.s)), mid=at.map((c,i)=>Math.max(1e-12,(c+before[i])/2)), all=mid.reduce((s,c)=>s+Math.log(c),0);
    field.forEach((x,i)=>{out[x.i]+=(at[i]-before[i])*Math.exp(all-Math.log(mid[i]));});
    before=at;
  }
  const sum=out.reduce((a,b)=>a+b,0);return out.map(x=>x/sum);
}
const spot=(pos,logs)=>/^(G|PG|SG)$/.test(pos)?mean(logs.map(l=>l[8]))>=3.2?'PG':'SG':/^(F|PF|SF)$/.test(pos)?mean(logs.map(l=>l[9]))>=5?'PF':'SF':pos;

// One slate. `players`: [{id,name,pos,team?,logs}] with this season's logs before the date, oldest first. `games`: [{id,a,h,spread,total}], spread from the
// home side. `playing(p)`: false when he is out. `older(p,opponent)`: his games against that team in the last three seasons, {n,pra,pts,reb,ast} with each
// game's stat per minute added up. `linesFor(p)`: {Points,Rebounds,Assists} from the betting lines. Returns the field with a projection, a chance and the facts the trends look at.
// Fitted on 2018-19 to 2023-24: how much of the opponent's record against his position counts, and how much his last five games' minutes count.
export const TUNE={opponent:.3,recent:.5};
export function kingSlate({date,players,games,playing=()=>true,older=()=>null,linesFor=()=>null,tune=TUNE}){
  const of=new Map(games.flatMap(g=>[[g.a,g],[g.h,g]])), teams=new Map(), league={}, slates=new Map();
  const people=players.filter(p=>p.logs.length).map(p=>{const played=p.logs.filter(l=>l[5]>0);return played.length?{...p,logs:played,team:p.team??played.at(-1)[2]}:null;}).filter(Boolean);
  // What each team allows to a position, how fast it plays, when it played, and who led each night so far.
  const seat=t=>teams.get(t)??teams.set(t,{allowed:{},games:new Map(),dates:new Set()}).get(t);
  for(const p of people){
    p.spot=spot(p.pos,p.logs);
    const lg=league[p.spot]??={min:0,pra:0,pts:0,reb:0,ast:0};
    for(const l of p.logs){
      const o=seat(l[3]), a=o.allowed[p.spot]??={min:0,pra:0,pts:0,reb:0,ast:0};
      a.min+=l[5];lg.min+=l[5];
      for(const k of keys){const v=statOf[k](l);a[k]+=v;lg[k]+=v;const n=slates.get(l[1])??slates.set(l[1],{}).get(l[1]);if(!(n[k]?.v>=v))n[k]={v,ids:[p.id]};else if(n[k].v===v)n[k].ids.push(p.id);}
      const mine=seat(l[2]);mine.dates.add(l[1]);mine.games.set(l[0],(mine.games.get(l[0])??0)+l[6]);
    }
  }
  const scored=new Map();for(const [t,x] of teams)for(const [g,n] of x.games)(scored.get(g)??scored.set(g,{}).get(g))[t]=n;
  const pace=t=>{const x=teams.get(t);return x?mean([...x.games.keys()].map(g=>Object.values(scored.get(g)).reduce((a,b)=>a+b,0))):0;};
  const totals=games.map(g=>g.total).filter(Number.isFinite), meanTotal=mean(totals), paces=[...teams.keys()].map(pace).sort((a,b)=>a-b);
  const fast=paces[Math.floor(paces.length*2/3)], away=new Map();
  // Regulars who are out tonight: at least 20 minutes and five games, seen in the last 30 days.
  for(const p of people){
    if(!of.has(p.team)||playing(p)||p.logs.length<5||mean(p.logs.map(l=>l[5]))<20||days(date,p.logs.at(-1)[1])>30)continue;
    const since=[...seat(p.team).dates].filter(d=>d>p.logs.at(-1)[1]).length;
    (away.get(p.team)??away.set(p.team,[]).get(p.team)).push({name:p.name,pra:mean(p.logs.map(statOf.pra)),fresh:since<=1});
  }
  const lost=t=>away.get(t)??[], rows=[];
  for(const p of people){
    const g=of.get(p.team);
    if(!g||p.logs.length<5||!playing(p))continue;
    const min=mean(p.logs.map(l=>l[5]));if(min<12)continue;
    const home=g.h===p.team, opp=home?g.a:g.h, last=p.logs.slice(-5), minutes=mean(last.map(l=>l[5])), all=p.logs.reduce((s,l)=>s+l[5],0);
    const spread=Number.isFinite(g.spread)?home?g.spread:-g.spread:null, seen=[...seat(p.team).dates].sort().at(-1), rest=seen?days(date,seen):null;
    const r={id:p.id,name:p.name,team:p.team,opp,game:g.id,home,spot:p.spot,min,minutes,spread,total:g.total??null,implied:spread==null||!(g.total>0)?null:g.total/2-spread/2,over:g.total>0&&meanTotal?g.total-meanTotal:null,
      top:g.total>0&&totals.length>2&&g.total===Math.max(...totals),games:games.length,rest,gap:days(date,p.logs.at(-1)[1]),dow:new Date(date+'T12:00Z').getUTCDay(),
      out:lost(p.team),oppOut:lost(opp),fast:pace(opp)>=fast,shots:mean(last.map(l=>l[10]))-mean(p.logs.map(l=>l[10])),s:{}};
    const now=p.logs.filter(l=>l[3]===opp), before=older(p,opp)??{n:0}, met=before.n+now.length, line=linesFor(p);
    const lines={pts:line?.Points,reb:line?.Rebounds,ast:line?.Assists};lines.pra=lines.pts+lines.reb+lines.ast;
    for(const k of keys){
      const v=p.logs.map(statOf[k]), avg=mean(v), a=seat(opp).allowed[p.spot], lg=league[p.spot], ease=a?.min>400&&lg.min?(a[k]/a.min)/(lg[k]/lg.min):1, mod=1+tune.opponent*(Math.min(1.15,Math.max(.85,ease))-1);
      const nights=[...slates].filter(([,x])=>x[k]?.ids.includes(p.id)).map(([d])=>d).sort();
      const x=r.s[k]={avg,mod,ease,form:mean(v.slice(-5))/(avg||1),best:Math.max(...v),last:v.at(-1)/(avg||1),led:nights.length,ledAgo:nights.length?days(date,nights.at(-1)):null,
        proj:v.reduce((s,n)=>s+n,0)/all*(tune.recent*minutes+(1-tune.recent)*min)*mod};
      x.versus=met>=3?((before[k]??0)+now.reduce((s,l)=>s+statOf[k](l)/l[5],0))/met/(v.reduce((s,n)=>s+n,0)/all||1):null;
      if(Number.isFinite(lines[k])){x.line=lines[k];x.proj=.75*lines[k]+.25*x.proj;}x.sd=Math.max(k==='pra'?4:k==='pts'?3.5:1.5,spreads[k]*Math.sqrt(Math.max(1,x.proj)));
    }
    rows.push(r);
  }
  for(const k of keys){const c=leadChances(rows,r=>r.s[k].proj,r=>r.s[k].sd);rows.forEach((r,i)=>{r.s[k].chance=c[i];});}
  return {date,rows,out:Object.fromEntries(away)};
}

// The conditions tested, in groups. `test(row,k)`: k is the board.
const missing=l=>l.reduce((s,p)=>s+p.pra,0), C=(id,group,label,test)=>({id,group,label,test});
export const CONDITIONS=[
  C('close','Game','Close game: spread of 3 or less',r=>r.spread!=null&&Math.abs(r.spread)<=3),
  C('mid','Game','Spread of 3.5 to 6.5',r=>r.spread!=null&&Math.abs(r.spread)>=3.5&&Math.abs(r.spread)<=6.5),
  C('wide','Game','Spread of 7 to 9.5',r=>r.spread!=null&&Math.abs(r.spread)>=7&&Math.abs(r.spread)<10),
  C('blowout','Game','Spread of 10 or more',r=>r.spread!=null&&Math.abs(r.spread)>=10),
  C('fav','Game','His team is favored',r=>r.spread!=null&&r.spread<0),
  C('bigfav','Game','His team is favored by 7 or more',r=>r.spread!=null&&r.spread<=-7),
  C('dog','Game','His team is the underdog by 3.5 or more',r=>r.spread!=null&&r.spread>=3.5),
  C('high','Game','Total 5 or more above the slate average',r=>r.over!=null&&r.over>=5),
  C('low','Game','Total 5 or more below the slate average',r=>r.over!=null&&r.over<=-5),
  C('top','Game','Highest total of the slate',r=>r.top),
  C('shootout','Game','Close game (5 or less) with a total above the slate average',r=>r.spread!=null&&Math.abs(r.spread)<=5&&r.over>0),
  C('fast','Game','Opponent plays high-scoring games (top third)',r=>r.fast),
  C('home','Schedule','At home',r=>r.home),
  C('b2b','Schedule','Second night of a back-to-back',r=>r.rest===1),
  C('rested','Schedule','Three or more days since the last game',r=>r.rest>=3),
  C('mate','Injuries','A regular teammate is out',r=>r.out.length>0),
  C('star','Injuries','A star teammate is out (30+ PRA)',r=>r.out.some(p=>p.pra>=30)),
  C('fresh','Injuries','A regular teammate is newly out (first or second game)',r=>r.out.some(p=>p.fresh&&p.pra>=20)),
  C('many','Injuries','Teammates worth 50+ PRA are out',r=>missing(r.out)>=50),
  C('whole','Injuries','No regular teammate is out',r=>!r.out.length),
  C('foe','Injuries','The opponent’s star is out (30+ PRA)',r=>r.oppOut.some(p=>p.pra>=30)),
  C('back','Injuries','First game in ten days or more',r=>r.gap>=10),
  C('soft','Matchup','Opponent gives his position 5% more than average',(r,k)=>r.s[k].ease>=1.05),
  C('hard','Matchup','Opponent gives his position 5% less than average',(r,k)=>r.s[k].ease<=.95),
  C('owns','Matchup','10% better than usual against this team before (3+ games)',(r,k)=>r.s[k].versus>=1.1),
  C('owned','Matchup','10% worse than usual against this team before (3+ games)',(r,k)=>r.s[k].versus!=null&&r.s[k].versus<=.9),
  C('hot','Form','Last five 15% above his season average',(r,k)=>r.s[k].form>=1.15),
  C('cold','Form','Last five 10% below his season average',(r,k)=>r.s[k].form<=.9),
  C('minutes','Form','Playing 3 more minutes lately',r=>r.minutes-r.min>=3),
  C('shots','Form','Taking 2 more shots a game lately',r=>r.shots>=2),
  C('flop','Form','Last game 35% below his average',(r,k)=>r.s[k].last<=.65),
  C('boom','Form','Last game 35% above his average',(r,k)=>r.s[k].last>=1.35),
  C('ceiling','Form','Best game this season at least twice his average',(r,k)=>r.s[k].best>=2*r.s[k].avg),
  C('steady','Form','Best game this season under 1.5 times his average',(r,k)=>r.s[k].best<1.5*r.s[k].avg),
  C('led','History','Has led a slate this season',(r,k)=>r.s[k].led>0),
  C('led2','History','Led a slate in the last two weeks',(r,k)=>r.s[k].ledAgo!=null&&r.s[k].ledAgo<=14),
  C('never','History','Has not led a slate this season',(r,k)=>!r.s[k].led),
  C('guard','Player','Guard',r=>/G$/.test(r.spot)),
  C('wing','Player','Forward',r=>/F$/.test(r.spot)),
  C('center','Player','Center',r=>r.spot==='C')
];

const named=new Map(CONDITIONS.map(c=>[c.id,c]));
const soft=z=>{const m=Math.max(...z), e=z.map(x=>Math.exp(x-m)), sum=e.reduce((a,b)=>a+b,0);return e.map(x=>x/sum);};
// The board of one stat, best chance first. `model` is that stat's entry in nba-king-trends-data.mjs: a power, a weight for each condition and the
// tested trends. Betting lines already know most of it (who is out above all), so with lines the trends count half. Checked on 33 nights only.
export function kingBoard({rows},k,model){
  if(!rows.length)return [];
  const lined=[...rows].sort((a,b)=>b.s[k].chance-a.s[k].chance).slice(0,10).filter(r=>r.s[k].line!=null).length>=6, power=lined?.85:model.weights.power, half=lined?.5:1;
  const base=soft(rows.map(r=>(lined?.85:model.power)*Math.log(Math.max(1e-4,r.s[k].chance)))), hits=rows.map(r=>CONDITIONS.filter(c=>c.test(r,k)));
  const chance=soft(rows.map((r,i)=>power*Math.log(Math.max(1e-4,r.s[k].chance))+half*hits[i].reduce((t,c)=>t+(model.weights[c.id]??0),0)));
  const tested=new Map(model.trends.filter(t=>t.ok).map(t=>[t.id,t]));
  const out=rows.map((r,i)=>({...r,...r.s[k],base:base[i],chance:chance[i],lined,why:hits[i].map(c=>tested.get(c.id)).filter(Boolean).map(t=>({...t,label:named.get(t.id).label}))}));
  [...out].sort((a,b)=>b.base-a.base).forEach((r,i)=>{r.place=i+1;});
  return out.sort((a,b)=>b.chance-a.chance);
}
// Outside the five favorites, with a real chance that the trends raise.
export const sneaky=board=>board.filter(r=>r.place>5&&r.chance>=.03&&r.chance>=1.25*r.base);
