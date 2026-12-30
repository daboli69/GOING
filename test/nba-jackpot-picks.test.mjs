import test from 'node:test';
import assert from 'node:assert/strict';
import {anyHits,applyLive,bestTicket,checkPrices,follow,kalshiMiddle,live,missedLast,planFor,planNight,readLegs} from '../site/nba-jackpot-picks.mjs';
import {confirmed,isStrong,nbaJackpotAction,nbaJackpotPage,strongEv,waits} from '../site/nba-jackpot-page.mjs';
import {jackpotProps,nbaJackpotQuotes} from '../site/nba-jackpot-engine.mjs';
import {gradeSet} from '../scripts/nba-jackpot-freeze.mjs';
import {current as S} from '../site/ui.mjs';

const date='2026-12-30', day=n=>'2026-12-'+String(n).padStart(2,'0');
const leg=(i,o={})=>({key:'k'+i,game:'g'+i,player:'p'+i,name:'Player '+i,team:'T'+i,opp:'O',stat:'Points',side:'Over',line:9.5,milestone:10,price:180,provider:'Fanatics',date,priceChance:.33,outside:false,sit:.02,...o});
const ready=l=>({...l,decimal:1+l.price/100,chance:.34,plain:.33,hit:.35});

test('the likeliest ticket is found exactly, pays +2000 or longer, and takes one leg a game',()=>{
  let seed=7;const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let round=0;round<15;round++){
    const pool=Array.from({length:11},(_,i)=>({key:'x'+i,game:String(i%6),player:String(i),decimal:1.3+rand()*3.6,chance:0})).map(l=>({...l,chance:Math.min(.95,.93/l.decimal*(.9+.2*rand()))}));
    let top=0, near=0;
    for(let m=0;m<2**11;m++){
      const t=pool.filter((_,i)=>m>>i&1);
      if(t.length<3||t.length>6||new Set(t.map(l=>l.game)).size<t.length||t.reduce((a,l)=>a*l.decimal,1)<21)continue;
      const chance=t.reduce((a,l)=>a*l.chance,1);top=Math.max(top,chance);if(t.reduce((a,l)=>a*l.decimal,1)>=21.15)near=Math.max(near,chance);
    }
    const found=bestTicket(pool), chance=found?.reduce((a,l)=>a*l.chance,1)??0;
    if(found){assert.ok(found.reduce((a,l)=>a*l.decimal,1)>=21);assert.equal(new Set(found.map(l=>l.game)).size,found.length);}
    assert.ok(chance<=top+1e-12&&chance>=near-1e-12,`${chance} against ${top}`);
  }
});

test('five entries share no player, placed players stay out, and a short slate may share a game at longer odds',()=>{
  const pool=Array.from({length:16},(_,i)=>ready(leg(i,{game:'g'+i%5}))), plan=planNight(pool), players=plan.flatMap(t=>t.legs.map(l=>l.player));
  assert.equal(plan.length,5);assert.equal(new Set(players).size,players.length);
  assert.ok(plan.every(t=>t.decimal>=21&&t.legs.length===3&&!t.sameGame));
  assert.ok(Math.abs(anyHits(plan)-(1-plan.reduce((a,t)=>a*(1-t.chance),1)))<1e-12);
  const rest=planNight(pool,{entries:4,used:['p0','p1']});
  assert.ok(rest.flatMap(t=>t.legs).every(l=>!['p0','p1'].includes(l.player)));
  const one=planNight(Array.from({length:5},(_,i)=>ready(leg(i,{game:'only'}))),{entries:1});
  assert.ok(one[0].sameGame&&one[0].decimal>=23);assert.equal(one[0].legs.length,4);
});

const kalshi=(i,over,under)=>({player:{id:'p'+i},quote:{provider:'Kalshi',market:'Points',line:9.5,over,under}});
test('a leg is read from the middle of Kalshi, moved a little by the lean, and marked down when he may sit',()=>{
  const mid=kalshiMiddle([kalshi(1,150,-160),kalshi(2,100,-300)]);
  assert.ok(Math.abs(mid.get('p1|Points|9.5|Over')-(.4+1-160/260)/2)<1e-9);assert.equal(mid.has('p2|Points|9.5|Over'),false,'a wide market says nothing');
  const logs=Object.fromEntries([1,2,3,4].map(i=>['p'+i,[25,28].filter(d=>!(i===2&&d===28)).map(d=>['g',day(d),'T','O','home',30])]));
  assert.deepEqual([...missedLast(logs,date)],['p2']);
  const leans={curve:{pts:[-1.893,1.378]},days:{[date]:{players:[{id:'p1',s:{pts:[9,.2,2,9.5,['Minutes Due to Rise']]}}]}}};
  const rows=[1,2,3].map(i=>kalshi(i,180,-190)), read=(extra={})=>readLegs([1,2,3,4].map(i=>leg(i)),{rows,logs,date,...extra});
  const [a,b,c,d]=read({leans}), [plain]=read();
  assert.ok(a.hit>plain.hit&&a.hit-plain.hit<.05,'a lean moves the chance a little');assert.equal(a.plain,plain.plain);
  assert.ok(b.sit>3*c.sit&&b.missed,'he missed the last game');assert.equal(d.sit,.15,'Kalshi lists the others but not him');
  assert.ok(Math.abs(c.chance-c.hit*(1-c.sit))<1e-12);
  assert.equal(readLegs([leg(1),leg(2)],{date})[0].sit,.02,'no Kalshi prices at all say nothing about anyone');
});

