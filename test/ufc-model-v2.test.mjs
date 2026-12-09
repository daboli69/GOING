import test from 'node:test';
import assert from 'node:assert/strict';
import {parseFightConsensus} from '../site/fights-feeds.mjs';
import {archiveHistory,parseFighterDetails,parseEspnBio} from '../scripts/ufc-model-data.mjs';
import {buildUfcEnsemble} from '../scripts/ufc-ensemble.mjs';
import {fightTool} from '../site/fights-core.mjs';

const a={id:'10',name:'Fighter A'},b={id:'20',name:'Fighter B'};
const ref=id=>({$ref:`http://espn.test/athletes/${id}?lang=en`});
const offer=(name,home,away,open)=>({provider:{name},homeAthleteOdds:{athlete:ref('10'),moneyLine:home,open:open&&{moneyLine:{american:String(open[0])}}},
  awayAthleteOdds:{athlete:ref('20'),moneyLine:away,open:open&&{moneyLine:{american:String(open[1])}}}});

test('market consensus takes the median no-vig chance across books and skips live feeds',()=>{
  const payload={items:[offer('Book A',-200,170,[-150,130]),offer('Book B',-150,130),offer('Book C',-300,240),offer('ESPN Bet - Live Odds',-1000,600)]};
  const m=parseFightConsensus(payload,[b,a]);
  assert.equal(m.books,3);
  const pa=200/300,pb=100/270;
  assert.ok(Math.abs(m.prob['10']-pa/(pa+pb))<1e-9);
  assert.ok(Math.abs(m.prob['10']+m.prob['20']-1)<1e-12);
  assert.ok(m.open['10']<m.prob['10']);
  assert.equal(parseFightConsensus({items:[offer('ESPN Bet - Live Odds',-200,170)]},[a,b]),null);
});

test('fighter details keep only fixed traits and ESPN bios parse the same fields',()=>{
  const raw='fighter_name,Height,Weight,Reach,Stance,DOB,SLpM\n"Fighter A","5\' 11""",155 lbs.,"74""",Southpaw,"Jul 01, 1993",4.1\nFighter B,--,,--,,--,2';
  const d=parseFighterDetails(raw);
  assert.deepEqual(d.fightera,{dob:'1993-07-01',height:71,reach:74,stance:'Southpaw'});
  assert.deepEqual(d.fighterb,{dob:null,height:null,reach:null,stance:null});
  assert.equal(Object.keys(d.fightera).includes('SLpM'),false);
  assert.deepEqual(parseEspnBio({dateOfBirth:'1993-07-01T07:00Z',height:71,reach:74,stance:{text:'Orthodox'}}),{dob:'1993-07-01',height:71,reach:74,stance:'Orthodox'});
});

function history(){
  const stats=(sig,td)=>({sig,att:sig*2,td,tdAtt:td+1,sub:0,control:70,close:15,kd:0});
  // Pre-ESPN archive bouts by name, then ESPN-era bouts by id with closing prices.
  const archive={};
  for(let i=0;i<60;i++){
    const date=new Date(Date.UTC(2015,0,1+i*20)).toISOString().slice(0,10);
    (archive['p'+i]??=[]).push({date,names:['Fighter A','Fighter B'],result:i%4?'W':'L',method:i%2?'KO/TKO':'Decision - Unanimous',minutes:15,stats:[stats(50,2),stats(35,0)]});
  }
  const cards=Array.from({length:320},(_,i)=>{
    const date=new Date(Date.UTC(2020,0,1+i*7)).toISOString().slice(0,10);
    const winA=(i*7919)%10<7;
    return {id:'c'+i,date,start:date+'T20:00:00.000Z',bouts:[{id:'b'+i,fighters:[a,b],status:'final',winner:winA?a.id:b.id,
      modelStats:{minutes:15,stats:[stats(50,2),stats(35,0)]}}]};
  });
  const markets=Object.fromEntries(cards.map((c,i)=>[c.bouts[0].id,{prob:{'10':0.7,'20':0.3}}]));
  return {archive,cards,markets};
}

test('the v2 model carries pre-ESPN history over by name, blends the market and stays symmetric',()=>{
  const {archive,cards,markets}=history();
  const model=buildUfcEnsemble(cards,{archive,markets,bios:{'10':{dob:'1990-01-01',reach:74,height:71,stance:'Orthodox'}},details:{}});
  const card={id:'next',date:'2026-12-12',start:'2026-12-12T22:00:00.000Z'};
  const bout={id:'x',fighters:[a,b],market:{consensus:{prob:{'10':0.7,'20':0.3}}}};
  const f=model.forecast(bout,card),r=model.forecast({...bout,fighters:[b,a]},card);
  assert.equal(f.n[0],60+320);
  assert.ok(Math.abs(f.prob[0]-r.prob[1])<1e-9);
  assert.equal(f.market,0.7);
  assert.ok(f.prob[0]>0.55&&f.prob[0]<0.85);
  assert.ok(f.members.some(m=>m.key==='physical'));
  assert.equal(f.body[0].reach,74);
  assert.ok(model.report.marketRows>0);
  assert.equal(model.report.reliability.length,5);
  assert.equal(fightTool(f.version),'ufc-ensemble');
});

test('fighters with no UFC history still get a forecast',()=>{
  const {archive,cards,markets}=history();
  const model=buildUfcEnsemble(cards,{archive,markets});
  const debut={id:'99',name:'New Fighter'};
  const f=model.forecast({id:'y',fighters:[a,debut]},{date:'2026-12-12',start:'2026-12-12T22:00:00.000Z'});
  assert.ok(f);
  assert.equal(f.n[1],0);
  assert.equal(f.market,null);
  assert.ok(f.prob[0]>0&&f.prob[0]<1);
});

test('archive history returns only results before the cutoff in date order',()=>{
  const rows={x:[{date:'2019-05-01',names:['A','B'],result:'W'}],y:[{date:'2018-01-01',names:['C','D'],result:'L'},{date:'2020-02-01',names:['C','D'],result:'W'}],
    z:[{date:'2017-01-01',names:['E','F'],result:null}]};
  assert.deepEqual(archiveHistory(rows,'2020-01-01').map(r=>r.date),['2018-01-01','2019-05-01']);
});
