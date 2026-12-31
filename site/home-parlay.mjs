// Build My Parlay, on the homepage: how much you bet, how much you want to win, cash or bonus bet. GOING picks the legs most likely to all hit
// that still pay it, from NBA and NFL props and NBA, NFL and college game lines together. The legs come with each site
// update (scripts/safe-legs.mjs): Fanatics and DraftKings prices with the fair chance at Kalshi, Novig and Pinnacle beside each.
import {pricesFor,ticket} from './bet-slip.mjs';
import {betName} from './book-lag-names.mjs';
import {badge,box,btn,copyTicket,dataURL,dateAdd,dateKey,empty,esc,gameName,get,local,logo,pct,store,tools} from './ui.mjs';
import {nbaName} from './nba-names.mjs';
import {readSnapshot} from './pro-refresh.mjs';

const feed='https://live.goingplaybook.com/ev/', oldAfter=60*60000, KEY='home-parlay';
const start={stake:10,win:100,money:'Cash',book:'Fanatics',when:'Today',legs:'Best',bets:'Everything',sports:['nba','nfl','fbs']};
const choices={money:['Cash','Bonus Bet'],book:['Fanatics','DraftKings'],when:['Today','Next 3 Days','This Week'],legs:['Best','2','3','4','5','6','7','8'],bets:['Everything','Player Props','Game Lines']};
const names={nba:'NBA',nfl:'NFL',fbs:'College'}, days={Today:0,'Next 3 Days':2,'This Week':6};
const number=(v,lo,hi,other)=>{const n=Number(v);return Number.isFinite(n)&&v!==''&&v!=null?Math.min(hi,Math.max(lo,n)):other;};
export function settings(saved=local(KEY,{})){
  const s={...start,...(saved&&typeof saved==='object'?saved:{})}, sports=Array.isArray(s.sports)?s.sports.filter(k=>names[k]):[];
  for(const [k,list] of Object.entries(choices))if(!list.includes(String(s[k])))s[k]=start[k];
  return {...s,legs:String(s.legs),stake:number(s.stake,1,10000,start.stake),win:number(s.win,1,1000000,start.win),sports:sports.length?sports:[...start.sports]};
}
const decimal=a=>a>0?1+a/100:1+100/-a, implied=a=>1/decimal(a), american=d=>{const n=d>=2?Math.round((d-1)*100):Math.round(-100/(d-1));return (n>0?'+':'−')+Math.abs(n);};
const dollars=n=>'$'+n.toLocaleString('en-US',{maximumFractionDigits:n<100&&n%1?2:0,minimumFractionDigits:n<100&&n%1?2:0}), product=(t,k)=>t.reduce((v,l)=>v*l[k],1);
// "Win" is the winnings for both kinds of stake. A cash bet also returns the stake.
export const needed=c=>1+c.win/c.stake;
// A price that looks better than fair is partly an old price or luck in the comparison, so only part of the gap is counted: two thirds when two
// or three sharp markets back it, half when it is one.
export const legChance=(fair,price,markets)=>{const need=implied(price);return fair>need?need+(fair-need)*(markets>1?2/3:.5):fair;};
const statKey={Points:'pts',Rebounds:'reb',Assists:'ast',Threes:'tpm','Pts+Reb+Ast':'pra',Steals:'stl',Blocks:'blk'};
const same=(a,b)=>nbaName(a.player)===nbaName(b.player)&&a.stat===b.stat&&a.side===b.side&&a.line===b.line&&a.book===b.book;

