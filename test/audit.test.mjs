import test from 'node:test';
import assert from 'node:assert/strict';
import {units,kalshiFee,add,blank,roi,grossRoi,roiRange,familyZ} from '../site/track-core.mjs';
import {calibrate,calibrationSlope,collegeHistory} from '../site/college-core.mjs';
import {plattFit,applyPlatt,nbaCalibrationReport,noVigHome} from '../site/nba-calibration.mjs';
import {nflMarketRecord} from '../site/model-market.mjs';

test('Kalshi taker fee comes out of tracked returns',()=>{
  assert.equal(kalshiFee(.5),.02);
  assert.equal(kalshiFee(.9),.01);
  // -150 is a 60-cent ask; the fee on 100 contracts is $1.68, so a win returns 38.32 cents on 61.68. The older rule took 2 cents.
  assert.ok(Math.abs(units('won','-150','Kalshi')-.3832/.6168)<1e-12);
  assert.ok(Math.abs(units('won','-150','Kalshi',kalshiFee)-.38/.62)<1e-12);
  assert.equal(units('won','-150','DraftKings'),100/150);
  assert.equal(units('lost','-150','Kalshi'),-1);
  const s=blank();
  for(const g of ['a','b','c','d'])add(s,{result:g==='d'?'lost':'won',odds:'+100',provider:'Kalshi',game:g});
  assert.ok(roi(s)<grossRoi(s));
  const r=roiRange(s);assert.ok(r[0]<roi(s)&&r[1]>roi(s));
});

test('game-clustered range is wider when picks share a game',()=>{
  const spread=blank(),same=blank();
  ['a','b','c','d','e','f'].forEach((g,i)=>add(spread,{result:i%2?'won':'lost',odds:'+100',game:g}));
  ['a','a','a','b','b','b'].forEach((g,i)=>add(same,{result:g==='a'?'won':'lost',odds:'+100',game:g}));
  const w=r=>r[1]-r[0];
  assert.ok(w(roiRange(same))>w(roiRange(spread)));
  assert.ok(Math.abs(familyZ(1)-1.96)<.001);
  assert.ok(familyZ(10)>2.8&&familyZ(10)<2.82);
});

test('college win chances are recalibrated from earlier finals only',()=>{
  assert.equal(calibrate(.6,null),.6);
  assert.ok(calibrate(.6,3)>.75);
  // Strong teams that always win make raw Elo look timid: the fitted slope exceeds 1.
  const teams=Array.from({length:20},(_,i)=>({id:'t'+i,name:'T'+i}));
  const finals=[];let day=0;
  for(let round=0;round<40;round++)for(let i=0;i<20;i+=2){
    const [a,h]=round%2?[teams[i],teams[i+1]]:[teams[i+1],teams[i]];
    const better=Number(a.id.slice(1))<Number(h.id.slice(1))?a:h;
    finals.push({id:'g'+finals.length,start:new Date(Date.UTC(2026,10,1)+(day++)*3600000).toISOString(),away:a,home:h,
      aScore:better===a?80:70,hScore:better===h?80:70});
  }
  const hist=collegeHistory(finals);
  assert.ok(hist.calibration.games>=150);
  assert.ok(hist.calibration.slope>1);
  assert.ok(calibrationSlope([[1,1],[-1,0],[1,1],[-1,0]])>1);
});

test('NBA calibration uses only earlier games and compares with the closing line',()=>{
  const fit=plattFit([[2,1],[2,0],[-2,0],[-2,1],[2,1],[-2,0]]);
  assert.ok(fit.b<1);
  assert.ok(applyPlatt(.9,fit)<.9);
  assert.ok(Math.abs(noVigHome({hml:'-110',aml:'-110'})-.5)<1e-12);
  const days={};
  for(let i=0;i<90;i++){
    const d='2026-11-'+String(1+Math.floor(i/6)).padStart(2,'0');
    (days[d]??=[]).push({gid:String(i),completed:true,tipoff_utc:d+'T23:00:00Z',away:'A',home:'H',p_home:i%2?.85:.15,home_score:i%3?110:100,away_score:105});
  }
  const archive={games:Object.values(days).flat().map(g=>({gid:g.gid,hml:'-150',aml:'+130'}))};
  const r=nbaCalibrationReport({days},archive);
  assert.equal(r.games,90);
  assert.ok(r.walkForward.games>0&&r.walkForward.games<90);
  assert.ok(r.walkForward.calibrated<r.walkForward.raw);
  assert.equal(r.market.games,90);
});

test('NFL record against the betting favorite uses final games with both prices',()=>{
  const g=(p,q,h,a,status='final')=>({status,final_score:{home:h,away:a},forecast:{champion:{p_home:p}},market:{at_forecast:{p_home_novig:q}}});
  const r=nflMarketRecord({games:{1:g(.7,.6,24,17),2:g(.6,.4,10,20),3:g(.6,.6,20,10,'scheduled')}});
  assert.equal(r.games,2);assert.equal(r.modelAccuracy,.5);assert.equal(r.marketAccuracy,1);
});