test('every leg picked is checked at Fanatics: a gone leg is replaced and a new price is used',async()=>{
  const pool=Array.from({length:9},(_,i)=>ready(leg(i))), store=live.by;store.clear();
  const build=()=>planNight(applyLive(pool).map(l=>({...l,decimal:1+l.price/100})),{entries:1});
  const first=build()[0].legs.map(l=>l.player), asked=[];
  const changed=await checkPrices(build,{ask:async list=>list.map(b=>{asked.push(b.player);const i=b.player.split(' ')[1];return 'p'+i===first[0]?{f:null}:'p'+i===first[1]?{f:'+150'}:{f:'+180'};})});
  const after=build()[0];
  assert.ok(changed&&!after.legs.some(l=>l.player===first[0]));assert.ok(after.decimal>=21);
  assert.ok(after.legs.every(l=>live.by.has(l.key)));assert.equal(new Set(asked).size,asked.length,'each leg is asked for once');
  store.clear();assert.equal(await checkPrices(build,{ask:async list=>list.map(()=>null)}),false);assert.equal(live.failed,true);live.failed=false;
});

test('the page shows the entries first, lets a leg or player be removed, and keeps placed entries',t=>{
  const previous={day:S.day,route:S.route,f:S.f}, stored=new Map(), had=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
  t.after(()=>{Object.assign(S,previous);if(had)Object.defineProperty(globalThis,'localStorage',had);else delete globalThis.localStorage;});
  Object.assign(S,{day:date,route:{sport:'nba'},f:{}});
  const now=Date.parse(date+'T20:00Z'), results=[6,6,6,14,14,14,14,14,14,14];
  const row=i=>({date,player:{id:String(i),name:'Player '+i,team:'ATL',pos:'SG'},game:{id:'game'+i%5,iso:date+'T23:00Z',h:'ATL',status:'FUT'},stat:'Points',avg:11.6,opp:'BOS',spread:4,total:226,reads:[],type:'A',typeDeltas:[],
    out:false,absences:[],form:{season:results,last10:results,last5:results.slice(-5),venue:results,home:results,away:[]},quote:{provider:'Fanatics',line:9.5,over:180,under:-220,capturedAt:date+'T19:45Z'}});
  const rows=Array.from({length:18},(_,i)=>row(i)), page=(at=now)=>nbaJackpotPage({rows,alternates:[],logs:{},referenceRows:[]},at);
  live.by.clear();t.after(()=>live.by.clear());nbaJackpotAction('nbaJackpotWho','Everyone');assert.match(nbaJackpotPage({rows,alternates:[],logs:{},referenceRows:[]},now),/aria-pressed="true"[^>]*data-v="Everyone"/);
  const first=page();assert.match(first,/Checking that it still pays/);assert.doesNotMatch(first,/I Placed This/,'no entry is shown before its prices are checked');
  const pool=jackpotProps(rows,[],{},now,[],{relaxed:true,opportunity:S.opportunity,situations:S.nbaSituations,games:[]});for(const l of pool)live.by.set(l.key,{price:l.price,at:Date.now()});
  const html=page(), data=JSON.parse(/id="jackpot-entries">(.*?)<\/script>/.exec(html)[1]);
  assert.equal(data.version,4);assert.equal(data.entries.entries.length,5);assert.ok(data.entries.entries.every(e=>e.decimal>=21));
  assert.ok(html.indexOf('Entry 1')<html.indexOf('How GOING Picks These'));
  assert.match(html,/Can Wait/);assert.doesNotMatch(html,/Strong Entry:/);
  const target=data.entries.entries[0].legs[0];
  nbaJackpotAction('nbaJackpotBlockPlayer',JSON.stringify([target.player,target.name]));
  const entriesOf=h=>JSON.parse(/id="jackpot-entries">(.*?)<\/script>/.exec(h)[1]).entries.entries.flatMap(e=>e.legs.map(l=>l.player));
  assert.ok(!entriesOf(page()).includes(target.player));assert.match(page(),/Clear all blocks/);
  nbaJackpotAction('nbaJackpotClear','');
  const save=JSON.parse(/data-act="nbaJackpotPlaced"[^>]*data-v="([^"]*)"/.exec(page())[1].replaceAll('&quot;','"').replaceAll('&#39;',"'"));
  nbaJackpotAction('nbaJackpotPlaced',JSON.stringify(save));S.f={};
  const after=page();
  assert.match(after,/Placed/);assert.equal(entriesOf(after).length/save.legs.length,4);assert.ok(save.legs.every(l=>!entriesOf(after).includes(l.player)));
  nbaJackpotAction('nbaJackpotUnplace','0');assert.doesNotMatch(page(),/Not Placed/);
  assert.match(page(now+91*60000),/No current Fanatics prices/);
  assert.deepEqual(nbaJackpotQuotes(null,[],date),[]);
});

