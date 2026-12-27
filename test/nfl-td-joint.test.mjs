import test from 'node:test';
import assert from 'node:assert/strict';
import {allScore,chanceFromShare,countGrid,sameGameChance,shareFromChance,teamMu,tdJoint} from '../site/nfl-td-joint.mjs';
import {archiveTdQuotes,fanaticsTdQuotes} from '../scripts/capture-fanatics-nfl-td.mjs';

test('team TD counts follow implied points and the count grid is a proper joint distribution',()=>{
  assert.ok(teamMu(28)>teamMu(20));
  assert.ok(Math.abs(teamMu(22.5)-2.43)<.1); // League teams average about 2.4 player TDs.
  const J=countGrid(teamMu(24),teamMu(20));
  assert.ok(Math.abs(J.flat().reduce((s,x)=>s+x,0)-1)<1e-9);
  const independent=countGrid(teamMu(24),teamMu(20),0),mean=(G,side)=>G.reduce((s,row,i)=>s+row.reduce((t,x,j)=>t+x*(side?j:i),0),0);
  assert.ok(Math.abs(mean(J,0)-teamMu(24))<.01&&Math.abs(mean(J,1)-teamMu(20))<.01);
  const cov=G=>G.reduce((s,row,i)=>s+row.reduce((t,x,j)=>t+x*i*j,0),0)-mean(G,0)*mean(G,1);
  assert.ok(cov(J)>.05&&Math.abs(cov(independent))<1e-6);
});

test('shares invert chances exactly and same-game chances split teammates and link opponents',()=>{
  const mu=teamMu(24);
  for(const p of [.05,.2,.45,.7])assert.ok(Math.abs(chanceFromShare(shareFromChance(p,mu),mu)-p)<1e-12);
  const J=countGrid(mu,teamMu(21));
  assert.ok(Math.abs(allScore([{side:0,share:shareFromChance(.4,mu)}],J)-.4)<1e-6);
  const pts={A:24,B:21};
  const mates=sameGameChance([{team:'A',chance:.4},{team:'A',chance:.3}],['A','B'],pts);
  const rivals=sameGameChance([{team:'A',chance:.4},{team:'B',chance:.3}],['A','B'],pts);
  assert.ok(mates<.12&&mates>.09);   // About 0.9 of the independent 12%, as held-out games showed.
  assert.ok(rivals>.12&&rivals<.13); // Slightly above independent.
  assert.equal(sameGameChance([{team:'C',chance:.4},{team:'A',chance:.3}],['A','B'],pts),null);
  assert.equal(tdJoint.tries,7);
});

test('Fanatics Anytime TD capture keeps fresh pregame offers in GOING quote format and archives price changes',()=>{
  const now=Date.parse('2026-12-13T14:52:00Z'), at='2026-12-13T14:50:00Z';
  const offer=(description,price,player_team,last_seen_at=at)=>({name:'Yes',description,price,point:null,player_id:description,player_team,last_seen_at});
  const market=(key,outcomes)=>({key,last_update:at,outcomes});
  const events=[{id:1,away_team:'Buffalo Bills',home_team:'Miami Dolphins',commence_time:'2026-12-13T18:00:00Z',live:false,bookmakers:[
    {key:'fanatics',markets:[market('player_anytime_td',[offer('James Cook',-125,'Buffalo Bills'),offer('Old Offer',200,'Miami Dolphins','2026-12-13T14:20:00Z')]),
      market('player_1st_td',[offer('James Cook',450,'Buffalo Bills')])]},
    {key:'draftkings',markets:[market('player_anytime_td',[offer('James Cook',-200,'Buffalo Bills')])]}]},
    {id:2,away_team:'New York Jets',home_team:'New England Patriots',commence_time:'2026-12-13T14:00:00Z',live:true,bookmakers:[{key:'fanatics',markets:[market('player_anytime_td',[offer('Breece Hall',200,'New York Jets')])]}]}];
  const quotes=fanaticsTdQuotes(events,now);
  assert.equal(quotes.length,1);
  assert.deepEqual({player:quotes[0].player,team:quotes[0].team,market:quotes[0].market,line:quotes[0].line,date:quotes[0].date,a:quotes[0].a,h:quotes[0].h,over:quotes[0].over,provider:quotes[0].provider},
    {player:'James Cook',team:'BUF',market:'Anytime TD',line:.5,date:'2026-12-13',a:'BUF',h:'MIA',over:'-125',provider:'Fanatics'});
  let rows=archiveTdQuotes([],quotes);
  rows=archiveTdQuotes(rows,[{...quotes[0],capturedAt:'2026-12-13T14:55:00Z'}]);
  rows=archiveTdQuotes(rows,[{...quotes[0],over:'-140',capturedAt:'2026-12-13T14:58:00Z'}]);
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].path.map(x=>x[1]),[-125,-140]);
});

