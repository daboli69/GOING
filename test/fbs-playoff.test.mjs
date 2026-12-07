import test from 'node:test';
import assert from 'node:assert/strict';
import {cfpBrackets} from '../scripts/cfp-brackets.mjs';
import {makeFbsPlayoff,projectPlayoff} from '../scripts/fbs-playoff.mjs';
import {fbsPlayoffModel} from '../scripts/fbs-playoff-model.mjs';
import {footballForm} from '../scripts/college-feeds.mjs';
import {collegePage} from '../site/college.mjs';
import {routes} from '../site/config.mjs';
import {current as S} from '../site/ui.mjs';

const bracket=cfpBrackets[2026];
const balanced=()=>({pHome:.5,baseline:.5,method:'elo',elo:[1500,1500],games:[12,12],units:[null,null]});
const team=(id)=>({id,name:'Team '+id,code:id});
const item=(id,away,home,aScore,hScore)=>{
  const start='2026-12-19T01:00:00.000Z';
  return {id,date:'2026-12-18',start,status:'final',away:team(away),home:team(home),aScore,hScore};
};
const game=(board,key)=>board.rounds.flatMap(r=>r.games).find(g=>g.key===key);

test('CFP advances each eligible seed through the fixed bracket and preserves probability mass',()=>{
  const board=projectPlayoff(bracket,[],balanced);
  assert.deepEqual(board.rounds.map(r=>r.games.length),[4,4,2,1]);
  assert.deepEqual(game(board,'r8').teams,['84','252']);
  assert.deepEqual(game(board,'q1').teams,['252','61']);
  assert.deepEqual(game(board,'q4').teams,['251','154']);
  assert.deepEqual(game(board,'s1').teams,['154','61']);
  assert.deepEqual(game(board,'s2').teams,['87','254']);
  assert.deepEqual(game(board,'final').teams,['61','254']);
  assert.equal(board.champion,'61');
  assert.deepEqual(board.teams[0].advance,[1,.5,.25,.125]);
  assert.deepEqual(board.teams[7].advance,[.5,.25,.125,.0625]);
  assert.deepEqual([0,1,2,3].map(i=>board.teams.reduce((sum,t)=>sum+t.advance[i],0)),[8,4,2,1]);
});

test('the model re-evaluates alternate opponents and passes through a verified upset',()=>{
  const calls=[];
  const predict=g=>{
    calls.push([g.id,g.away.id,g.home.id,g.neutral]);
    return {...balanced(),pHome:g.home.id==='61'&&g.away.id==='84'?.25:.6};
  };
  const unknown=projectPlayoff(bracket,[],predict);
  assert.ok(calls.some(x=>x[0]==='401874342'&&x[1]==='84'&&x[3]===true));
  assert.ok(calls.some(x=>x[0]==='401874342'&&x[1]==='252'&&x[3]===true));
  assert.equal(game(unknown,'r8').pick,'252');
  const result=item('401874295','84','252',27,20);
  const settled=projectPlayoff(bracket,[result],predict);
  assert.deepEqual(game(settled,'r8').result,[27,20]);
  assert.equal(game(settled,'r8').evidence,null);
  assert.deepEqual(game(settled,'q1').teams,['84','61']);
  assert.equal(game(settled,'q1').pick,'84');
  assert.equal(settled.teams.find(t=>t.id==='252').advance.at(-1),0);
  assert.equal(settled.teams.find(t=>t.id==='84').advance[0],1);
  assert.ok(Math.abs(settled.teams.reduce((sum,t)=>sum+t.advance.at(-1),0)-1)<1e-12);
  for(const wrong of [{...result,home:team('999')},{...result,aScore:20},{...result,status:'live'}]){
    assert.equal(game(projectPlayoff(bracket,[wrong],predict),'r8').result,null);
  }
});

test('a neutral bowl can reverse feed slots and missing model inputs do not look like zero odds',()=>{
  const bowl=item('401874342','61','84',14,17);
  const board=projectPlayoff(bracket,[item('401874295','84','252',10,7),bowl],balanced);
  assert.equal(game(board,'q1').pick,'84');
  assert.deepEqual(game(board,'q1').result,[14,17]);
  const partial=projectPlayoff(bracket,[],g=>g.away.id==='84'?null:balanced());
  assert.equal(game(partial,'r8').pick,null);
  assert.equal(partial.teams.find(t=>t.id==='84').advance[0],null);
  assert.equal(partial.teams.find(t=>t.id==='61').advance[0],1);
  assert.equal(game(partial,'final').pick,null);
  assert.equal(makeFbsPlayoff(2027,[],{},[],'2027-12-06T12:00:00Z'),null);
});

test('eligibility uses completed past games and preserves measured zero EPA inputs',()=>{
  const games=[0,1,2,3].map(i=>({...item(String(i),'84','252',17,20),
    start:i===3?'2026-12-21T17:00:00Z':`2026-10-0${i+1}T17:00:00Z`,date:`2026-10-0${i+1}`}));
  const input=footballForm([{team_id:'84',game_id:'0',start_date:games[0].start,off_epa:'0',
    off_pass_epa:'0',off_rush_epa:'0.09',def_pass_epa:'-0.1',def_rush_epa:'0'}]);
  assert.equal(input['84'][0].game,'0');
  assert.equal(input['84'][0].defRush,0);
  const model=fbsPlayoffModel(games,input,2026,Date.parse('2026-12-07T17:00:00Z'));
  const away=team('84'),home=team('252');
  const neu=model.predict({id:'playoff',away,home,neutral:true});
  const hosted=model.predict({id:'playoff',away,home,neutral:false});
  assert.deepEqual(neu.games,[3,3]);
  assert.equal(neu.method,'elo');
  assert.equal(neu.units[0].defRush,0);
  assert.equal(neu.units[1],null);
  assert.ok(hosted.pHome>neu.pHome);
});

test('the FBS route renders every round, the game picker and the chances table',()=>{
  const prior={route:S.route,data:S.data,f:S.f};
  try{
    const route=routes.find(r=>r.id==='fbs-playoff');
    assert.equal(route.path,'fbs/playoff.html');
    const board={...projectPlayoff(bracket,[],balanced),updated:'2026-12-07T17:00:00Z',
      season:2026,source:bracket.source,schedule:bracket.schedule};
    Object.assign(S,{route,data:{playoff:board},f:{cfpGame:'final'}});
    const html=collegePage();
    assert.equal([...html.matchAll(/data-cfp-game=/g)].length,11);
    assert.match(html,/data-field="cfpGame"/);
    assert.match(html,/Highest title probability/);
    assert.match(html,/Advancement probabilities/);
    assert.match(html,/Passing EPA allowed/);
  }finally{Object.assign(S,prior);}
});
