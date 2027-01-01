// The Jackpot entries on a night when one Fanatics price is far behind (research/jackpot-v5). Such a leg wins about twice as often as its price
// says, so it belongs on every entry that is left. The entries are then chosen together: each is rebuilt with the others in view until nothing
// improves. A player may be on several entries, and one entry may take the Over of a line while another takes the Under, because two entries that
// win on the same night waste a win. On all other nights this did not help, and the entries stay separate. Chances come from nba-jackpot-picks.mjs.
import {planFor,regularMinutes,ticketOf} from './nba-jackpot-picks.mjs';
import {jackpotLegRange,jackpotMinLegs,jackpotMinimum,jackpotRules} from './nba-jackpot-engine.mjs';

export const SET={likely:200,pairs:40,sweeps:8,maxLegs:6,draws:4096,sit:.02,behind:1.15,gain:.04};
// How one player's stats move together, from box scores.
const stats=['Points','Rebounds','Assists','Threes'], link=[[1,.282,.182,.658],[.282,1,.206,.105],[.182,.206,1,.1],[.658,.105,.1,1]];
// The same draws every time: for each stat, where each draw stands between 0 and 1.
let ranks=null;
function draws(){
  if(ranks)return ranks;
  const n=SET.draws, low=link.map(r=>r.map(()=>0));
  for(let i=0;i<4;i++)for(let j=0;j<=i;j++){let s=link[i][j];for(let k=0;k<j;k++)s-=low[i][k]*low[j][k];low[i][j]=i===j?Math.sqrt(s):s/low[j][j];}
  let seed=12345;const next=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  const normal=()=>Math.sqrt(-2*Math.log(1-next()))*Math.cos(2*Math.PI*next()), z=stats.map(()=>new Float64Array(n));
  for(let d=0;d<n;d++){const e=stats.map(normal);for(let i=0;i<4;i++){let x=0;for(let k=0;k<=i;k++)x+=low[i][k]*e[k];z[i][d]=x;}}
  return ranks=z.map(list=>{const out=new Float64Array(n);[...list.keys()].sort((a,b)=>list[a]-list[b]).forEach((d,i)=>{out[d]=(i+.5)/n;});return out;});
}

