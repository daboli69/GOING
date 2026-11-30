import test from 'node:test';
import assert from 'node:assert/strict';
import {jointRotation} from '../scripts/nba-joint-rotation.mjs';
import {expectedRotation,pregameReports,propHistory} from '../scripts/nba-rotation-observations.mjs';
import {legacyEvidence,protocol,shadowEvidence} from '../scripts/nba-rotation-validation.mjs';

const at='2026-11-30T20:00:00Z', tip='2026-12-01T00:00:00Z';
const leg={date:'2026-11-30',game:'target',tip,team:'DET',player:'1',stat:'Points',side:'Over',line:12.5,
  form:{season:{n:10,hits:5}},context:{lineup:{adjustment:-.01}}};
const roster=[{id:'2',name:'A',state:'out',weight:25,joined:'2026-11-01'},
  {id:'3',name:'B',state:'out',weight:20,joined:'2026-11-01'},
  {id:'4',name:'C',state:'in',weight:20},{id:'5',name:'D',state:'provisional',weight:20}];
const past=(i,played,minutes,value)=>{
  const date='2026-11-'+String(i).padStart(2,'0');
  return {id:String(i),date,tip:date+'T03:00:00Z',observedAt:date+'T09:00:00Z',team:'DET',played,minutes,value};
};

test('joint minutes and rates use exact co-absences, one copy of each earlier game and a matched healthy reference',()=>{
  const ref=Array.from({length:5},(_,i)=>past(i+1,{'2':true,'3':true,'4':true},20,10+i%2));
  const exact=Array.from({length:4},(_,i)=>past(i+6,{'2':false,'3':false,'4':true},30,20+i%2));
  const extra=[{...exact[0]},{...exact[1],id:'later',observedAt:tip},{...exact[1],id:'different-team',team:'NY'}];
  const result=jointRotation(leg,roster,[...ref,...exact,...extra],{asOf:at});
  assert.deepEqual(result.out,['A','B']);
  assert.deepEqual(result.provisional,['D']);
  assert.equal(result.method,'exact');
  assert.equal(result.reference,5);
  assert.equal(result.exact,4);
  assert.equal(result.effective,4);
  assert.ok(result.minutes>result.baselineMinutes);
  assert.ok(result.perMinute>result.baselinePerMinute);
  assert.ok(result.joint>result.current&&result.adjustment<=.05+1e-12);
});

test('comparable rotations use overlapping known absences, preserve unknown statuses, and do not manufacture a comparison',()=>{
  const ref=Array.from({length:5},(_,i)=>past(i+1,{'2':true,'3':true,'4':true},20,10));
  const similar=Array.from({length:4},(_,i)=>past(i+6,{'2':false,'3':true,'4':true},24,15));
  const conflicted={...similar[0],value:3};
  assert.equal(jointRotation(leg,roster,[...ref,...similar,conflicted],{asOf:at}).method,'comparable');
  const notKnown=similar.map(row=>({...row,played:{'2':false,'4':true}}));
  const fallback=jointRotation(leg,roster,[...ref,...notKnown],{asOf:at});
  assert.equal(fallback.method,'current');
  assert.equal(fallback.joint,fallback.current);
  assert.equal(jointRotation(leg,roster,[...similar],{asOf:at}).method,'current');
  assert.equal(jointRotation(leg,roster,[...ref,...similar],{asOf:tip}).method,'current');
});

test('an exact game record does not convert a missing player or a post-capture injury status into an absence',()=>{
  const player={id:'2',name:'Player A',logs:[[1,'2026-11-04','DET','CLE','home',30]]};
  const raw=(timestamp,status,date)=>({timestamp,injuries:[{displayName:'Detroit Pistons',injuries:[
    {athlete:{id:'2',displayName:'Player A'},status,date}]}]});
  const now=Date.parse(at);
  assert.equal(pregameReports(raw(tip,'Out',at),now),null);
  assert.equal(pregameReports(raw('2026-11-30T19:00:00Z','Out',at),now),null);
  const report=pregameReports(raw(at,'Out',tip),now);
  assert.equal(expectedRotation([player],'DET',leg.date,[],report.teams['Detroit Pistons'],report.timestamp)[0].state,'provisional');
  const status=pregameReports(raw(at,'Out','2026-11-30T19:50:00Z'),now);
  assert.equal(expectedRotation([player],'DET',leg.date,[],status.teams['Detroit Pistons'],status.timestamp)[0].state,'out');
  const history={...past(10,{},24,12),players:{1:{minutes:24,values:{Points:12}}},inactives:['DET|a']};
  const [observed]=propHistory(leg,roster,[history],'2026-11-05');
  assert.equal(observed.played['2'],false);
  assert.equal(observed.played['3'],undefined);
  assert.deepEqual(propHistory(leg,roster,[history],'2026-11-11'),[]);
});

test('the report scores identical binary outcomes across arms and keeps diagnostics out of the promotion gate',()=>{
  const dates=Array.from({length:12},(_,i)=>'2026-11-'+String(i+1).padStart(2,'0'));
  const rows=dates.map((date,i)=>({...leg,date,game:String(i),provider:'DraftKings',decision:'Eligible',
    capturedAt:date+'T19:00:00Z',observedAt:date+'T19:10:00Z',tip:date+'T20:00:00Z',graded:date+'T23:00:00Z',
    result:i%2?'won':'lost',probability:{base:.5,current:.55,joint:i%2?.6:.4,out:['A','B']}}));
  const result=shadowEvidence([...rows,{...rows.at(-1),result:'push'}],dates);
  assert.equal(result.diagnostics.full.legs,protocol.diagnosticSlates);
  assert.equal(result.holdout.multi.legs,2);
  assert.equal(result.frozen.pushes,1);
  assert.ok(result.holdout.multi.paired.jointVsCurrent.interval.brier[1]<0);
  assert.equal(result.decision,'collect more untouched slates');
  assert.equal(legacyEvidence(rows).all.full.paired.jointVsCurrent,undefined);
});
