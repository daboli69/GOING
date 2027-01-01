import {readFileSync,writeFileSync,readdirSync} from 'node:fs';const W='/tmp/claude-0/s/827694363349/scratchpad/w2/site/',D='/tmp/claude-0/s/827694363349/scratchpad/final/';
const {bestTicket}=await import(W+'nba-jackpot-picks.mjs');const {bestSet,setChance}=await import(W+'nba-jackpot-set.mjs');
const [k,n]=process.argv.slice(2).map(Number),out={};
// sitting: about 1% an hour before his game, 2.5% from four hours
const sit=m=>Math.min(.03,.01+.0045*Math.max(0,(m-60)/60));
const five=(legs,count,gone=new Set())=>{const t=[];gone=new Set(gone);while(t.length<count){const x=bestTicket(legs.filter(l=>!gone.has(l.player)));if(!x)break;t.push(x);x.forEach(l=>gone.add(l.player));}return t;};
const ch=t=>t.reduce((a,l)=>a*l.chance,1);
// gate null: today's rule. Otherwise: when building the tickets left as a set adds `gate` to the night's chance, buy them all at once.
function run(boards,min,gate,at60){
  const mine=[],gone=new Set();
  for(const L of Object.keys(boards).map(Number).sort((a,b)=>b-a)){if(L<60||mine.length>=5)break;
    const legs=boards[L].filter(l=>l.min>=min), left=5-mine.length, buy=t=>{mine.push({L,t});t.forEach(l=>gone.add(l.player));};
    const plain=five(legs,left,gone);
    if(gate!=null&&(L>60||at60)){const q=legs.filter(l=>l.q);if(q.some(l=>l.chance*l.decimal>=1.15)){const b=five(q,left,gone);if(b.length){const s=bestSet(q,b,{entries:left,fixed:mine.map(m=>m.t)});
      if(setChance([...mine.map(m=>m.t),...s])-setChance([...mine.map(m=>m.t),...plain])>=gate){s.forEach(buy);break;}}}}
    if(L>60){if(plain[0]&&ch(plain[0])>=.055)buy(plain[0]);}else plain.forEach(buy);
  }
  return mine.map(m=>[m.L,m.t.map(l=>l.i)]);
}
readdirSync(D+'js2').sort().forEach((f,i)=>{if(i%n!==k)return;const raw=JSON.parse(readFileSync(D+'js2/'+f)),boards={};
  for(const L in raw)boards[L]=raw[L].map(([i,game,player,stat,side,line,decimal,hit,q,min,start])=>{const s=sit(+L+start);return {i,game,player,stat,side,line,decimal,hit,q,min,sit:s,chance:hit*(1-s)};});
  const r={};for(const [nm,m] of [['all',0],['reg',28]]){r[nm+' today']=run(boards,m,null);for(const g of [.02,.04])r[nm+' set'+g]=run(boards,m,g,true);}
  out[f.slice(0,10)]=r;});
writeFileSync(D+'pol'+k+'.json',JSON.stringify(out));