// Every leg that fits the settings. `leans` is GOING's prop lean file with the maker's tested nudge (`nudge`), `lag` the open Book Lag picks.
export function legPool({feeds,leans=null,lag=[],nudge=null},c,now=Date.now()){
  const last=dateAdd(dateKey(new Date(now)),days[c.when]), out=new Map();
  for(const x of feeds){
    if(x.late||!c.sports.includes(x.sport))continue;
    for(const r of x.legs??[]){
      const day=dateKey(new Date(r.tip));
      if(r.book!==c.book||Date.parse(r.tip)-now<10*60000||day>last||c.bets!=='Everything'&&(c.bets==='Game Lines')!==!!r.main)continue;
      const base=legChance(r.fair,r.american,r.markets), signs=[];
      let chance=base;
      if((x.rows??[]).some(e=>e.agree&&same(e,r)))signs.push('Strong +EV');
      if(lag.some(b=>same(b,r)))signs.push('Book Lag Pick');
      const own=x.sport==='nba'&&nudge?nudge(leans,r,day):null;
      if(own){chance=own.chance(base);if(own.agrees)signs.push('Prop Lean Agrees');}
      if(r.markets>1)signs.push(r.markets+' Sharp Markets');
      const id=[x.sport,r.game,r.tip,r.player,r.stat,r.side,r.line].join('|');
      const leg={...r,id,sport:x.sport,who:r.main?id:x.sport+'|'+nbaName(r.player),match:[x.sport,r.game,r.tip].join('|'),chance,dec:decimal(r.american),signs};
      if(!out.has(id)||out.get(id).dec<leg.dec)out.set(id,leg);
    }
  }
  return [...out.values()];
}
// The legs most likely to all hit that pay at least `need`, one from each game. Exact, on a fine grid of payouts. Returns the best for every
// number of legs up to `most`: [null, best single, best pair, ...].
export function bestLegs(pool,need,{most=8,keep=[],step=.004}={}){
  const fixed=pool.filter(l=>keep.includes(l.id)), taken=new Set(fixed.map(l=>l.match)), goal=Math.max(0,Math.log(need)-fixed.reduce((s,l)=>s+Math.log(l.dec),0));
  const cap=Math.ceil(goal/step-1e-9), games=new Map();
  for(const l of pool)if(!taken.has(l.match))(games.get(l.match)??games.set(l.match,[]).get(l.match)).push({l,w:Math.floor(Math.log(l.dec)/step+1e-9),v:Math.log(l.chance)});
  const room=most-fixed.length, at=(n,w)=>n*(cap+1)+w;if(room<0)return [];
  const added=[null], from=[0];let best=new Float64Array((room+1)*(cap+1)).fill(-Infinity), trail=new Int32Array(best.length);best[0]=0;
  for(const list of games.values()){
    const short=[];let top=-Infinity;for(const x of list.sort((a,b)=>b.w-a.w||b.v-a.v))if(x.v>top){short.push(x);top=x.v;}
    const next=best.slice(), path=trail.slice();
    for(let n=0;n<room;n++)for(let w=0;w<=cap;w++){
      const have=best[at(n,w)];if(have===-Infinity)continue;
      for(const x of short){const i=at(n+1,Math.min(cap,w+x.w));if(have+x.v>next[i]){next[i]=have+x.v;path[i]=added.push(x.l)-1;from.push(trail[at(n,w)]);}}
    }
    best=next;trail=path;
  }
  const out=[];
  for(let n=0;n<=room;n++){
    if(best[at(n,cap)]===-Infinity||!(n+fixed.length))continue;
    const legs=[...fixed];for(let x=trail[at(n,cap)];x;x=from[x])legs.push(added[x]);
    out[n+fixed.length]=legs;
  }
  return out;
}
// Legs that are likely on their own come first: the highest floor whose parlay keeps at least `worth` of the best chance there is.
export const floors=[.7,.65,.6,.55,0], worth=.93;
export function pickParlay(pool,c,{keep=[],skip=[]}={}){
  const open=pool.filter(l=>!skip.includes(l.id)&&!skip.includes(l.who)), kept=keep.filter(id=>open.some(l=>l.id===id));
  const of=t=>t&&{legs:t,chance:product(t,'chance'),dec:product(t,'dec')}, all=bestLegs(open,needed(c),{keep:kept});
  const top=t=>(c.legs==='Best'?[2,3,4,5,6,7,8]:[Number(c.legs)]).map(n=>of(t[n])).filter(Boolean).sort((a,b)=>b.chance-a.chance)[0]??null, best=top(all);
  let pick=best;
  if(best)for(const floor of floors){const t=floor?top(bestLegs(open.filter(l=>l.chance>=floor||kept.includes(l.id)),needed(c),{keep:kept})):best;if(t&&t.chance>=worth*best.chance){pick=t;break;}}
  return {pick,single:kept.length?null:of(all[1])??null,games:new Set(open.map(l=>l.match)).size,open:open.length,kept};
}

