// Build Your Parlay: the visitor sets the stake, the payout and the number of legs, and GOING picks the legs most likely to all hit from
// Fanatics' current NBA board. Used on Suggested Parlays and Prop Leans.
import {pricesFor,ticket} from './bet-slip.mjs';
import {bookChance} from './market-chance.mjs';
import {current as S,box,btn,copyTicket,empty,esc,et,local,logo,select,store,tools} from './ui.mjs';
import {chanceOver,leanDay,leanNote,leanStats,pct,read} from './nba-prop-leans.mjs';
import {nbaName} from './nba-names.mjs';

const start={stake:10,pays:100,legs:'4',side:'Both',games:'One Per Game',money:'Cash',lean:'Any Player',stats:['pts','reb','ast','tpm','pra']};
const statList=['pts','reb','ast','tpm','pra','stl','blk'];
export const sizes=['Any',2,3,4,5,6,7,8,9,10].map(String);
const decimal=a=>a>0?1+a/100:1+100/-a, american=d=>{const n=d>=2?Math.round((d-1)*100):Math.round(-100/(d-1));return (n>0?'+':'−')+Math.abs(n);};
const logit=p=>Math.log(p/(1-p)), expit=x=>1/(1+Math.exp(-x)), dollars=n=>'$'+n.toLocaleString('en-US',{maximumFractionDigits:n<100&&n%1?2:0});
const clamp=(v,lo,hi,other)=>{const n=Number(v);return Number.isFinite(n)&&v!==''&&v!=null?Math.min(hi,Math.max(lo,n)):other;};
export function settings(f=S.f,saved=local('nba-parlay-maker',{})){
  const s={...start,...saved}, get=(k,name)=>f['maker'+name]??s[k];
  const out={stake:clamp(get('stake','Stake'),1,10000,10),pays:clamp(get('pays','Pays'),1,1000000,100),legs:String(get('legs','Legs')),side:get('side','Side'),games:get('games','Games'),money:get('money','Money'),lean:get('lean','Lean'),stats:Array.isArray(f.makerStats)?f.makerStats:Array.isArray(s.stats)?s.stats.filter(k=>statList.includes(k)):start.stats};
  if(!sizes.includes(out.legs))out.legs=start.legs;
  return out;
}
export const needed=c=>c.money==='Bonus Bet'?1+c.pays/c.stake:c.pays/c.stake;
// How likely a leg is: the price with the book's margin taken out, moved a little by GOING's own chance. Weights from research/stat-leans/at_book_lines.py.
// On the legs it liked best, about two thirds of the claimed gain was real (90,243 graded Overs, this season), so the move is cut to that and to 3 in 100 at most.
export const legChance=(fair,own)=>own==null?fair:fair+Math.max(-.03,Math.min(.03,.65*(mix(fair,own)-fair)));
const mix=(fair,own)=>expit(.762*logit(Math.min(.995,Math.max(.005,fair)))+.292*logit(Math.min(.98,Math.max(.02,own))));
// Every bet on Fanatics' board that is still open, for players with a projection tonight (so nobody listed out).
export function makerPool({file,board,games,date,now=Date.now()}){
  const day=leanDay(file,date);if(!day||board?.through&&board.through<date)return [];
  const by=new Map(day.players.map(p=>[p.game+'|'+nbaName(p.name),p])), open=new Map(games.filter(g=>Date.parse(g.iso)>now).map(g=>[String(g.id),g])), stat=Object.fromEntries(statList.map(k=>[leanStats[k][2],k])), out=new Map();
  for(const q of board?.props??[]){
    const k=stat[q.market], g=open.get(String(q.game)), p=k&&g&&by.get(q.game+'|'+nbaName(q.player));
    if(!p?.s[k]||now-Date.parse(q.checked)>90*60000)continue;
    const x=read(p.s[k]), miles=q.kind==='milestone', line=miles?q.line-.5:q.line, own=chanceOver(file,k,x.mean,line), prices=miles?{Over:q.prices.Yes}:q.prices;
    if(line%1===0)continue;   // a whole-number line can push
    for(const side of ['Over','Under']){
      const price=Number(prices?.[side]), other=Number(prices?.[side==='Over'?'Under':'Over']);if(!(Math.abs(price)>=100))continue;
      const a=1/decimal(price), fair=Math.abs(other)>=100?a/(a+1/decimal(other)):bookChance(price,'Fanatics')??a*.93, chance=legChance(fair,own==null?null:side==='Over'?own:1-own);
      const key=[p.id,k,side,line].join(':'), leg={key,p,k,side,line,milestone:miles?q.line:null,price,fair,dec:decimal(price),chance,lean:x.lean,game:String(g.id),g};
      if(!(chance>.02&&chance<.985)||price<-2000)continue;
      if(!out.has(key)||out.get(key).dec<leg.dec)out.set(key,leg);
    }
  }
  return [...out.values()];
}
// The likeliest `n` legs that together pay at least `need` (a decimal price). One leg a player; `apart`: one a game. `kept` legs stay on.
export function solve(pool,{n,need,apart=true,kept=[]}){
  const group=l=>apart?l.game:l.p.id, used=new Set(kept.map(group)), free=pool.filter(l=>!used.has(group(l))), m=n-kept.length, goal=Math.log(need)-kept.reduce((s,l)=>s+Math.log(l.dec),0)-1e-9;
  if(m<0||new Set(free.map(group)).size<m)return null;
  const pays=t=>t.reduce((s,l)=>s+l.d,0), hits=t=>t.reduce((s,l)=>s+l.q,0), all=free.map(l=>({l,g:group(l),d:Math.log(l.dec),q:Math.log(l.chance)}));
  // A leg that pays less and hits less than another of its group is never needed.
  const list=[], best={};for(const x of all.sort((a,b)=>b.d-a.d||b.q-a.q))if(!(x.q<=(best[x.g]??-Infinity))){best[x.g]=x.q;list.push(x);}
  if(!m)return goal<=0?kept:null;
  const pick=w=>{const best=new Map();for(const x of list){const v=x.q+w*x.d, b=best.get(x.g);if(!b||v>b.v)best.set(x.g,{...x,v});}return [...best.values()].sort((a,b)=>b.v-a.v).slice(0,m);};
  // `near`: one number a group, so a swap is checked against the ticket without walking it.
  const near=new Map();for(const x of list){if(!near.has(x.g))near.set(x.g,near.size);x.n=near.get(x.g);}
  const spot=new Int32Array(near.size), tried=new Set();
  let top=null;
  for(const w of [0,.1,.2,.3,.4,.5,.6,.65,.7,.75,.8,.84,.88,.91,.94,.97,1,1.03,1.06,1.1,1.15,1.2,1.3,1.5,2,4,50]){
    let t=pick(w);
    const start=t.map(x=>x.l.key).join('~');if(tried.has(start))continue;tried.add(start);   // the same start ends the same way
    for(let round=0;round<60;round++){
      const paid=pays(t), short=goal-paid;let move=null;
      spot.fill(-1);t.forEach((y,i)=>{spot[y.n]=i;});
      for(let i=0;i<t.length;i++)for(const x of list){
        const j=spot[x.n];if(j>=0&&j!==i)continue;
        const d=x.d-t[i].d, q=x.q-t[i].q;
        if(short>0){if(d<=1e-9)continue;const v=q/Math.min(d,short);if(!move||v>move.v)move={i,x,v};}
        else if(q>1e-9&&paid+d>=goal&&(!move||q>move.v))move={i,x,v:q};
      }
      if(!move)break;t=t.map((y,i)=>i===move.i?move.x:y);
    }
    if(pays(t)>=goal&&(!top||hits(t)>hits(top)))top=t;
  }
  return top&&[...kept,...top.map(x=>x.l)];
}
const product=(t,k)=>t.reduce((v,l)=>v*l[k],1), name=l=>`${l.p.name} ${l.milestone!=null?l.milestone+'+':l.side+' '+l.line} ${leanStats[l.k][0]}`;
export function makeTicket(all,c,{kept=[],skip=[]}={}){
  const pool=all.filter(l=>c.stats.includes(l.k)&&(c.side==='Both'||l.side+'s Only'===c.side)&&(c.lean!=='With a Lean'||l.lean&&(l.lean>0)===(l.side==='Over'))&&!skip.includes(l.key)&&!skip.includes(l.p.id));
  const keep=all.filter(l=>kept.includes(l.key)), apart=c.games==='One Per Game', run=n=>solve(pool,{n,need:needed(c),apart,kept:keep});
  if(c.legs!=='Any')return {pool,ticket:run(Number(c.legs))};
  return {pool,ticket:[2,3,4,5,6,7,8,9,10].map(run).filter(Boolean).sort((a,b)=>product(b,'chance')-product(a,'chance'))[0]??null};
}
const slip=l=>({sport:'nba',player:l.p.name,market:leanStats[l.k][0],side:l.side,...(l.milestone!=null?{milestone:l.milestone}:{line:l.line}),tip:l.g.iso,game:l.g.a+'@'+l.g.h,label:name(l)});
// The board is up to 20 minutes old and lines move, so the legs picked are checked against Fanatics' prices right now. A leg that is gone is
// replaced and a changed price is used, until every leg on the ticket is really up. A failed check leaves the saved prices alone.
const now={by:new Map(),busy:false}, keep=3*60000, checked=l=>{const x=now.by.get(l.key+l.g.iso);return x&&Date.now()-x.at<keep?x:null;};
// A price that moved moves the chance with it, so a leg never looks better just because the book cut it.
const priced=(l,price)=>{const dec=decimal(price), fair=Math.min(.99,l.fair*l.dec/dec);return {...l,price,dec,fair,chance:Math.min(.99,Math.max(.01,fair+l.chance-l.fair))};};
export const applyNow=(all,look=checked)=>all.flatMap(l=>{const x=look(l);return !x?[l]:x.price==null?[]:[priced(l,x.price)];});
export async function checkNow(all,c,opts,ask=pricesFor,look=checked){
  let changed=false;
  for(let round=0;round<10;round++){
    const t=makeTicket(applyNow(all,look),c,opts).ticket, need=t?.filter(l=>!look(l))??[];if(!need.length)break;
    const got=await ask(need.map(slip));if(!got.some(Boolean))break;
    need.forEach((l,i)=>{const p=Number(got[i]?.f), price=Math.abs(p)>=100?p:null;now.by.set(l.key+l.g.iso,{price,at:Date.now()});changed||=price!==l.price;});
  }
  return changed;
}
function recheck(all,c,opts){
  if(now.busy)return;now.busy=true;
  checkNow(all,c,opts).catch(()=>false).then(changed=>{now.busy=false;if(changed)document.dispatchEvent(new Event('going:render'));});
}
// The page redraws often and asks for the same ticket each time. The last answers are kept while the bets, prices and settings are the same.
const answers=new Map();
function ticketFor(pool,c,opts){
  const legs=applyNow(pool), key=JSON.stringify([c,opts,legs.map(l=>[l.key,l.g.iso,l.price,l.fair,l.chance,l.lean])]);
  if(!answers.has(key)){if(answers.size>11)answers.delete(answers.keys().next().value);answers.set(key,makeTicket(legs,c,opts));}
  return answers.get(key);
}
export function makerBox({file,board,games,date}){
  const c=settings(), help='Pays is everything you get back on a cash bet. On a bonus bet it is the winnings, because the stake is not returned.', f=S.f;
  if(['Stake','Pays','Legs','Side','Games','Money','Lean','Stats'].some(k=>f['maker'+k]!=null))store('nba-parlay-maker',c);
  const field=(label,k,v,step=1)=>`<label class="field">${label} <input type="number" inputmode="decimal" min="1" step="${step}" data-field="${k}" value="${esc(v)}"></label>`;
  Object.assign(f,{makerLegs:c.legs,makerSide:c.side,makerGames:c.games,makerMoney:c.money,makerLean:c.lean});   // what the menus show as chosen
  const form=`<div class="maker-form">${field('Stake $','makerStake',c.stake)}${field('Pays $','makerPays',c.pays)}${select('Legs','makerLegs',sizes)}${select('Sides','makerSide',['Both','Overs Only','Unders Only'])}${select('Games','makerGames',['One Per Game','Same Game Allowed'])}${select('Players','makerLean',['Any Player','With a Lean'])}${select('Bet with','makerMoney',['Cash','Bonus Bet'])}</div>`+
    tools(statList.map(k=>btn(leanStats[k][0],'makerStat',k,c.stats.includes(k)?'on':'')).join(''));
  const wrap=body=>box('Build Your Parlay',form+body,help,'maker');
  if(needed(c)<=1.01)return wrap(empty('The payout has to be more than the stake.'));
  const all=makerPool({file,board,games,date});
  if(!all.length)return wrap(empty(games.length&&games.every(g=>Date.parse(g.iso)<=Date.now())?'Every game has started.':'No fresh Fanatics prices for this day yet. They usually come out the day of the games.'));
  if(!c.stats.length)return wrap(empty('Choose at least one stat.'));
  const kept=(f.makerKeep??[]).filter(k=>all.some(l=>l.key===k)), skip=f.makerSkip??[], {pool,ticket:t}=ticketFor(all,c,{kept,skip}), left=new Set(pool.map(l=>l.game)).size;
  const again=btn('Start Over','makerReset','','outline');
  if(!t){
    const n=c.legs==='Any'?2:Number(c.legs), few=c.games==='One Per Game'&&left<n;
    return wrap(empty(kept.length>n?`You kept ${kept.length} legs. Raise the leg count or let one go.`:few?`Only ${left} ${left===1?'game has':'games have'} legs that fit. Lower the leg count or allow the same game.`:`${c.legs==='Any'?'No ticket':n+' legs'} can’t reach that payout with these settings. Add legs or stats, or lower the payout.`)+tools(again));
  }
  if(typeof document!=='undefined'&&t.some(l=>!checked(l)))recheck(all,c,{kept,skip});
  const dec=product(t,'dec'), chance=product(t,'chance'), alone=product(t,'fair'), back=c.stake*(c.money==='Bonus Bet'?dec-1:dec), same=new Set(t.map(l=>l.game)).size<t.length, order=[...t].sort((a,b)=>b.chance-a.chance);
  return wrap(`<div class="maker-total"><span><small>Pays about</small><b>${dollars(back)}</b><small>${american(dec)} on ${dollars(c.stake)}</small></span><span><small>Chance to hit</small><b>${pct(chance,chance<.1?1:0)}</b><small>${pct(alone,alone<.1?1:0)} by the price alone</small></span><span><small>Legs</small><b>${t.length}</b><small>${new Set(t.map(l=>l.game)).size} games</small></span></div>
    <ul class="lean-list maker-legs">${order.map(l=>{const on=kept.includes(l.key);return `<li class="${l.side==='Over'?'up':'down'}"><span><strong>${esc(l.p.name)}</strong><small>${logo(l.p.team)} ${esc(l.p.team)} ${l.g.a===l.p.team?'at':'vs'} ${esc(l.p.opp)} · ${esc(et(l.g))} ET</small></span>
      <span class="lean-what"><b>${l.milestone!=null?l.milestone+'+':l.side+' '+l.line} ${esc(leanStats[l.k][0])}</b><small>${american(l.dec)} · ${pct(l.chance)}</small></span>${leanNote(l.p.id,leanStats[l.k][0],l.side)}<span class="lean-bet">${btn(on?'Kept':'Keep','makerKeep',l.key,on?'on':'outline')}${on?'':btn('Swap Leg','makerSwap',l.key,'outline')+btn('Remove Player','makerSwap',l.p.id,'outline')}</span></li>`;}).join('')}</ul>
    ${ticket(order.map(slip),{books:['Fanatics','DraftKings'],name:'parlay'})}
    ${tools(btn('Different Parlay','makerNew',JSON.stringify(order.filter(l=>!kept.includes(l.key)).map(l=>l.key)),'primary')+(kept.length||skip.length?again:''))}${copyTicket('GOING parlay',order.map(name))}
    <p class="tiny">These are the likeliest legs that reach your payout at Fanatics, out of ${pool.length.toLocaleString('en-US')} bets. GOING checks each leg against Fanatics’ price now and replaces any that are gone. The chance starts from the price and moves a little with GOING’s lean, which is not proven at Fanatics. By the price alone, ${alone*dec<1?'this parlay loses money on average':'it is close to even'}, like most parlays.${same?' Legs from the same game are priced together by the book, so it will pay something different, and their chances are not separate.':''}</p>`);
}
// Returns true when the page should be drawn again.
export function makerAction(act,v){
  const f=S.f, c=settings();
  if(act==='makerStat')f.makerStats=c.stats.includes(v)?c.stats.filter(k=>k!==v):[...c.stats,v];
  else if(act==='makerKeep')f.makerKeep=(f.makerKeep??[]).includes(v)?f.makerKeep.filter(k=>k!==v):[...f.makerKeep??[],v];
  else if(act==='makerSwap')f.makerSkip=[...f.makerSkip??[],v];
  else if(act==='makerNew')f.makerSkip=[...f.makerSkip??[],...JSON.parse(v)];
  else if(act==='makerReset'){f.makerKeep=[];f.makerSkip=[];}
  else return false;
  return true;
}
