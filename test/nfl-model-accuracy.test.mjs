import test from 'node:test';
import assert from 'node:assert/strict';
import {nflModelAccuracy,nflModels} from '../site/nfl-model-accuracy.mjs';

const keys=nflModels.map(([key])=>key);
function feedGame(id,pHome,home,away,{archived='2026-11-15T17:00:00Z',kickoff='2026-11-15T18:00:00Z'}={}){
  return {game_id:id,status:'final',kickoff_utc:kickoff,home_team:'H',away_team:'A',final_score:{home,away},
    forecast:{archived_at:archived,champion:{p_home:pHome},models:keys.slice(1).map((key,i)=>({key,p_home:Math.min(.95,pHome+i*.01)}))},
    market:{at_forecast:{p_home_novig:.6}}};
}

test('every model is graded on the same finished games with pregame forecasts only',()=>{
  const feed={games:[feedGame('g1',.7,24,10),feedGame('g2',.6,10,24),feedGame('late',.7,24,10,{archived:'2026-11-15T19:00:00Z'}),
    {...feedGame('tie',.6,17,17)},{...feedGame('open',.6,0,0),status:'scheduled',final_score:null}]};
  const {all}=nflModelAccuracy(feed);
  assert.equal(all.games,2);
  assert.equal(all.rows.length,keys.length);
  for(const row of all.rows)assert.equal(row.won+row.lost,2);
  const champion=all.rows.find(r=>r.key==='champion');
  assert.equal(champion.won,1);
  assert.ok(Math.abs(champion.logLoss-(-Math.log(.7)-Math.log(.4))/2)<1e-9);
  assert.equal(all.market.games,2);
});

test('tracker captures add games that left the feed, and the feed wins where both exist',()=>{
  const pick=(game,id,side,prob,result)=>({sport:'nfl',kind:'model',market:'Winner',game,id,a:'A',h:'H',side,result,
    start:'2026-11-08T18:00:00Z',at:'2026-11-08T17:00:00Z',date:'2026-11-08',
    tools:{[id==='champion'?'nfl-model':'nfl-model:'+nflModels.find(([k])=>k===id)[1]]:{prob}}});
  const old=keys.map(id=>pick('old',id,'H',.65,'won'));
  const dup=keys.map(id=>pick('g1',id,'A',.9,'lost'));
  const partial=keys.slice(0,3).map(id=>pick('partial',id,'H',.6,'won'));
  const {all}=nflModelAccuracy({games:[feedGame('g1',.7,24,10)]},[...old,...dup,...partial]);
  assert.equal(all.games,2);
  assert.equal(all.from,'2026-11-08');
  const champion=all.rows.find(r=>r.key==='champion');
  assert.ok(Math.abs(champion.logLoss-(-Math.log(.65)-Math.log(.7))/2)<1e-9);
});
