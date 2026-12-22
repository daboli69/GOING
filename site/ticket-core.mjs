// Ticket builder: from validated quotes (site/quote-core.mjs), find the parlay most likely to hit that still pays what you need.
// Pure functions, used by scripts/auto-tickets.mjs, the Parlay Builder page and the tests.
//
// What it optimizes. A leg's chance is the market's fair chance for that side (Kalshi's midpoint, cross-checked against DraftKings),
// which in 135,000 graded legs was calibrated to within a point (slope 1.007) and which team and player stats did not improve on
// (research/parlay-v2/RESULTS.md). So the only levers are: (1) pick legs the book prices BELOW fair, because they pay more for the same
// chance; (2) never build on a price that is not on the board; (3) one leg per game so nothing is correlated; (4) stop at the cheapest
// number of legs that reaches the payout, because every extra leg multiplies the book's margin and divides the chance.
import {dec,toAmerican,imp} from './quote-core.mjs';

export const worsen=(american,cents=3)=>{const n=Number(american);return n>0?n-cents:n-cents;};
export const needDecimal=({stake,target,fanCash})=>fanCash?1+target/stake:target/stake;
export const legKey=q=>[q.sport||'',q.player,q.market,q.line,q.side,q.book].join('|');
export const label=q=>`${q.player} ${q.side} ${q.line} ${String(q.market).toLowerCase()}`;
// Over a one-leg price floor: the worst American price this leg can drift to before the ticket stops paying the target.
export function floors(decs,need){
  const total=decs.reduce((a,b)=>a*b,1);
  return decs.map(d=>{const f=need/(total/d);return f<=1?null:f>=2?'+'+Math.round((f-1)*100):String(Math.round(-100/(f-1)));});
}

// Legs: validated quotes ({status:'ok'}) from one book. `groupOf` decides which legs share a game.
export function eligibleLegs(quotes,{book='Fanatics',minChance=.3,maxChance=.93,allowQuestionable=false,minGap=-Infinity,sports=null}={}){
  return quotes.filter(q=>q.status==='ok'&&q.fair!=null&&(!book||q.book===book)&&q.fair>=minChance&&q.fair<=maxChance&&q.gap>=minGap
    &&(allowQuestionable||!(q.flags||[]).includes('questionable'))&&(!sports||sports.includes(q.sport||'NBA')));
}

// `minDecimal` (e.g. 6 for about +500) overrides stake and target, for presets that are defined by odds.
export function buildTickets(legs,{stake=75,target=500,fanCash=true,minLegs=2,maxLegs=6,cents=3,top=3,beam=8,step=.02,minDecimal=null,groupOf=q=>q.matchup||q.game}={}){
  const need=minDecimal??needDecimal({stake,target,fanCash}), logNeed=Math.log(Math.max(need,1.0001)), cap=Math.ceil(logNeed/step);
  const games=new Map();
  for(const q of legs){
    const d=dec(worsen(q.american,cents));if(!(d>1)||!(q.fair>0&&q.fair<1))continue;
    const g=groupOf(q);(games.get(g)??games.set(g,[]).get(g)).push({q,d,ld:Math.log(d),lp:Math.log(q.fair)});
  }
  // Layered DP over games: state = (leg count, payout bucket); each state keeps its `beam` highest-chance partial tickets.
  let layer=new Map([['0|0',[{ld:0,lp:0,picks:[]}]]]);
  for(const options of games.values()){
    const next=new Map();
    const add=(key,p)=>{const arr=next.get(key)??next.set(key,[]).get(key);arr.push(p);};
    for(const [key,parts] of layer){
      for(const p of parts)add(key,p);                                   // skip this game
      const [n,b]=key.split('|').map(Number);if(n>=maxLegs)continue;
      for(const p of parts)for(const o of options){
        const ld=p.ld+o.ld, nb=Math.min(cap,Math.floor(ld/step));
        add((n+1)+'|'+nb,{ld,lp:p.lp+o.lp,picks:[...p.picks,o]});
      }
    }
    for(const [k,arr] of next){arr.sort((a,b)=>b.lp-a.lp);if(arr.length>beam)arr.length=beam;}
    layer=next;
  }
  const done=[];
  for(const [key,parts] of layer){const n=Number(key.split('|')[0]);if(n<minLegs)continue;for(const p of parts)if(p.ld>=logNeed-1e-9)done.push(p);}
  done.sort((a,b)=>b.lp-a.lp||a.picks.length-b.picks.length);
  // Distinct tickets: each must differ from every one already chosen by at least two legs (or by all, for short tickets).
  const chosen=[];
  for(const p of done){
    const ids=new Set(p.picks.map(o=>legKey(o.q)));
    if(chosen.every(c=>{const shared=c.ids.filter(i=>ids.has(i)).length;return Math.min(c.ids.length,ids.size)-shared>=Math.min(2,Math.min(c.ids.length,ids.size));})){
      chosen.push({p,ids:[...ids]});if(chosen.length>=top)break;
    }
  }
  return chosen.map(({p})=>describe(p.picks,{stake,fanCash,need,cents}));
}

export function describe(picks,{stake,fanCash,need,cents=3}){
  const listed=picks.map(o=>dec(Number(o.q.american))), cushion=picks.map(o=>o.d);
  const chance=picks.reduce((a,o)=>a*o.q.fair,1), listedDec=listed.reduce((a,b)=>a*b,1), cushionDec=cushion.reduce((a,b)=>a*b,1);
  const win=d=>stake*(fanCash?d-1:d);
  const fl=floors(cushion,need);
  return {
    legCount:picks.length,chance,decimal:listedDec,american:decimalToAmerican(listedDec),cushionAmerican:decimalToAmerican(cushionDec),
    payout:win(listedDec),payoutWithCushion:win(cushionDec),need,needAmerican:decimalToAmerican(need),
    fairOdds:toAmerican(chance),ev:chance*listedDec-1,
    legs:picks.map((o,i)=>({id:legKey(o.q),label:label(o.q),sport:o.q.sport,matchup:o.q.matchup,player:o.q.player,market:o.q.market,line:o.q.line,side:o.q.side,
      book:o.q.book,american:Number(o.q.american),fair:o.q.fair,gap:o.q.gap,ageMin:o.q.ageMin,fairSrc:o.q.fairSrc,floor:fl[i],flags:o.q.flags||[]})),
  };
}
export const decimalToAmerican=d=>d>=2?'+'+Math.round((d-1)*100):String(Math.round(-100/(d-1)));

// "Safest N": the N most likely legs from different games, no payout target.
export function safest(legs,{n=3,groupOf=q=>q.matchup||q.game}={}){
  const best=new Map();
  for(const q of legs){const g=groupOf(q);const cur=best.get(g);if(!cur||q.fair>cur.fair||(q.fair===cur.fair&&q.gap>cur.gap))best.set(g,q);}
  const picks=[...best.values()].sort((a,b)=>b.fair-a.fair).slice(0,n).map(q=>({q,d:dec(Number(q.american))}));
  return picks.length?describe(picks,{stake:1,fanCash:false,need:1}):null;
}
// Grade a ticket: results maps leg id -> true (won) | false (lost) | 'void'. A void leg drops out; a leg with no result keeps it pending.
export function grade(ticket,results){
  let pending=false,lost=false;
  for(const l of ticket.legs){const r=results[l.id];if(r===undefined||r===null)pending=true;else if(r===false)lost=true;}
  return lost?'lost':pending?'pending':ticket.legs.every(l=>results[l.id]==='void')?'void':'won';
}
export {imp};
