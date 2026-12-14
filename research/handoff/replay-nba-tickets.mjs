// Usage: mkdir -p /tmp/menus; for f in $(git ls-tree --name-only origin/tracker | grep "^parlay-legs-2026"); do git show origin/tracker:$f > /tmp/menus/$f; done
// node research/handoff/replay-nba-tickets.mjs /tmp/menus
// Read-only replay: rebuild the default GOING UP DraftKings main-line ticket from each day's latest recorded menu
// and compare it with the highest estimated all-hit ticket under the same constraints.
import {readFileSync,readdirSync} from 'node:fs';
const W=new URL('../../site/',import.meta.url).href;
const {buildNbaTicket,nbaLegEstimate,inTicketWindow,defaults}=await import(W+'nba-parlay-engine.mjs');
const {legKey}=await import(W+'parlay-core.mjs');
const dir=process.argv[2];
const est=nbaLegEstimate, prod=t=>t.reduce((p,l)=>p*est(l),1);
function oracle(legs,n){ // max product of estimates, one leg per game and player, both sides when feasible
  const byGame=new Map();for(const l of legs){const g=byGame.get(l.game)||{};if(!g[l.side]||est(l)>est(g[l.side]))g[l.side]=l;byGame.set(l.game,g);}
  const best=[...byGame.values()].map(g=>[g.Over,g.Under].filter(Boolean).sort((a,b)=>est(b)-est(a))[0]).sort((a,b)=>est(b)-est(a));
  const pick=best.slice(0,n);if(pick.length<2||pick.some(l=>l.side!==pick[0].side))return pick;
  let top=null;const other=pick[0].side==='Over'?'Under':'Over';
  for(const l of legs){if(l.side!==other)continue; // force one opposite-side leg
    const rest=best.filter(x=>x.game!==l.game).slice(0,pick.length-1),t=[l,...rest];
    if(t.length===pick.length&&(!top||prod(t)>prod(top)))top=t;}
  return top||pick;
}
const out=[];
for(const f of readdirSync(dir).sort()){
  const rows=JSON.parse(readFileSync(dir+'/'+f));
  const menu=rows.filter(r=>r.provider==='DraftKings'&&!r.alternate&&['Selected','Eligible'].includes(r.decision)).map(r=>({...r,price:Number(r.price)}));
  if(menu.length<2)continue;
  const cfg={...defaults};
  const {ticket}=buildNbaTicket(menu,cfg,{});
  const alt=oracle(menu,ticket.length);
  const k=t=>new Set(t.map(legKey)), a=k(ticket), b=k(alt);
  const swapped=[...a].filter(x=>!b.has(x)).length;
  const recorded=new Set(menu.filter(r=>r.decision==='Selected').map(legKey));
  out.push({file:f,menu:menu.length,legs:ticket.length,inWindow:ticket.filter(inTicketWindow).length,
    policyChance:+prod(ticket).toFixed(4),bestChance:+prod(alt).toFixed(4),legsChanged:swapped,
    matchesRecorded:recorded.size?[...recorded].every(x=>a.has(x))&&recorded.size===a.size:null,
    observed:[...new Set(menu.map(r=>r.observedAt?.slice(0,16)))].length,
    swaps:swapped?{policy:ticket.filter(l=>!b.has(legKey(l))).map(l=>`${l.name} ${l.side} ${l.line} ${l.stat} ${l.price} est ${(est(l)*100).toFixed(1)}%`),
      best:alt.filter(l=>!a.has(legKey(l))).map(l=>`${l.name} ${l.side} ${l.line} ${l.stat} ${l.price} est ${(est(l)*100).toFixed(1)}%`)}:null});
}
console.log(JSON.stringify(out,null,1));