const slip=l=>({sport:l.sport,player:l.player,market:l.stat,side:l.side,...(l.milestone!=null?{milestone:l.milestone}:{line:l.line}),tip:l.tip,game:l.game,label:legName(l)});
export const legName=l=>l.milestone!=null?`${l.player} ${l.milestone}+ ${l.stat}`:betName({player:l.main?l.player.replace('@',' @ '):l.player,market:l.stat,side:l.side,line:l.line,matchup:l.game});
// The list can be half an hour old, and lines move: every leg picked is read again at the book. One that is gone is replaced and a new
// price is used, until the whole parlay is on current prices. The chance never goes up because the book moved.
export async function confirm(pool,c,opts,ask=pricesFor){
  const seen=new Map(), side=c.book==='Fanatics'?'f':'d';
  for(let round=0;;round++){
    const now=pool.flatMap(l=>{const p=seen.get(l.id);return p===undefined||p===l.american?[l]:p===null?[]:[{...l,american:p,dec:decimal(p),chance:Math.min(l.chance,l.chance*implied(p)/implied(l.american))}];});
    const found=pickParlay(now,c,opts), open=(found.pick?.legs??[]).filter(l=>l.sport!=='fbs'&&!seen.has(l.id));   // college prices cannot be read one at a time
    if(!open.length||round>=12)return {...found,checked:!open.length&&found.pick?.legs.every(l=>l.sport==='fbs'||seen.get(l.id)!==undefined)};
    const got=await ask(open.map(slip));
    if(!got.some(Boolean))return {...found,checked:false};
    open.forEach((l,i)=>{const p=Number(got[i]?.[side]);seen.set(l.id,Math.abs(p)>=100?p:null);});
  }
}

let data=null, view={state:'idle'}, keep=[], skip=[], turn=0;
async function load(){
  if(data&&Date.now()-data.at<60000)return data;
  const [file,strong,best,leans,tools]=await Promise.all([readSnapshot('safe-legs.json',15000),
    Promise.all(Object.keys(names).map(sport=>fetch(feed+sport,{signal:AbortSignal.timeout(4000)}).then(r=>r.ok?r.json():null).catch(()=>null))),   // for the Strong +EV marks only
    get(dataURL('best-bets.json'),null),get(dataURL('tracker/nba-stat-leans.json'),null),Promise.all([import('./nba-prop-leans.mjs'),import('./nba-parlay-maker.mjs')]).catch(()=>null)]);
  if(!file)throw new Error('no prices');
  const list=Object.keys(names).map((sport,i)=>({sport,legs:file[sport]?.legs??[],late:!(Date.now()-Date.parse(file[sport]?.updated)<oldAfter),
    rows:Date.now()-Date.parse(strong[i]?.updated)<15*60000?strong[i].rows:[]}));
  const lag=(best?.tierB??[]).filter(x=>x.kind==='Book Lag'&&x.bet).map(x=>({...x.bet,stat:x.bet.market,book:x.book}));
  // GOING's own chance moves a leg by 3 in 100 at most, the size that held up on 90,243 graded Overs (research/stat-leans).
  const nudge=tools&&leans?(file,r,day)=>{
    const [L,M]=tools, k=statKey[r.stat], p=k&&L.leanDay(file,day)?.players.find(p=>nbaName(p.name)===nbaName(r.player)), x=p?.s?.[k]&&L.read(p.s[k]);
    const over=x&&L.chanceOver(file,k,x.mean,r.line);if(over==null)return null;
    return {chance:base=>Math.min(.985,Math.max(.01,M.legChance(base,r.side==='Over'?over:1-over))),agrees:!!x.lean&&(x.lean>0)===(r.side==='Over')};
  }:null;
  return data={at:Date.now(),feeds:list,leans,lag,nudge};
}
const redraw=()=>{const el=document.getElementById('build-parlay');if(el)el.outerHTML=homeParlay();};
async function build(){
  const mine=++turn, c=settings();
  view={state:'busy'};redraw();
  try{
    const d=await load(), pool=legPool(d,c);
    const found=pool.length?await confirm(pool,c,{keep,skip}):null;
    if(mine!==turn)return;
    view={state:'done',c,found,pool:pool.length,fresh:d.feeds.filter(x=>c.sports.includes(x.sport)&&!x.late&&x.legs?.length).map(x=>x.sport),at:Date.now()};
  }catch(e){console.error(e);if(mine!==turn)return;view={state:'failed'};}
  redraw();
}
export function homeParlayAction(act,v){
  const c=settings();
  if(act==='safeSet'){const [k,x]=v.split(':');store(KEY,{...c,[k]:x});if(k==='book'){keep=[];skip=[];}}
  else if(act==='safeSport'){const sports=c.sports.includes(v)?c.sports.filter(s=>s!==v):[...c.sports,v];store(KEY,{...c,sports:sports.length?sports:c.sports});}
  else if(act==='safeKeep')keep=keep.includes(v)?keep.filter(x=>x!==v):[...keep,v];
  else if(act==='safeSwap'){skip=[...skip,v];keep=keep.filter(x=>x!==v);}
  else if(act==='safeNew')skip=[...skip,...JSON.parse(v)];
  else if(act==='safeReset'){keep=[];skip=[];}
  // Before the first parlay, a choice only changes the form. After it, the parlay follows.
  if(act==='safeBuild'||view.state!=='idle')void build();else redraw();
}
export function homeParlayField(k,v){
  const name={safeStake:'stake',safeWin:'win',safeWhen:'when',safeLegs:'legs',safeBets:'bets'}[k];if(!name)return false;
  store(KEY,settings({...settings(),[name]:v}));
  if(view.state!=='idle')void build();else redraw();
  return true;
}