test('an entry waits when somebody on it is likelier to sit',()=>{
  assert.equal(waits({legs:[{},{}]}).length,0);assert.equal(waits({legs:[{b2b:true},{missed:true},{noMarket:true},{}]}).length,3);
});

test('a night still being played is neither hit nor missed',()=>{
  const set=won=>gradeSet({entries:won.map(()=>({legs:[]})),anyBook:.1},new Map(),new Map());
  assert.equal(set([1]).anyHit,true);
  const l={game:'1',player:'2',stat:'Points',side:'Over',line:4.5,bookChance:.5};
  assert.equal(gradeSet({entries:[{legs:[l]}]},new Map(),new Map()).anyHit,null);
  assert.equal(gradeSet({entries:[{legs:[l]}]},new Map(),new Map([['1|2|Points',3]])).anyHit,false);
});

test('an entry is shown only at a checked +2000, and follows a price the slip has read',()=>{
  const l=ready(leg(1)), at=Date.now(), t=(decimal,more={})=>({legs:[l],decimal,...more}), look=x=>({price:x.price,at});
  assert.ok(confirmed(t(21),look));assert.ok(!confirmed(t(20.9),look),'+1990 is not enough');
  assert.ok(!confirmed(t(30),()=>null),'not checked');assert.ok(!confirmed(t(30),()=>({price:l.price-10,at})),'the price moved');assert.ok(!confirmed(t(30,{sameGame:true}),look));
  live.by.clear();
  assert.equal(follow(l,()=>({at,now:{f:l.price}})),false);assert.equal(follow(l,()=>({at:at+1,now:{f:120}})),true);assert.equal(live.by.get(l.key).price,120);
  assert.equal(follow(l,()=>({at,now:{f:300}})),false,'an older answer is ignored');assert.equal(follow(l,()=>({at:at+2,now:null})),true);assert.equal(live.by.get(l.key).price,null);
  live.by.clear();
});

test('Stars uses star Overs with the signals first, and regulars only when stars run out',()=>{
  const star=(i,o={})=>({...ready(leg(i)),stud:true,lean:.05,...o}), minutes=()=>34;
  const pool=[...Array.from({length:18},(_,i)=>star(i,{game:'g'+i%6})),...Array.from({length:18},(_,i)=>({...ready(leg(i+20)),game:'g'+i%6,stud:false,lean:0,chance:.5}))];
  const five=planFor('Stars',pool,{minutes});assert.equal(five.length,5);assert.ok(five.every(t=>t.decimal>=21&&t.legs.every(l=>l.stud)));
  assert.ok(planFor('Everyone',pool,{minutes})[0].legs.every(l=>!l.stud),'everyone takes the likelier legs');
  const few=planFor('Stars',pool.filter((l,i)=>i<6||i>=18),{minutes});assert.equal(few.length,5);assert.ok(few.slice(0,2).every(t=>t.legs.every(l=>l.stud)));assert.ok(few.slice(2).flatMap(t=>t.legs).some(l=>!l.stud));
  const players=few.flatMap(t=>t.legs.map(l=>l.player));assert.equal(new Set(players).size,players.length);
  assert.equal(planFor('Regulars',pool,{minutes:()=>20}).length,0);
  const down=pool.map((l,i)=>i<3?{...l,lean:-.1,chance:.6}:l);assert.ok(planFor('Stars',down,{minutes,entries:1})[0].legs.every(l=>l.lean>0));
});

test('a strong entry and a Strong +EV leg are told apart from the usual ones',()=>{
  assert.ok(isStrong({chance:.055})&&!isStrong({chance:.054}));
  const now=Date.now(), l={name:'Jimmy Butler III',stat:'Points',side:'Over',line:19.5}, row={agree:true,book:'Fanatics',player:'Jimmy Butler',stat:'Points',side:'Over',line:19.5,checked:new Date(now).toISOString()};
  assert.ok(strongEv(l,[row],now));
  for(const bad of [{agree:false},{book:'DraftKings'},{line:20.5},{side:'Under'},{checked:new Date(now-20*60000).toISOString()}])assert.ok(!strongEv(l,[{...row,...bad}],now));
});
