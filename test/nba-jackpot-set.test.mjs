import test from 'node:test';
import assert from 'node:assert/strict';
import {SET,Legs,bestSet,isBehind,planTogether,setChance} from '../site/nba-jackpot-set.mjs';
import {behindBox,entriesBox} from '../site/nba-jackpot-page.mjs';

const leg=(player,game,stat,side,line,price,hit,more={})=>({key:[player,stat,line,side].join('|'),player:String(player),name:'Player '+player,team:'AAA',opp:'BBB',game:String(game),stat,side,line,price,decimal:price>0?1+price/100:1-100/price,hit,plain:hit,sit:0,chance:hit,kalshi:hit,...more});
// Twelve games, each with a fair favorite and a fair even bet, all a little short.
const board=()=>Array.from({length:12},(_,g)=>[leg(g*2+1,g,'Points','Over',14.5,-110,.5),leg(g*2+2,g,'Rebounds','Over',5.5,120,.43),leg(g*2+2,g,'Rebounds','Under',5.5,-150,.56)]).flat();
const minutes=()=>33;

test('the chance that one entry wins counts shared, opposite and linked legs exactly',()=>{
  const a=leg(1,1,'Points','Over',14.5,100,.5), b=leg(2,2,'Points','Over',14.5,100,.5), under=leg(1,1,'Points','Under',14.5,100,.5), threes=leg(1,1,'Threes','Over',2.5,100,.5), p=.5*(1-SET.sit);
  const near=(x,y,d=1e-9)=>assert.ok(Math.abs(x-y)<d,x+' is not '+y);
  near(setChance([[a],[b]]),2*p-p*p);
  near(setChance([[a],[under]]),2*p);                       // never both
  near(setChance([[a,b],[a,b]]),p*p);                       // the same entry twice is one entry
  const both=new Legs([a,threes]).chance([0,1]);
  assert.ok(both>.33*(1-SET.sit)&&both<.4,'points and threes of one player win together more often than apart: '+both);
});
test('without a price far behind, the entries stay separate',()=>{
  assert.equal(board().some(isBehind),false);
  assert.equal(planTogether('Everyone',board(),{minutes}),null);
});
test('a price far behind goes on the entries, and every entry still pays +2000 with one leg a game',()=>{
  const slow=leg(99,20,'Assists','Over',1.5,150,.8), legs=[...board(),slow], plan=planTogether('Everyone',legs,{minutes});
  assert.equal(plan.behind[0].leg.player,'99');assert.ok(plan.behind[0].on>=4);assert.equal(plan.tickets.length,5);assert.ok(plan.gain>=SET.gain);
  for(const t of plan.tickets){assert.ok(t.decimal>=21-1e-6);assert.ok(t.legs.length>=3&&t.legs.length<=6);assert.equal(new Set(t.legs.map(l=>l.game)).size,t.legs.length);}
  assert.ok(Math.abs(plan.chance-setChance(plan.tickets.map(t=>t.legs)))<1e-9);
  // No market beside Fanatics' own price, or a Fanatics price that just got longer: not trusted.
  assert.equal(planTogether('Everyone',[...board(),{...slow,kalshi:null}],{minutes}),null);
  assert.equal(planTogether('Everyone',[...board(),{...slow,saved:-200}],{minutes}),null);
  assert.ok(planTogether('Everyone',[...board(),{...slow,saved:150}],{minutes}));
  assert.equal(planTogether('Regulars',legs,{minutes:id=>id==='99'?12:33}),null,'a low-minute player is not used for Regulars');
  // With entries already bet, only the ones left are built, and the bet ones count.
  const two=planTogether('Everyone',legs,{minutes,entries:3,fixed:plan.tickets.slice(0,2).map(t=>t.legs),used:[]});
  if(two)assert.equal(two.tickets.length,3);
  const html=behindBox(plan)+entriesBox(plan.tickets,[],Date.now(),plan);
  assert.match(html,/Far Behind/);assert.match(html,/Player 99 Over 1\.5 Assists/);assert.doesNotMatch(html,/no shared players/);
});
test('the search never returns less than the entries it starts from',()=>{
  const legs=[...board(),leg(99,20,'Assists','Over',1.5,150,.8)], base=[[legs[0],legs[3],legs[6],legs[9],legs[12]]], set=bestSet(legs,base);
  assert.equal(set.length,5);assert.ok(setChance(set)>=setChance(base)-1e-9);
});