// The pool of legs with what is needed to say how often several of them win together. Different players are taken as independent.
export class Legs{
  constructor(list){
    this.list=list;this.n=list.length;this.pay=list.map(l=>Math.log(l.decimal));this.game=list.map(l=>String(l.game));this.who=list.map(l=>String(l.player));
    this.sit=list.map(l=>Math.max(SET.sit,l.sit||0));this.q=Float64Array.from(list,(l,i)=>l.hit*(1-this.sit[i]));
    this.by=new Map();this.who.forEach((w,i)=>(this.by.get(w)??this.by.set(w,[]).get(w)).push(i));
    this.known=new Map();this.masks=[];
  }
  mask(i){
    if(this.masks[i])return this.masks[i];
    const l=this.list[i], r=draws()[Math.max(0,stats.indexOf(l.stat))], out=new Uint8Array(SET.draws), over=l.side!=='Under';
    for(let d=0;d<out.length;d++)out[d]=(over?r[d]>1-l.hit:r[d]<l.hit)?1:0;
    return this.masks[i]=out;
  }
  // Chance that all of these legs of one player win.
  all(ids){
    const set=[...new Set(ids)].sort((a,b)=>a-b);
    if(set.length===1)return this.q[set[0]];
    const key=set.join();let p=this.known.get(key);if(p!=null)return p;
    const ls=set.map(i=>this.list[i]), plays=1-Math.max(...set.map(i=>this.sit[i]));
    if(ls.every(l=>l.stat===ls[0].stat)){
      const over=ls.filter(l=>l.side!=='Under'), under=ls.filter(l=>l.side==='Under');
      const apart=over.length&&under.length&&Math.max(...over.map(l=>l.line))>=Math.min(...under.map(l=>l.line));
      p=apart?0:Math.max(0,Math.min(1,...over.map(l=>l.hit))+Math.min(1,...under.map(l=>l.hit))-1);
    }else{const m=set.map(i=>this.mask(i));let c=0;for(let d=0;d<SET.draws;d++){let x=1;for(const a of m)x&=a[d];c+=x;}p=c/SET.draws;}
    p*=plays;this.known.set(key,p);return p;
  }
  groups(ids){const out=new Map();for(const i of new Set(ids))(out.get(this.who[i])??out.set(this.who[i],[]).get(this.who[i])).push(i);return out;}
  chance(ids){let p=1;for(const g of this.groups(ids).values())p*=this.all(g);return p;}
  // Chance that at least one of the entries wins, exact: add the single ones, take off the pairs, and so on.
  any(entries){let s=0;for(let b=1;b<1<<entries.length;b++){const on=entries.filter((_,i)=>b>>i&1);s+=(on.length%2?1:-1)*this.chance(on.flat());}return s;}
  // Chance of `ids` winning, and each leg's chance when they do.
  given(ids){
    const row=Float64Array.from(this.q);let p=1;
    for(const [who,g] of this.groups(ids)){const a=this.all(g);p*=a;if(!(p>0))return [0,row];for(const j of this.by.get(who))row[j]=g.includes(j)?1:this.all([...g,j])/a;}
    return [p,row];
  }
}
const subsets=(n,min,max)=>Array.from({length:1<<n},(_,b)=>Array.from({length:n},(_,i)=>i).filter(i=>b>>i&1)).filter(s=>s.length>=min&&s.length<=max);
// The best entry with the others fixed: up to three legs of it are swapped for one or two.
function improve(G,entries,k,need){
  const others=entries.filter((_,i)=>i!==k), rows=[G.q], weight=[1];
  for(const on of subsets(others.length,1,others.length)){const [p,row]=G.given(on.flatMap(i=>others[i]));if(p>0){rows.push(row);weight.push((on.length%2?-1:1)*p);}}
  const m=rows.length, value=ids=>{let s=0;for(let r=0;r<m;r++){let x=weight[r];for(const i of ids)x*=rows[r][i];s+=x;}return s;};
  let best=entries[k], top=value(best);
  const start=best, by=new Float64Array(G.n*m);for(let i=0;i<G.n;i++)for(let r=0;r<m;r++)by[i*m+r]=rows[r][i];
  for(const out of subsets(start.length,1,3)){
    const stay=start.filter((_,i)=>!out.includes(i)), games=new Set(stay.map(i=>G.game[i])), left=need-stay.reduce((a,i)=>a+G.pay[i],0);
    const w=Float64Array.from(weight,(x,r)=>stay.reduce((a,i)=>a*rows[r][i],x)), open=[];
    for(let i=0;i<G.n;i++)if(!games.has(G.game[i]))open.push(i);
    if(stay.length+1>=jackpotMinLegs)for(const i of open)if(G.pay[i]>=left){let s=0;for(let r=0;r<m;r++)s+=w[r]*by[i*m+r];if(s>top+1e-9){top=s;best=[...stay,i];}}
    if(stay.length+2<jackpotMinLegs||stay.length+2>SET.maxLegs)continue;
    open.sort((a,b)=>G.pay[b]-G.pay[a]);const v=new Float64Array(m);
    for(let a=0;a<open.length;a++){
      const i=open[a];if(2*G.pay[i]<left)break;   // the second leg never pays more than the first
      for(let r=0;r<m;r++)v[r]=w[r]*by[i*m+r];
      for(let b=a+1;b<open.length;b++){const j=open[b];if(G.pay[i]+G.pay[j]<left)break;if(G.game[i]===G.game[j])continue;
        let s=0;for(let r=0,o=j*m;r<m;r++)s+=v[r]*by[o+r];if(s>top+1e-9){top=s;best=[...stay,i,j];}}
    }
  }
  return best;
}
// The legs worth searching: the likeliest for what they pay, the ones already chosen, and the other side of a line where it is bettable.
function shortlist(legs,base){
  const ok=legs.filter(l=>l.chance>.03&&l.chance<.97&&l.decimal>=jackpotLegRange.min-1e-9&&l.decimal<=jackpotLegRange.max+1e-9);
  const lam=-Math.log(Math.max(...base.map(t=>t.reduce((a,l)=>a*l.chance,1))))/Math.log(jackpotMinimum), score=new Map(ok.map(l=>[l,Math.log(l.chance)+lam*Math.log(l.decimal)]));
  const order=[...ok].sort((a,b)=>score.get(b)-score.get(a)), keep=new Set([...base.flat(),...order.slice(0,SET.likely)]), same=(a,b)=>a.player===b.player&&a.stat===b.stat;
  const unders=order.filter(l=>l.side==='Under');
  for(const u of unders.slice(0,SET.pairs)){const o=order.find(l=>l.side!=='Under'&&same(l,u)&&l.line>=u.line);if(o)keep.add(u).add(o);}
  for(const o of order.slice(0,SET.likely))if(o.side!=='Under'){const u=unders.find(l=>same(l,o)&&l.line<=o.line);if(u)keep.add(u);}
  return [...keep];
}
// base: separate entries to start from (lists of legs). fixed: entries already bet, which count but do not change. Returns lists of legs.
export function bestSet(legs,base,{fixed=[],entries=jackpotRules.entries}={}){
  if(!base.length)return [];
  const pool=shortlist(legs,base), held=fixed.flat().filter(l=>!pool.includes(l)), G=new Legs([...pool,...held]), at=new Map(G.list.map((l,i)=>[l,i])), need=Math.log(jackpotMinimum)-1e-9;
  const done=fixed.map(t=>t.map(l=>at.get(l))), first=base.slice(0,entries).map(t=>t.map(l=>at.get(l)));
  for(const l of held)G.pay[at.get(l)]=-99;   // an old bet's price is not on sale
  while(first.length<entries)first.push(first[0]);
  let win=null, top=-1;
  for(const start of [first,first.map(()=>first[0])]){
    const set=[...start,...done];
    for(let s=0;s<SET.sweeps;s++){let moved=false;for(let k=0;k<entries;k++){const t=improve(G,set,k,need);if(t!==set[k]){set[k]=t;moved=true;}}if(!moved)break;}
    const p=G.any(set);if(p>top){top=p;win=set;}
  }
  return win.slice(0,entries).map(t=>t.map(i=>G.list[i]));
}
// Chance that at least one of these entries (lists of legs) wins, counting what they share.
export const setChance=entries=>{const list=[...new Set(entries.flat())], G=new Legs(list), at=new Map(list.map((l,i)=>[l,i]));return entries.length?G.any(entries.map(t=>t.map(l=>at.get(l)))):0;};

