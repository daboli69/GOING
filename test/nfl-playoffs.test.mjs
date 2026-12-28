import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {nflWeekName} from '../site/season.mjs';
import {et} from '../site/ui.mjs';
import {parseSleeperNfl} from '../site/nfl-workload.mjs';
import {isPass,isRush,isTarget} from '../site/nfl-official.mjs';
import {playerGame} from '../site/nfl-parlay-tracking.mjs';
import {syncKickoffs} from '../scripts/nfl-kickoffs.mjs';
import {nflScheduleProblem} from '../scripts/health.mjs';

const csv=(cols,rows)=>[cols.join(','),...rows.map(r=>cols.map(c=>r[c]??'').join(','))].join('\n')+'\n';
test('the season files carry the playoffs for this season only, and Week 18 times stay open until they are set',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-normalize-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'scripts'));await mkdir(join(dir,'.cache'));
  await copyFile(fileURLToPath(new URL('../scripts/normalize.py',import.meta.url)),join(dir,'scripts/normalize.py'));
  const put=(name,x)=>writeFile(join(dir,'.cache',name),x);
  const game=(season,week,a,h,type,more={})=>({game_id:[season,week,a,h].join('_'),season,week,game_type:type,away_team:a,home_team:h,gameday:'2027-01-10',gametime:'13:00',location:'Home',...more});
  const run=async rows=>{
    await put('nfl-schedule.csv',csv(['game_id','season','game_type','week','gameday','gametime','away_team','away_score','home_team','home_score','location','spread_line','total_line','away_moneyline','home_moneyline','stadium','espn','roof','temp','wind'],rows));
    const r=spawnSync('python3',[join(dir,'scripts/normalize.py'),'2026'],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(await readFile(join(dir,'site/data/nfl-schedule.json'),'utf8'));
  };
  const pbp=(id,type,more)=>({game_id:id,season_type:type,posteam:'BUF',play_type:'run',yards_gained:4,touchdown:0,field_goal_attempt:0,qtr:1,rusher_player_id:'r1',rusher_player_name:'Back One',down:1,...more});
  const cols=['game_id','season_type','posteam','play_type','yards_gained','yardline_100','qtr','game_seconds_remaining','fixed_drive','fixed_drive_result','td_team','touchdown','field_goal_attempt','field_goal_result','passer_player_id','receiver_player_id','rusher_player_id','rusher_player_name','td_player_id',
    'air_yards','yards_after_catch','complete_pass','success','epa','pass_location','run_location','return_touchdown','desc','down'];
  await put('nfl-2026.csv.gz',gzipSync(csv(cols,[pbp('2026_18_NYJ_BUF','REG'),pbp('2026_19_PIT_BUF','POST'),pbp('2026_19_PIT_BUF','PRE')])));
  await put('nfl-roster-2026.csv',csv(['gsis_id','full_name','position','headshot_url'],[{gsis_id:'r1',full_name:'Back One',position:'RB'}]));
  await put('nfl-snaps-2026.csv',csv(['game_id','game_type','team','player','position','offense_pct','defense_pct'],
    [{game_id:'2026_19_PIT_BUF',game_type:'WC',team:'BUF',player:'Back One',position:'HB',offense_pct:.5,defense_pct:0}]));
  const rows=[game(2025,19,'LA','CAR','WC'),game(2026,18,'NYJ','BUF','REG'),game(2026,18,'KC','LV','REG'),game(2026,19,'PIT','BUF','WC'),game(2026,22,'BUF','DET','SB',{location:'Neutral'}),game(2026,0,'A','B','PRE')];
  const open=await run(rows);
  assert.deepEqual(open.map(g=>[g.id,g.type,g.tbd,g.neutral]),[['2026_18_NYJ_BUF',undefined,true,undefined],['2026_18_KC_LV',undefined,true,undefined],
    ['2026_19_PIT_BUF','WC',undefined,undefined],['2026_22_BUF_DET','SB',undefined,true]]);
  const read=async f=>JSON.parse(await readFile(join(dir,'site/data',f),'utf8'));
  assert.deepEqual(Object.entries((await read('nfl-2026.json')).events).map(([id,p])=>[id,p.length]),[['2026_18_NYJ_BUF',1],['2026_19_PIT_BUF',1]]);
  assert.deepEqual((await read('nfl-extra-2026.json')).snaps,{'2026_19_PIT_BUF':{BUF:[['Back One','RB',.5,0]]}});
  rows[1].gametime='16:30';
  assert.ok((await run(rows)).every(g=>!g.tbd),'once the times differ they are real');
});
test('playoff weeks have names, and an unset kickoff says so',()=>{
  assert.deepEqual([18,19,20,21,22,null].map(nflWeekName),['Week 18','Wild Card','Divisional Round','Conference Championships','Super Bowl','Week —']);
  assert.equal(et({time:'13:00',tbd:true}),'Time TBD');assert.equal(et({time:'13:00'}),'1:00 PM');
});
test('ESPN moves a kickoff to another day and time; an untimed game is marked; finished games are left alone',()=>{
  const g=(espn,more={})=>({id:espn,espn,date:'2027-01-10',time:'13:00',tbd:true,...more});
  const event=(id,date,timeValid=true)=>({id,date,competitions:[{timeValid}]});
  const games=[g('1'),g('2',{tbd:undefined}),g('3',{sa:1,sh:0}),g('4')];
  assert.equal(syncKickoffs(games,[event('1','2027-01-10T01:15Z'),event('2','2027-01-10T05:00Z',false),event('3','2027-01-11T01:15Z')]),2);
  assert.deepEqual(games.map(x=>[x.date,x.time,!!x.tbd]),[['2027-01-09','20:15',false],['2027-01-10','13:00',true],['2027-01-10','13:00',true],['2027-01-10','13:00',true]]);
});
test('playoff projections come from Sleeper’s own postseason weeks and keep GOING’s week number',()=>{
  const row=(season_type,week)=>({company:'rotowire',category:'proj',season_type,season:'2026',week,team:'BUF',opponent:'PIT',date:'2027-01-16',updated_at:1,
    player:{first_name:'A',last_name:'B',position:'RB'},stats:{rush_yd:60}});
  assert.equal(parseSleeperNfl([row('post',1)],2026,19,2).week,19);
  assert.equal(parseSleeperNfl([row('regular',19)],2026,19,2),null);
  assert.equal(parseSleeperNfl([row('regular',18)],2026,18,2).week,18);
});
test('player lines follow the official rules: kneels and spikes count, sacks and two-point tries do not',()=>{
  const play=(type,more)=>Object.assign(Array(29).fill(0),{0:'BUF',1:type,8:'',9:'',10:'',11:'',12:'',24:1,...more});
  const plays=[play('run',{12:'qb',2:9}),play('qb_kneel',{12:'qb',2:-1}),play('run',{12:'qb',2:2,3:2,24:null}),
    play('pass',{10:'qb',11:'wr',15:1,2:12}),play('qb_spike',{10:'qb'}),play('pass',{10:'qb',28:1,2:-7}),play('pass',{10:'qb',11:'wr',15:1,2:2,3:2,24:null})];
  assert.deepEqual([plays.filter(isRush).length,plays.filter(isPass).length,plays.filter(isTarget).length],[2,2,1]);
  const qb=playerGame(plays,'qb').values, wr=playerGame(plays,'wr').values;
  assert.deepEqual([qb.Rushing,qb['Rush Attempts'],qb.Passing,qb['Pass Attempts'],qb.Completions,wr.Receptions,wr.Receiving],[8,2,12,2,1,1,12]);
});
test('a schedule with no game ahead in the season is a problem, except right after a round',()=>{
  const g=(date,time='13:00')=>({date,time}), at=Date.parse;
  const upTo18=[g('2027-01-03'),g('2027-01-10','20:20')];
  assert.equal(nflScheduleProblem(upTo18,at('2027-01-11T15:00Z')).length,0);
  assert.equal(nflScheduleProblem(upTo18,at('2027-01-12T18:00Z')).length,1);
  assert.equal(nflScheduleProblem([...upTo18,g('2027-02-14','18:30')],at('2027-02-01T18:00Z')).length,0,'two weeks before the Super Bowl');
  assert.equal(nflScheduleProblem(upTo18,at('2027-06-01T18:00Z')).length,0);
});
