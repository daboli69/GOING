import test from 'node:test';
import assert from 'node:assert/strict';
import {weatherConditions,weatherEffect,rainUnder,teamTotalShift,totalResidual} from '../site/nfl-weather.mjs';
import {WEATHER_EFFECTS,RAIN_TOTAL_RESIDUAL,TOTAL_RESIDUALS,EFFECT_SOURCE} from '../site/nfl-weather-effects.mjs';
import {gradeUnder,record,snapshot} from '../scripts/nfl-weather.mjs';
import {badWeather} from '../site/nfl-parlay-engine.mjs';
import {gameEffects,playerLeans} from '../site/nfl-weather-page.mjs';

const rain={roof:'outdoors',temp:48,low:47,wind:8,windAvg:8,maxRainChance:70,rainChance:60,snow:0,rain:.05};

test('weather conditions follow the study definitions', ()=>{
  assert.deepEqual(weatherConditions(rain),['rain']);
  assert.deepEqual(weatherConditions({...rain,low:33}),[],'rain at or below 34°F is not the rain rule');
  assert.deepEqual(weatherConditions({...rain,snow:.3,low:30}),['snow']);
  assert.deepEqual(weatherConditions({roof:'outdoors',temp:15,low:14,windAvg:22,maxRainChance:0,snow:0}),['wind20','cold20']);
  assert.deepEqual(weatherConditions({roof:'outdoors',temp:60,low:60,windAvg:16,maxRainChance:10}),['wind15']);
  assert.deepEqual(weatherConditions({roof:'dome'}),['dome']);
  assert.deepEqual(weatherConditions({...rain,roof:'retractable'}),[],'roof call is made on game day');
  assert.deepEqual(weatherConditions(null),[]);
});

test('only tested effects apply, largest one when conditions overlap', ()=>{
  const e=weatherEffect(rain,'QB','Passing');
  assert.equal(e.effect,WEATHER_EFFECTS['rain|QB|passing_yards']);
  assert.ok(e.mult<1);
  assert.equal(weatherEffect(rain,'RB','Rushing'),null,'RB rushing in rain did not pass');
  const both={...rain,windAvg:22,wind:22};
  const wr=weatherEffect(both,'WR','Receiving');
  assert.equal(Math.abs(wr.effect),Math.max(Math.abs(WEATHER_EFFECTS['rain|WR|receiving_yards']),Math.abs(WEATHER_EFFECTS['wind20|WR|receiving_yards'])));
  assert.ok(weatherEffect({roof:'dome'},'WR','Receiving').effect>0);
  assert.ok(Math.abs(weatherEffect({roof:'dome'},'TE','Receiving')?.effect??0)<.02,'indoors barely moves TEs');
  for(const v of Object.values(WEATHER_EFFECTS))assert.ok(Math.abs(v)<.5);
});

test('rain-forecast Under and the team-total trim', ()=>{
  assert.ok(rainUnder(rain));
  assert.equal(teamTotalShift(rain),RAIN_TOTAL_RESIDUAL/2);
  assert.ok(RAIN_TOTAL_RESIDUAL<0);
  assert.equal(teamTotalShift({...rain,maxRainChance:20,rainChance:20}),0);
  assert.ok(badWeather(rain),'parlay screen covers a likely-rain forecast');
  assert.ok(!badWeather({roof:'outdoors',temp:60,wind:5,rain:0,rainChance:10}));
});

test('forward tracker grades at the 6-hour total and price', ()=>{
  const g={total:44.5,under:-105};
  const e={early:snapshot(rain,g,Date.parse('2026-12-20T12:00:00Z'))};
  assert.equal(e.early.rule,true);
  const win=gradeUnder(e,{hs:20,as:17});
  assert.equal(win.result,'win');assert.ok(Math.abs(win.units-100/105)<1e-9);
  assert.equal(gradeUnder(e,{hs:30,as:17}).result,'loss');
  assert.equal(gradeUnder(e,{hs:null,as:null}),null);
  assert.equal(gradeUnder({early:snapshot({...rain,maxRainChance:10,rainChance:10},g,0)},{hs:1,as:1}),null);
  const r=record([{early:e.early,graded:win},{early:e.early,graded:gradeUnder(e,{hs:30,as:17})},{early:e.early}]);
  assert.equal(r.wins,1);assert.equal(r.losses,1);assert.equal(r.pending,1);assert.equal(r.graded,2);
});

test('weather page lists the applied effects per position', ()=>{
  const list=gameEffects(['wind20']);
  assert.ok(list.some(x=>x.pos==='QB'&&x.list.some(e=>e.stat==='passing_yards')));
  assert.ok(list.every(x=>x.list.every(e=>e.stat!=='fantasy_points_ppr')));
  assert.deepEqual(gameEffects([]),[]);
});

