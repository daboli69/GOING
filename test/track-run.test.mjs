import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
test('the tracker captures a pick before kickoff, keeps it, and grades it from the final score',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-track-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'models'));
  const put=(name,x)=>writeFile(join(dir,name),JSON.stringify(x));
  const kick='2026-11-15T18:00:00Z',id='2026_10_BUF_MIA';
  const feed=(p,score=null)=>({games:[{game_id:id,home_team:'MIA',away_team:'BUF',kickoff_utc:kick,final_score:score,
    market:{at_forecast:{home_moneyline:130,away_moneyline:-150}},
    forecast:{champion:{p_home:p},models:[{key:'xgboost',label:'XGBoost',p_home:.6}]}}]});
  const run=now=>{
    const r=spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/no-network.mjs')).href,join(root,'scripts/track.mjs')],
      {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:now}});
    assert.equal(r.status,0,r.stderr);
  };
  const picks=async()=>Object.fromEntries(JSON.parse(await readFile(join(dir,'tracker/picks-2026-11.json'),'utf8')).map(p=>[p.id,p]));
  await put('models/nfl.json',feed(.4));
  run('2026-11-15T12:00:00Z');
  let saved=await picks();
  assert.deepEqual([saved.champion.side,saved.champion.odds,saved.champion.result],['BUF',-150,undefined]);
  assert.equal(saved.xgboost.side,'MIA');

  await put('models/nfl.json',feed(.9));
  run('2026-11-15T18:30:00Z');
  saved=await picks();
  assert.equal(saved.champion.side,'BUF','nothing changes after kickoff');

  await put('models/nfl.json',feed(.9,{away:24,home:20}));
  run('2026-11-16T12:00:00Z');
  saved=await picks();
  assert.deepEqual([saved.champion.result,saved.champion.value,saved.xgboost.result],['won','BUF 24, MIA 20','lost']);
  const index=JSON.parse(await readFile(join(dir,'tracker/index.json'),'utf8'));
  assert.deepEqual([index.picks,index.pending,index.graded],[2,0,2]);
});