const clock=(iso,o)=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',...o});
export function resultHTML({c,found,pool,fresh=[],at},now=Date.now()){
  const again=btn('Start Over','safeReset','','outline'), {pick,single,games=0,kept=[]}=found??{};
  if(!pick){
    const n=c.legs==='Best'?2:Number(c.legs);
    const why=!pool?(!fresh.length?`No fresh ${esc(c.book)} prices for ${esc(c.sports.map(s=>names[s]).join(' or '))} right now. They come back with the next update, usually within 20 minutes.`:`No bet at ${esc(c.book)} fits these choices. Try more days or another sport.`):
      games<n?`Only ${games} ${games===1?'game has':'games have'} bets that fit, and each leg comes from a different game. Try more days, another sport or fewer legs.`:
      `No ${c.legs==='Best'?'parlay of up to 8 legs':n+' legs'} can win ${dollars(c.win)} from ${dollars(c.stake)} with these choices. Try more days${c.legs==='Best'?'':', more legs'} or a smaller win.`;
    return empty(why)+tools(again);
  }
  const {legs,chance,dec}=pick, wins=c.stake*(dec-1), even=1/dec, order=[...legs].sort((a,b)=>b.chance-a.chance), college=legs.some(l=>l.sport==='fbs');
  const every=chance>=.995?'':`about 1 in ${(1/chance)<10?(1/chance).toFixed(1):Math.round(1/chance)}`;
  const row=l=>{const on=kept.includes(l.id), day=dateKey(new Date(l.tip))===dateKey(new Date(now))?'':clock(l.tip,{weekday:'short',hour:undefined,minute:undefined})+' ';
    return `<li><span><strong>${esc(legName(l))}</strong><small>${l.team&&l.sport!=='fbs'?logo(l.team,l.sport)+' ':''}${esc(names[l.sport]+' · '+gameName(l.game,l.sport)+' · '+day+clock(l.tip))} ET</small></span>
      <span class="lean-what"><b>${pct(l.chance)}</b><small>${american(l.dec)}</small></span>${l.signs.length?`<span class="safe-signs">${l.signs.map(s=>badge(esc(s),/Strong|Lag|Lean/.test(s)?'g':'')).join(' ')}</span>`:''}
      <span class="lean-bet">${btn(on?'Kept':'Keep','safeKeep',l.id,on?'on':'outline')}${on?'':btn('Swap Leg','safeSwap',l.id,'outline')+(l.main?'':btn('Remove Player','safeSwap',l.who,'outline'))}</span></li>`;};
  return `<div class="maker-total"><span><small>Chance to Hit</small><b>${pct(chance,chance<.1?1:0)}</b><small>${every}</small></span><span><small>You Win</small><b>${dollars(wins)}</b><small>${c.money==='Cash'?dollars(wins+c.stake)+' back with your stake':'the bonus bet itself is not returned'}</small></span><span><small>Legs</small><b>${legs.length}</b><small>${american(dec)} at ${esc(c.book)}</small></span></div>`+
    `<ul class="lean-list maker-legs safe-legs">${order.map(row).join('')}</ul>`+
    ticket(order.filter(l=>l.sport!=='fbs').map(slip),{books:[c.book],name:college?'part of the parlay':'parlay'})+
    (college?'<p class="tiny">College legs do not open on the slip by themselves. Add them at your book and check the price there.</p>':'')+
    tools(btn('Different Parlay','safeNew',JSON.stringify(order.filter(l=>!kept.includes(l.id)).map(l=>l.id)),'primary')+(kept.length||skip.length?again:''))+copyTicket('GOING parlay, '+c.book+' '+american(dec),order.map(l=>legName(l)+', '+american(l.dec)))+
    (single&&single.chance>chance+.002?`<p class="safe-single"><strong>One bet can do this too.</strong> ${esc(legName(single.legs[0]))} at ${american(single.dec)} wins ${dollars(c.stake*(single.dec-1))} and has a ${pct(single.chance,1)} chance, better than this parlay.</p>`:'')+
    `<p class="tiny">${found.checked?`Prices read again at ${esc(c.book)} at ${esc(clock(at))} ET${college?', except the college legs':''}.`:'<strong>These prices could not be read again just now, so check each one at your book.</strong>'} GOING chose from ${pool.toLocaleString('en-US')} bets, one leg a game, for the best chance that still wins ${dollars(c.win)}. It picks legs that are likely on their own when that costs almost nothing. It breaks even if it hits ${pct(even,1)} of the time. ${chance<even?'GOING puts it below that, so like most parlays it loses a little on average.':'GOING puts it above that, but the difference is not proven.'}</p>`;
}
export function homeParlay(){
  const c=settings(), pick=(label,k)=>`<label class="field">${label} <select data-field="safe${k[0].toUpperCase()+k.slice(1)}">${choices[k].map(o=>`<option value="${esc(o)}" ${c[k]===o?'selected':''}>${esc(k==='legs'&&o==='Best'?'Safest Number':o)}</option>`).join('')}</select></label>`;
  const money=(label,k,v)=>`<label class="field">${label} <input type="number" inputmode="decimal" min="1" step="any" data-field="${k}" value="${esc(v)}"></label>`;
  const row=(k,list)=>list.map(o=>btn(o,'safeSet',k+':'+o,c[k]===o?'on':'')).join('');
  const busy=view.state==='busy';
  return `<div id="build-parlay" aria-busy="${busy}">`+box('Build My Parlay',
    `<p class="subtle">Say what you bet and what you want to win. GOING finds the legs most likely to all hit, from every sport together.</p>
    <div class="maker-form">${money('Bet $','safeStake',c.stake)}${money('To Win $','safeWin',c.win)}${pick('Games','when')}${pick('Legs','legs')}${pick('Bets','bets')}</div>`+
    tools(row('money',choices.money)+row('book',choices.book),'safe-row')+tools(Object.entries(names).map(([k,n])=>btn(n,'safeSport',k,c.sports.includes(k)?'on':'')).join(''),'safe-row')+
    (view.state==='idle'||view.state==='failed'?`<button type="button" class="pill primary safe-go" data-act="safeBuild" data-v="">Build My Parlay</button>`:'')+
    (busy?'<p class="live-status" role="status">Finding the safest legs and checking them at the book…</p>':view.state==='failed'?empty('The prices could not be loaded. Try again in a moment.'):view.state==='done'?resultHTML(view):''),
    'The chance of each leg comes from the prices at Kalshi, Novig and Pinnacle, the most accurate source GOING has tested. Over 135,000 graded NBA legs, Kalshi’s price was right to within about 1 in 100. When a price looks better than fair, only part of that is counted. For NBA props, GOING’s own lean can move it by up to 3 in 100. Strong +EV and Book Lag picks are marked. One leg a game, because legs from the same game are priced together.','maker home-parlay')+'</div>';
}