export const isBehind=l=>l.chance*l.decimal>=SET.behind;
// The entries left, built around a price that is far behind, or null when that does not add at least four nights with a winner per 100.
// fixed: entries already bet whose legs are known. used: players on them, who stay off separate entries.
export function planTogether(who,legs,{minutes=()=>null,entries=jackpotRules.entries,used=[],fixed=[]}={}){
  if(entries<1)return null;
  const open=(who==='Everyone'?legs:legs.filter(l=>minutes(l.player)>=regularMinutes&&(who!=='Stars'||l.stud&&l.side!=='Under')))
    // A Fanatics price that got longer after the other prices were read may be news the other prices do not have yet.
    .filter(l=>(l.kalshi!=null||l.outside)&&!(isBehind(l)&&l.saved!=null&&l.saved!==l.price&&worth(l.price)>worth(l.saved)));
  if(!open.some(isBehind))return null;
  const base=planFor('Everyone',open,{entries,used}).filter(t=>!t.sameGame);
  if(!base.length)return null;
  // The same entry twice is worth no more than once.
  const set=[...new Map(bestSet(open,base.map(t=>t.legs),{fixed,entries}).map(t=>[t.map(l=>l.key).sort().join(),t])).values()], apart=planFor(who,legs,{minutes,entries,used});
  const chance=setChance([...fixed,...set]), gain=chance-setChance([...fixed,...apart.map(t=>t.legs)]);
  if(gain<SET.gain)return null;
  const count=new Map();for(const l of set.flat())count.set(l,(count.get(l)??0)+1);
  const behind=[...count.keys()].filter(isBehind).sort((a,b)=>count.get(b)-count.get(a)||b.chance*b.decimal-a.chance*a.decimal).map(l=>({leg:l,on:count.get(l)}));
  return behind.length?{tickets:set.map(t=>({...ticketOf(t),together:true})),behind,chance,gain}:null;
}
const worth=a=>a>0?1+a/100:1-100/a;