test('blended effects: study and GOING combined, totals by condition', ()=>{
  assert.ok(Object.values(EFFECT_SOURCE).includes('blend'));
  const snow={roof:'outdoors',temp:28,low:27,windAvg:8,maxRainChance:80,snow:.6};
  assert.ok(weatherEffect(snow,'RB','Rushing').effect>.05,'snow helps RB rushing in both studies');
  assert.ok(weatherEffect({roof:'outdoors',temp:15,low:14,windAvg:5,maxRainChance:0,snow:0},'QB','Passing').effect<-.05,'cold QB passing uses the stand-in');
  assert.equal(totalResidual(snow).cond,'snow');
  assert.ok(teamTotalShift(snow)>0,'snow totals have run over');
  const windy={roof:'outdoors',temp:15,low:14,windAvg:24,maxRainChance:0,snow:0};
  assert.equal(totalResidual(windy).points,Math.abs(TOTAL_RESIDUALS.cold20)>Math.abs(TOTAL_RESIDUALS.wind20)?TOTAL_RESIDUALS.cold20:TOTAL_RESIDUALS.wind20);
  assert.equal(teamTotalShift({roof:'dome'}),0);
});

test('weather total plays: rain Under is the play, wind and cold Unders and the snow Over are leans', async ()=>{
  const {totalPlay}=await import('../site/nfl-weather.mjs');
  assert.deepEqual([totalPlay(rain).side,totalPlay(rain).strength],['Under','Play']);
  assert.equal(totalPlay({roof:'outdoors',temp:50,low:50,windAvg:22,maxRainChance:0,snow:0}).strength,'Lean');
  assert.equal(totalPlay({roof:'outdoors',temp:28,low:27,windAvg:5,maxRainChance:80,snow:.4}).side,'Over');
  assert.equal(totalPlay({roof:'outdoors',temp:60,low:60,windAvg:16,maxRainChance:0}),null,'15-19 mph has no total play');
  assert.equal(totalPlay({roof:'dome'}),null);
});

test('player leans: only where the weather effect pushes the projection off the line on the same side', ()=>{
  const row=(over)=>({game:{id:'g1'},player:{id:'1',name:'QB One',pos:'QB',team:'BUF'},stat:'Passing',quote:{line:250,over:'-110',under:'-110',provider:'Kalshi'},
    weatherShift:{effect:-.09,label:'Rain likely'},...over});
  const leans=playerLeans([row({projection:225,unadjusted:247}),row({player:{id:'2',name:'QB Two',pos:'QB'},projection:262,unadjusted:288}),
    row({player:{id:'3',name:'QB Three',pos:'QB'},projection:200,unadjusted:205})],'g1');
  assert.equal(leans.length,1,'the third is far under the line without weather: not a weather play');
  assert.equal(leans[0].side,'Under');assert.equal(leans[0].flips,false);
  assert.equal(playerLeans([row({projection:235,unadjusted:260})],'g1')[0].flips,true,'weather moved it from Over to Under');
  assert.equal(playerLeans([row({projection:245,unadjusted:262})],'g1').length,0,'under 5% from the line');
});

test('trend notes say where the total trends and the weather bucket agree with the weather play', async ()=>{
  const {trendNotes}=await import('../site/nfl-weather-page.mjs');
  const {fieldBucket}=await import('../scripts/nfl-weather.mjs');
  const field={wind15:{label:'15+ mph wind',n:228,ou:[98,127],pts:-1.94},wind10:{label:'10–14 mph wind',n:466,ou:[189,274],pts:-1.46},freezing:{label:'32°F or colder',n:142,ou:[66,74],pts:-.84}};
  assert.equal(fieldBucket(field,{roof:'outdoors',windAvg:21,low:56}).key,'wind15');
  assert.equal(fieldBucket(field,{roof:'outdoors',windAvg:5,low:27}).key,'freezing');
  assert.equal(fieldBucket(field,{roof:'dome'}),null);
  const t=(bet,market='ou')=>({market,bet,pick:bet+' 40.5',team:'NE',text:'x',won:30,lost:20,recent:null});
  const g={play:{side:'Under'},field:fieldBucket(field,{roof:'outdoors',windAvg:21,low:56}),trends:[t('Under'),t('KC -3','ats')]};
  assert.match(trendNotes(g),/agree: Under/);
  assert.match(trendNotes({...g,trends:[t('Over'),t('Over')]}),/Mixed/);
  assert.match(trendNotes({...g,field:null,trends:[t('Over')]}),/other way/);
  assert.match(trendNotes({...g,trends:[t('Under')]},[{stat:'Receiving',side:'Under'},{stat:'Rushing',side:'Over'}]),/1 of 2/);
  assert.equal(trendNotes({trends:[],field:null}),'');
});
