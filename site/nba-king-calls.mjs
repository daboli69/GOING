// King of the Court: one call per player from everything on the page. His chance to lead (projection, betting lines, injuries, trends, spread and total),
// his own lean (scripts/king-leans) and his game's over/under lean (scripts/nba-totals). Weights and cutoffs: research/king-leans/tiers.py.
export const calls=[{id:'target',name:'Top Target',many:'Top Targets',min:.1},{id:'consider',name:'Worth a Look',many:'Worth a Look',min:.04},{id:'long',name:'Long Shot',many:'Long Shots',min:.01},{id:'avoid',name:'Avoid',many:'Avoid',min:0}];
export const callOf=chance=>calls.find(c=>chance>=c.min).id;
// With betting lines the leans count half, as the trends do: the lines already know part of them.
const weights={power:1.195,lean:.508,deep:.621,total:.097};
// `rows`: the chart's players ({id,g,projected,lead}); `board`: the trends' PRA board; `leans`, `totals`: the two files. Returns id -> {id: call, chance}.
export function kingCalls({rows,board=[],leans,totals,date}){
  if(!rows.length)return new Map();
  const trend=new Map(board.map(r=>[String(r.id),r.chance])), lined=!!board[0]?.lined, size=new Map((leans?.days?.[date]?.players??[]).map(p=>[String(p.id),p.size]));
  const place=new Map([...rows].sort((a,b)=>b.projected-a.projected).map((r,i)=>[r.id,i])), half=lined?.5:1, power=lined?1:weights.power;
  const z=rows.map(r=>{
    const a=Math.max(1e-5,r.lead||0), b=Math.max(1e-5,trend.get(String(r.id))??a), x=size.get(String(r.id))??0, g=totals?.games?.[r.g?.id], ou=g?.date===date?g.size:0;
    return power*(Math.log(a)+Math.log(b))/2+half*(weights.lean*x+(place.get(r.id)>=10?weights.deep*Math.min(0,x):0)+weights.total*ou);
  }), top=Math.max(...z), e=z.map(v=>Math.exp(v-top)), sum=e.reduce((s,v)=>s+v,0);
  return new Map(rows.map((r,i)=>[r.id,{call:callOf(Math.round(e[i]/sum*1000)/1000),chance:e[i]/sum}]));
}
// What the saved chances would have been without the player leans and the over/under leans, for a night saved without that number. `players`: that
// night's leans. Players with no saved chance (avoids) are left as one group, so this is a close estimate.
export function beforeLeans(night,players,games){
  const by=new Map((players??[]).map(p=>[String(p.id),p])), half=night.lines?.5:1;
  const raw=night.players.map(p=>{const l=by.get(String(p.id)), x=l?.size??0, ou=games?.[l?.game]?.size??0;return p.chance/Math.exp(half*(weights.lean*x+(l?.place>10?weights.deep*Math.min(0,x):0)+weights.total*ou));});
  const sum=raw.reduce((s,v)=>s+v,0)+Math.max(0,1-night.players.reduce((s,p)=>s+p.chance,0));
  return new Map(night.players.map((p,i)=>[String(p.id),raw[i]/sum]));
}
export const slateSizes=[['2-4','2 to 4 games',2,4],['5-7','5 to 7 games',5,7],['8-10','8 to 10 games',8,10],['11+','11 or more',11,99]];
// The 354 nights since October 2024, which had no part in setting the calls: [players, kings (a tie is shared), players who led].
export const tested={all:{nights:354,target:[829,178.7,191],consider:[1345,67.5,76],long:[2980,68.7,77],avoid:[41875,39.2,49]},
  '2-4':{nights:53,target:[147,33.8,35],consider:[181,10.8,13],long:[279,5.3,6],avoid:[2363,3,3]},'5-7':{nights:117,target:[289,63.3,70],consider:[472,23.3,26],long:[896,17.3,20],avoid:[10843,13,17]},
  '8-10':{nights:131,target:[277,55.5,59],consider:[510,22.8,26],long:[1261,36,40],avoid:[18286,16.7,22]},'11+':{nights:53,target:[116,26,27],consider:[182,10.5,11],long:[544,10,11],avoid:[10383,6.5,7]}};
// The same count for the nights saved before tip.
export function countCalls(nights){
  const zero=()=>({nights:0,...Object.fromEntries(calls.map(c=>[c.id,[0,0,0]]))}), out={all:zero(),...Object.fromEntries(slateSizes.map(([id])=>[id,zero()]))};
  for(const n of nights){
    const size=slateSizes.find(([,,a,b])=>n.games>=a&&n.games<=b)?.[0];if(!size||!n.kings?.length)continue;
    const call=new Map(n.players.map(p=>[String(p.id),p.call]));
    for(const t of [out.all,out[size]]){
      t.nights++;for(const c of calls)t[c.id][0]+=c.id==='avoid'?n.field-n.players.filter(p=>p.call!=='avoid').length:n.players.filter(p=>p.call===c.id).length;
      for(const k of n.kings){const c=call.get(String(k.id))??'avoid';t[c][1]+=1/n.kings.length;t[c][2]++;}
    }
  }
  return out;
}
// The PRA that led the slate, by its number of games: [nights, average, middle half from, to, % of nights the leader had 45, 50, 55, 60 or less].
// 1,307 nights from October 2018 to December 28, 2026 (research/king-leans/winning_number.py). The last row is 13 to 15 games.
export const winningPra={2:[51,51.3,48,54,20,49,78,90],3:[66,52.1,46,57,21,52,71,82],4:[93,54.8,49,60,8,28,62,77],5:[120,54.7,50,59,7,29,61,82],6:[157,55,50,59,6,26,57,82],7:[159,57.4,52,62,1,18,44,70],
  8:[167,57.6,53,61,1,15,47,74],9:[167,58.5,54,63,1,10,37,65],10:[127,57.7,52,62,0,14,41,72],11:[102,60.2,54,66,1,10,28,57],12:[46,60.1,56,64,0,4,22,57],13:[52,58.8,54,61,0,2,38,63]};
export const winningGroups=[['2 to 4 games',210,53.1,48,57,15,40,69,82],['5 to 7 games',436,55.8,51,60,4,24,53,77],['8 to 10 games',461,57.9,53,62,1,13,42,70],['11 or more',200,59.8,54,64,0,6,30,58]];
// His best PRA before tonight this season, colored by how close it is to the usual winning number (research/king-leans/been_there.py).
export function seasonHigh(logs,day,need){
  let best=null;
  for(const l of logs??[])if(l[1]<day&&l[5]>0&&[l[6],l[8],l[9]].every(Number.isFinite)){const pra=l[6]+l[8]+l[9];if(!best||pra>best.pra)best={pra,date:l[1]};}
  if(!best||!need)return best;
  const short=need-best.pra;
  return {...best,short,shade:short<=0?.95:short<5?.65:short<10?.45:short<15?.25:.05};
}
