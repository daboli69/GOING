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
  const now=Date.parse('2026-12-13T15:00:00Z');
  const games=[{id:1,date:'2026-12-13T18:00:00.000Z',status_state:'pre',visitor_team:{abbreviation:'BUF'},home_team:{abbreviation:'MIA'}},
    {id:2,date:'2026-12-13T14:00:00.000Z',status_state:'in',visitor_team:{abbreviation:'NYJ'},home_team:{abbreviation:'NE'}}];
  const players=[{id:10,first_name:'James',last_name:'Cook',position_abbreviation:'RB',team:{abbreviation:'BUF'}},
    {id:11,first_name:'Some',last_name:'One',position_abbreviation:'WR',team:{abbreviation:'NE'}}];
  const offer=(game_id,player_id,odds,updated_at='2026-12-13T14:50:00Z',vendor='fanatics',prop_type='anytime_td')=>
    ({game_id,player_id,vendor,prop_type,line_value:'0.5',market:{type:'milestone',odds},updated_at});
  const quotes=fanaticsTdQuotes(games,players,[offer(1,10,-120,'2026-12-13T14:40:00Z'),offer(1,10,-125),offer(2,11,200),
    offer(1,10,-200,undefined,'draftkings'),offer(1,10,150,undefined,'fanatics','first_td')],now);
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
  const tip=Date.parse('2026-12-13T18:00:00Z')/60000;
  const legs=[leg('2026-12-01','a','MIN','NE','+300','won'),
    leg('2026-12-13','b','MIN','NE','+300','won',{path:[[tip-200,'+320'],[tip-10,'+280']]}),
    leg('2026-12-13','c','MIN','NE','+400','lost'),leg('2026-12-13','d','NE','MIN','+250','won')];
  const f=nflForwardTests(legs,{sundays:[{date:'2026-12-13',chance:.15,won:true},{date:'2026-12-06',chance:.15,won:false}],
    fanatics:[{date:'2026-12-13',team:'MIN',player:'P b',path:[[tip-60,'+250']]}]});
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
