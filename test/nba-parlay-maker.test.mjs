import test from 'node:test';
import assert from 'node:assert/strict';
import {applyNow,checkNow,legChance,makerAction,makerBox,makerPool,needed,settings,solve} from '../site/nba-parlay-maker.mjs';
import {current} from '../site/ui.mjs';

const leg=(p,game,price,chance)=>({key:p+price,p:{id:p,name:p},game,price,dec:price>0?1+price/100:1+100/-price,chance});
const total=t=>t.reduce((v,l)=>v*l.dec,1);
test('the ticket has the legs asked for, reaches the payout, and no other set is likelier',()=>{
  const pool=[];for(let g=0;g<5;g++)for(let k=0;k<4;k++){const a=[-300,-120,130,260][k];pool.push(leg('p'+g+k,'g'+g,a,(a>0?100/(a+100):-a/(100-a))*(.9+.013*((g*7+k*5)%9))));}
  let best=0;const walk=(i,t)=>{if(t.length===3){if(total(t)>=8)best=Math.max(best,t.reduce((v,l)=>v*l.chance,1));return;}for(let j=i;j<pool.length;j++)if(!t.some(l=>l.game===pool[j].game))walk(j+1,[...t,pool[j]]);};walk(0,[]);
  const t=solve(pool,{n:3,need:8});assert.equal(t.length,3);assert.ok(total(t)>=8);assert.equal(new Set(t.map(l=>l.game)).size,3);
  assert.ok(t.reduce((v,l)=>v*l.chance,1)>=.97*best);
  assert.equal(solve(pool,{n:6,need:2}),null);assert.equal(solve(pool,{n:2,need:1000}),null);
  const kept=solve(pool,{n:3,need:8,kept:[pool[0]]});assert.ok(kept.includes(pool[0]));assert.ok(total(kept)>=8);
});
test('payout, bonus bets and odd input',()=>{
  assert.equal(needed({stake:10,pays:100,money:'Cash'}),10);assert.equal(needed({stake:10,pays:100,money:'Bonus Bet'}),11);
  const c=settings({makerStake:'x',makerPays:'250',makerLegs:'99',makerStats:['pts']},{});assert.deepEqual([c.stake,c.pays,c.legs,c.stats],[10,250,'4',['pts']]);
  assert.ok(Math.abs(legChance(.5,.9)-.53)<1e-9);assert.equal(legChance(.5,null),.5);
});
test('the box draws a ticket from Fanatics prices, skips started games, and its buttons work',()=>{
  const now=Date.now(), iso=new Date(now+36e5).toISOString(), date='2026-12-29', games=['1','2','3'].map(id=>({id,a:'A'+id,h:'H'+id,iso})), player=id=>({id:'p'+id,name:'Player '+id,team:'A'+id,opp:'H'+id,game:id,s:{pts:[20,.2,1,19.5,['Regulars Out']]}});
  const file={days:{[date]:{players:['1','2','3'].map(player)}},curve:{pts:[-1.893,1.378]}}, board={through:date,props:['1','2','3'].flatMap(id=>[{game:id,player:'Player '+id,market:'points',line:19.5,kind:'over_under',prices:{Over:-110,Under:-120},checked:new Date(now).toISOString()},{game:id,player:'Player '+id,market:'points',line:25,kind:'milestone',prices:{Yes:250},checked:new Date(now).toISOString()}])};
  Object.assign(current,{day:date,games,route:{sport:'nba',id:'nba-parlays',path:'up/suggested-parlays.html'},propLeans:file,f:{makerLegs:'3',makerPays:'60',makerStake:'10'}});
  const pool=makerPool({file,board,games,date});assert.equal(pool.length,9);
  for(const l of pool.filter(l=>l.price===-110)){assert.ok(Math.abs(l.dec-21/11)<1e-12);assert.ok(Math.abs(l.fair-(11/21)/(11/21+6/11))<1e-12);}assert.ok(pool.some(l=>l.price===-110));
  assert.equal(makerPool({file,board,games:games.map(g=>({...g,iso:new Date(now-1).toISOString()})),date}).length,0);
  let html=makerBox({file,board,games,date});assert.match(html,/Chance to hit/);assert.equal((html.match(/data-act="makerKeep"/g)||[]).length,3);assert.ok(!/undefined|NaN|\[object/.test(html));
  assert.ok(makerAction('makerSwap','p1'));html=makerBox({file,board,games,date});assert.match(html,/Only 2 games have/);assert.ok(makerAction('makerReset',''));assert.ok(makerAction('makerStat','pts'));
  current.f.makerPays='99999';assert.match(makerBox({file,board,games,date}),/reach that payout|Choose|legs that fit/);assert.equal(makerAction('other',''),false);
  assert.match(makerBox({file:null,board:null,games,date}),/No fresh Fanatics/);
});
test('a leg that is gone at the book is replaced, a moved price is used, and a failed check changes nothing',async()=>{
  const S={pts:'pts'}, now=Date.now(), iso=new Date(now+72e5).toISOString(), all=['a','b','c'].map((id,i)=>({...leg(id,'g'+id,-110,.55-.01*i),fair:.5,k:S.pts,side:'Over',line:9.5,milestone:null,lean:0,g:{iso,a:'A',h:'H'}}));
  const c={stake:10,pays:30,legs:'2',side:'Both',games:'One Per Game',money:'Cash',lean:'Any Player',stats:['pts']};
  assert.equal(await checkNow(all,c,{},async()=>[null,null]),false);assert.equal(applyNow(all).length,3);
  assert.equal(await checkNow(all,c,{},async bets=>bets.map(b=>b.player==='a'?{f:null,d:-120}:{f:b.player==='b'?-105:-110,d:null})),true);
  const left=applyNow(all);assert.deepEqual(left.map(l=>[l.p.id,l.price]),[['b',-105],['c',-110]]);
  assert.ok(left[0].chance<all[1].chance);assert.ok(left[0].chance*left[0].dec<all[1].chance*all[1].dec+.01);
});
