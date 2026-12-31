import test from 'node:test';
import assert from 'node:assert/strict';
import {bestLegs,confirm,homeParlay,legChance,legName,legPool,needed,pickParlay,resultHTML,settings} from '../site/home-parlay.mjs';
import {collegeReserve,safeLegs} from '../scripts/safe-legs.mjs';

const now=Date.parse('2026-12-29T20:00:00Z'), tip='2026-12-30T00:30:00Z';
const raw=(game,player,american,fair,o={})=>({player,stat:'Points',side:'Over',line:9.5,game,tip,book:'Fanatics',american,fair,markets:1,...o});
const feeds=(nba,nfl=[],late=false)=>[{sport:'nba',late,legs:nba,rows:[]},{sport:'nfl',late:false,legs:nfl,rows:[]}];
const c=o=>settings({win:20,...o});

test('settings survive bad saved values, and to win means winnings for cash and bonus bets',()=>{
  const s=settings({stake:'x',win:-5,money:'Gold',sports:['curling'],legs:4});
  assert.deepEqual([s.stake,s.win,s.money,s.legs,s.sports],[10,1,'Cash','4',['nba','nfl','fbs']]);
  assert.equal(needed({stake:10,win:100}),11);
});
test('a better-than-fair price is only partly believed',()=>{
  assert.equal(legChance(.5,-150,2),.5);
  assert.ok(Math.abs(legChance(.6,100,1)-.55)<1e-9);assert.ok(Math.abs(legChance(.6,100,3)-(.5+.2/3))<1e-9);
});
test('the pool keeps to the book, day, sport and kind chosen, and never uses old prices',()=>{
  const list=feeds([raw('A@B','P',-200,.66),raw('C@D','Q',-200,.66,{book:'DraftKings'}),raw('E@F','R',-200,.66,{tip:'2026-12-31T20:00:00Z'})],[raw('G@H','H',-150,.6,{stat:'Moneyline',line:0,main:true})]);
  const who=o=>legPool({feeds:list},c(o),now).map(l=>l.player).join('');
  assert.equal(who({}),'PH');assert.equal(who({book:'DraftKings'}),'Q');assert.equal(who({when:'This Week'}),'PRH');
  assert.equal(who({bets:'Game Lines'}),'H');assert.equal(who({sports:['nba']}),'P');
  assert.equal(legPool({feeds:feeds([raw('A@B','P',-200,.66)],[],true)},c({}),now).length,0);
});
test('the solver agrees with trying every combination',()=>{
  let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let k=0;k<15;k++){
    const legs=Array.from({length:12},(_,i)=>{const chance=.45+.45*rnd();return {id:String(i),match:String(i%5),chance,dec:(.92+.06*rnd())/chance};}), need=3+5*rnd();
    let top=0, near=0;for(let m=1;m<4096;m++){const t=legs.filter((_,i)=>m>>i&1);if(new Set(t.map(l=>l.match)).size!==t.length)continue;const pays=t.reduce((v,l)=>v*l.dec,1), p=t.reduce((v,l)=>v*l.chance,1);if(pays>=need)top=Math.max(top,p);if(pays>=need*1.0243)near=Math.max(near,p);}
    const got=bestLegs(legs,need).filter(Boolean);
    for(const t of got){assert.ok(t.reduce((v,l)=>v*l.dec,1)>=need-1e-9);assert.equal(new Set(t.map(l=>l.match)).size,t.length);}
    const mine=Math.max(0,...got.map(t=>t.reduce((v,l)=>v*l.chance,1)));assert.ok(mine<=top+1e-9&&mine>=near-1e-9,mine+' '+near)   // the payout grid is .4% a leg;
  }
});
const games=['A@B','C@D','E@F','G@H','I@J'], pool=()=>legPool({feeds:feeds(games.flatMap((g,i)=>[raw(g,'P'+i,-200,.65),raw(g,'Q'+i,-300,.74)]))},c({}),now);
test('the number of legs, kept legs and swapped legs are respected',()=>{
  const a=pickParlay(pool(),c({legs:'4'})).pick;assert.equal(a.legs.length,4);
  const keep=pool().find(l=>l.player==='Q4').id;assert.ok(pickParlay(pool(),c({}),{keep:[keep]}).pick.legs.some(l=>l.id===keep));
  assert.ok(!pickParlay(pool(),c({}),{skip:[a.legs[0].id]}).pick.legs.some(l=>l.id===a.legs[0].id));
  assert.equal(pickParlay(pool(),c({win:100000})).pick,null);
});
test('every chosen price is read again: a leg that is gone is replaced, a worse price is used',async()=>{
  const asked=[], first=pickParlay(pool(),c({})).pick.legs[0];
  const r=await confirm(pool(),c({}),{},async list=>{asked.push(...list);return list.map(b=>b.player===first.player?{f:null,d:-200}:{f:b.player[0]==='P'?-205:-310,d:null});});
  assert.ok(r.checked&&!r.pick.legs.some(l=>l.player===first.player));assert.ok(r.pick.legs.every(l=>[-205,-310].includes(l.american)&&asked.some(b=>b.player===l.player)));
  assert.ok(r.pick.dec>=3);assert.equal((await confirm(pool(),c({}),{},async l=>l.map(()=>null))).checked,false);
});
test('the answer says the chance, the winnings and that nothing is proven',()=>{
  const cc=c({}), found={...pickParlay(pool(),cc),checked:true}, html=resultHTML({c:cc,found,pool:10,at:now},now);
  assert.match(html,/Chance to Hit/);assert.match(html,/back with your stake/);assert.match(html,/not proven|loses a little/);
  assert.match(resultHTML({c:c({money:'Bonus Bet'}),found,pool:10,at:now},now),/bonus bet itself is not returned/);
  assert.match(resultHTML({c:cc,found:null,pool:0,fresh:[],at:now},now),/No fresh Fanatics prices/);
  assert.match(homeParlay(),/Build My Parlay/);assert.equal(legName({player:'Texas@Wake Forest',stat:'Total',side:'Under',line:55.5,game:'Texas@Wake Forest',main:true}),'Texas @ Wake Forest Under 55.5 points');
});
test('safeLegs: a short list of tested bets with a fair chance, and nobody with an injury tag',()=>{
  const at=new Date(now-60000).toISOString(), m=(key,over,under,line=9.5)=>({key,description:'x',last_update:at,period:null,suspended_at:null,outcomes:[['Over',over],['Under',under]].map(([name,price])=>({name,description:'A Player',price,point:line,last_seen_at:at}))});
  const ev=b=>[{id:'1',home_team:'Toronto Raptors',away_team:'New York Knicks',commence_time:tip,live:false,is_outright:false,bookmakers:Object.entries(b).map(([key,x])=>({key,markets:[x]}))}];
  const good=ev({fanatics:m('player_points',-210,165),kalshi:m('player_points',-190,185)}), [r,...rest]=safeLegs('nba',good,{now});
  assert.equal(rest.length,0);assert.deepEqual([r.player,r.side,r.book,r.american,r.markets],['A Player','Over','Fanatics',-210,1]);assert.ok(r.fair>.63&&r.fair<.67);
  assert.equal(safeLegs('nba',good,{now,injuries:{'Toronto Raptors':[{name:'A Player',status:'Questionable'}]}}).length,0);
  assert.equal(safeLegs('nba',ev({fanatics:m('player_steals',-210,165),kalshi:m('player_steals',-190,185)}),{now}).length,0,'steals are not tested');
  assert.equal(safeLegs('nba',ev({fanatics:m('player_points',-210,165),pinnacle:m('player_points',-210,175)}),{now}).length,0,'Pinnacle alone is not enough');
  assert.equal(safeLegs('nba',ev({fanatics:m('player_points',-210,165,10),kalshi:m('player_points',-190,185,10)}),{now}).length,0,'a whole number can push');
});
test('the college request leaves the alerts and NBA Live all they need',()=>{
  const at=Date.parse('2026-12-31T20:42:00Z'), reset=Date.parse('2027-01-01T00:00:00Z');
  const alerts=120*(reset-at)/36e5;assert.ok(collegeReserve(at,reset)>=alerts&&collegeReserve(at,reset)<531);
});
