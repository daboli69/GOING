import test from 'node:test';
import assert from 'node:assert/strict';
import {fbsEnsemblePage} from '../site/fbs-ensemble.mjs';
import {current as S} from '../site/ui.mjs';

test('the college board: a tile per game, one game opened, and no line or missing data breaks it',()=>{
  S.route={sport:'fbs',id:'fbs-ensemble',title:'Ensemble Forecasts'};S.f={};
  const team=(abbr,id)=>({abbr,name:abbr+' Team',id}), day='2030-09-07';
  const game=(id,a,h,o={})=>({id,model:'v2',date:day,start:day+'T17:00Z',a:team(a,'1'),h:team(h,'2'),forecast:{margin:3,wpH:.58,total:50},...o});
  const feed={updated:'2030-09-06T12:00:00Z',games:[game('g1','FLA','NEB',{market:{spread:-2.5,total:47.5,wpH:.55},best:{margin:2.6,wpH:.56,total:48}}),game('g2','SMU','UCLA',{adjusted:{margin:-4,wpH:.4,total:50}})],ratings:[]};
  const first=fbsEnsemblePage(feed);
  assert.match(first,/NEB 56%/);assert.match(first,/NEB −2\.5/);assert.match(first,/SMU 60%/);assert.match(first,/FLA Team/);assert.doesNotMatch(first,/undefined|NaN/);
  S.f.fbsEnsembleGame='g2';const second=fbsEnsemblePage(feed);
  assert.match(second,/SMU Team/);assert.doesNotMatch(second,/FLA Team/);assert.match(second,/missing players counted/);assert.doesNotMatch(second,/undefined|NaN/);
  assert.match(fbsEnsemblePage({...feed,games:[]}),/No games/);
});
