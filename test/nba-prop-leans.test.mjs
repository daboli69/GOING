import test from 'node:test';
import assert from 'node:assert/strict';
import {chanceOver,findLean,openLean,read} from '../site/nba-prop-leans.mjs';
import {heatRows,leanSheet,propLeansPage,topLeans} from '../site/nba-prop-leans-page.mjs';
import {current} from '../site/ui.mjs';

const date='2026-12-29', row=(base,boost,lean,why=['Regulars Out'])=>[base,boost,lean,Math.floor(base)+.5,why];
const player=(id,name,team,pts,extra={})=>({id,name,team,opp:'OPP',game:'g1',pos:'G',min:30,s:{pts,...extra}});
const day={at:'2026-12-29T21:00:00Z',games:['g1'],news:{AAA:{out:['Big Star'],back:[]}},safe:[['1','pts',14.5,.88,'g1']],
  players:[player('1','Up <b>One</b>','AAA',row(20,.25,2)),player('2','Down Two','AAA',row(15,-.25,-2)),player('3','Flat Three','AAA',row(12,.01,0)),player('4','Up Four','AAA',row(20,.23,2)),player('5','Up Five','AAA',row(20,.22,2)),player('6','High Line','BBB',row(20,.22,2))]};
const file={updated:'x',since:date,cuts:{pts:[.12,.21,0]},curve:{pts:[-1.893,1.378]},nights:0,record:{},legs:{five:[0,0,0],ten:[0,0,0],tickets:{}},days:{[date]:day}};
const games=[{id:'g1',a:'OPP',h:'AAA',iso:'2026-12-30T00:00Z'}], set=()=>Object.assign(current,{day:date,games,route:{sport:'nba',id:'nba-prop-leans',path:'up/prop-leans.html'},f:{leanGame:'All games',leanOnly:'All Players'},propLeans:file});

test('chance over a line falls as the line rises, and is near even at the middle line',()=>{
  const c=[9.5,19.5,29.5].map(l=>chanceOver(file,'pts',20,l));
  assert.ok(c[0]>.9&&c[1]>.42&&c[1]<.55&&c[2]<.15,c.join());assert.equal(chanceOver(file,'ast',5,4.5),null);
});
test('top leans: two a team, one a player, only where the chance at the book line is better than even',()=>{
  set();assert.equal(topLeans({day,file,up:true}).filter(x=>x.p.team==='AAA').length,2);assert.deepEqual(topLeans({day,file,up:false}).map(x=>x.p.id),['2']);
  const board={props:[{game:'g1',player:'High Line',market:'points',line:29.5,kind:'over_under',prices:{}}]};
  assert.deepEqual(topLeans({day,file,board,up:true}),[]);
});
test('page draws the leans, escapes names and shows an empty day without errors',()=>{
  set();const html=propLeansPage({file,games,players:[],totals:{games:{g1:{lean:'Over',date,size:1}}}});
  assert.match(html,/Every Player/);assert.match(html,/Likeliest Legs/);assert.ok(!html.includes('<b>One</b>'));assert.ok(!/undefined|NaN|\[object/.test(html));
  assert.match(propLeansPage({file:null,games}),/could not load/);assert.match(propLeansPage({file:{...file,days:{}},games}),/No leans for this day/);
  const past={...file,days:{[date]:{tally:{},strong:[['A','AAA','pts',2,20.5,25],['B','AAA','pts',-2,20.5,25]]}}}, old=propLeansPage({file:past,games});assert.match(old,/Hit/);assert.match(old,/Miss/);
  assert.equal(heatRows(day,{only:true}).length,5);assert.match(leanSheet(topLeans({day,file,up:true}),[],new Map(),games,'4 PM'),/Leaning Over/);
});
test('a lean is found by player and stat name',()=>{set();assert.equal(findLean('1','Points').lean,2);assert.equal(findLean('1','Rebounds'),null);assert.equal(read(day.players[0].s.pts).why[0],'Regulars Out');assert.equal(typeof openLean,'function');});