test('forward tests only count games from the start date and grade each rule', async()=>{
  const {nflForwardTests,tdForwardStart}=await import('../site/jackpot-forward.mjs');
  const leg=(date,player,team,opp,price,result,extra={})=>({date,game:date+'_'+[team,opp].sort().join('_'),tip:date+'T18:00:00Z',player,name:'P '+player,team,opp,
    stat:'Anytime TD',side:'Over',price,provider:'Kalshi',capturedAt:date+'T12:00:00Z',result,...extra});
  const tip=Date.parse('2026-12-27T18:00:00Z')/60000;
  const legs=[leg('2026-12-01','a','MIN','NE','+300','won'),
    leg('2026-12-27','b','MIN','NE','+300','won',{path:[[tip-200,'+320'],[tip-10,'+280']]}),
    leg('2026-12-27','c','MIN','NE','+400','lost'),leg('2026-12-27','d','NE','MIN','+250','won')];
  const f=nflForwardTests(legs,{sundays:[{date:'2026-12-27',chance:.15,won:true},{date:'2026-12-20',chance:.15,won:false}],
    fanatics:[{date:'2026-12-27',team:'MIN',player:'P b',path:[[tip-60,'+250']]}]});
  assert.equal(f.start,tdForwardStart);
  assert.equal(f.legs.n,3);
  assert.equal(f.legs.status,'Collecting');
  assert.equal(f.sameGame.teammates.n,1);
  assert.equal(f.sameGame.opponents.n,2);
  assert.equal(f.sets.n,1);
  assert.equal(f.freshness.n,1);
  assert.equal(f.fanatics.n,1);
  assert.ok(f.fanatics.gap>0);
});

test('leg chances: a big gap fails only when its game-clustered range excludes zero',async()=>{
  const {legTest}=await import('../site/jackpot-forward.mjs');
  // 45 games of 14 legs, each leg given 20%. `hits(g)` legs score in game g.
  const make=hits=>Array.from({length:45},(_,g)=>Array.from({length:14},(_,i)=>({game:'g'+g,chance:.2,y:i<hits(g)?1:0}))).flat();
  assert.equal(legTest(make(g=>g%5<1?2:3)).status,'Pass');
  assert.equal(legTest(make(()=>4)).status,'Fail','every game runs 8.6 points high');
  const lumpy=legTest(make(g=>g%5===0?14:1));
  assert.ok(lumpy.gap>.02&&lumpy.low<0);assert.equal(lumpy.status,'Unclear','a few wild games are not proof');
  assert.equal(legTest(make(()=>4).slice(0,500)).status,'Collecting');
});
test('same-game scoring is judged after scaling, so a high-scoring stretch alone cannot fail it',async()=>{
  const {sameGameTest,scaleToRate}=await import('../site/jackpot-forward.mjs');
  let seed=5;const rnd=()=>(seed=(seed*1664525+1013904223)%4294967296)/4294967296;
  // Independent scorers at 26% who were given 20%.
  const rows=Array.from({length:60},(_,g)=>Array.from({length:14},(_,i)=>({game:'g'+g,team:i<7?'A':'B',opp:i<7?'B':'A',chance:.2,y:rnd()<.26?1:0}))).flat();
  const rate=rows.reduce((s,r)=>s+r.y,0)/rows.length, scaled=scaleToRate(rows);
  assert.ok(Math.abs(scaled.reduce((s,r)=>s+r.chance,0)/rows.length-rate)<1e-9);
  const t=sameGameTest(rows,{draws:200});
  assert.ok(Math.abs(t.opponents.ratio-1)<.15,'about 1, not (26/20) squared: '+t.opponents.ratio);
  assert.deepEqual(sameGameTest(rows,{draws:200}),t,'the same games give the same range');
  // Teammates who always score together are caught.
  const together=rows.map(r=>({...r,y:rows.find(x=>x.game===r.game&&x.team===r.team).y}));
  assert.equal(sameGameTest(together,{draws:200}).status,'Fail');
});
