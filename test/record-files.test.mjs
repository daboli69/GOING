// The pick record on disk: a stopped save never leaves half a record, and a month's last pick can leave it for good.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cp,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {day,root,slate,track,write} from './fixtures/capture-slate.mjs';
import {recoverRecord,saveRecord} from '../scripts/record-files.mjs';

const later=day+'T16:00:00Z', stopper=pathToFileURL(join(root,'test/fixtures/stop-at-write.mjs')).href;
async function temp(t){const dir=await mkdtemp(join(tmpdir(),'going-record-'));t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
async function contents(dir){const out={};for(const f of (await readdir(dir)).sort())out[f]=await readFile(join(dir,f),'utf8');return out;}
const fresh=files=>({...files,'live/manifest.json':{updated:day+'T15:50:00Z',missing:[]}});
function stopped(dir,step){
  return spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/frozen-clock.mjs')).href,'--import',stopper,join(root,'scripts/track.mjs')],
    {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:later,STOP_AT:String(step)}});
}

test('the tracker stopped at any step of its save leaves the whole old record or the whole new one',async t=>{
  const files=slate(['nba','nfl']),base=await temp(t);
  await write(base,files);assert.equal((await track(base)).status,0);
  // An hour later prices moved in both months, so two month files and the index have to change together.
  for(const f of ['live/odds-nba-'+day+'.json','live/odds-nfl.json'])for(const q of files[f])if(q.over)q.over='+177';
  await write(base,fresh(files));
  const old=await contents(join(base,'tracker')), copy=async()=>{const dir=await temp(t);await cp(base,dir,{recursive:true});return dir;};
  const whole=await copy(),done=stopped(whole,1e9);
  assert.equal(done.status,0,done.stderr);
  const next=await contents(join(whole,'tracker')),steps=+done.stdout.match(/write steps (\d+)/)[1];
  assert.deepEqual(Object.keys(next),['index.json','picks-2026-12.json','picks-2027-01.json']);
  assert.ok(Object.keys(old).every(f=>old[f]!==next[f])&&steps>=12,steps+' steps');
  const ends={old:0,new:0};
  for(let step=1;step<=steps;step++){
    const dir=await copy(),run=stopped(dir,step),place=join(dir,'tracker');
    assert.equal(run.signal,'SIGKILL','step '+step);
    // Whatever the moment, no record file on its own is cut short.
    for(const [f,text] of Object.entries(await contents(place)))if(f.endsWith('.json'))assert.ok([old[f],next[f]].includes(text),'step '+step+' '+f);
    // As tracker-store.sh does before it saves.
    const fix=spawnSync(process.execPath,[join(root,'scripts/record-files.mjs'),'recover',place],{encoding:'utf8'});
    assert.equal(fix.status,0,fix.stderr);
    const after=await contents(place), end=JSON.stringify(after)===JSON.stringify(old)?'old':JSON.stringify(after)===JSON.stringify(next)?'new':'mixed';
    assert.notEqual(end,'mixed','step '+step);
    ends[end]++;
  }
  assert.ok(ends.old>3&&ends.new>3,JSON.stringify(ends));
});

test('the next run finishes an interrupted save by itself',async t=>{
  const files=slate(['nba']),dir=await temp(t),place=join(dir,'tracker');
  await write(dir,files);const first=await track(dir);
  const name='picks-2026-12.json',rows=[...first.picks.values()],moved=rows.map((p,i)=>i?p:{...p,first:{...p.first,odds:'+999'}});
  await writeFile(join(place,name+'.new'),JSON.stringify(moved));await writeFile(join(place,'record.commit'),JSON.stringify([name]));
  await writeFile(join(place,'index.json.new'),'{"half');
  const run=await track(dir);
  assert.equal(run.status,0,run.out);
  assert.match(run.out,/an interrupted save of the record was finished/);
  assert.equal(run.picks.get(rows[0].k).first.odds,'+999');
  assert.deepEqual(Object.keys(await contents(place)),['index.json',name]);
});

test('saving writes only what changed, and recovering twice is harmless',async t=>{
  const dir=await temp(t);
  assert.deepEqual(await saveRecord(dir,{'a.json':'1','b.json':'2'}),['a.json','b.json']);
  assert.deepEqual(await saveRecord(dir,{'a.json':'1','b.json':'3'}),['b.json']);
  assert.deepEqual(await saveRecord(dir,{'a.json':'1','b.json':'3'}),[]);
  await writeFile(join(dir,'other.json.tmp'),'another script');
  assert.deepEqual([await recoverRecord(dir),await recoverRecord(dir)],[null,null]);
  assert.deepEqual(await contents(dir),{'a.json':'1','b.json':'3','other.json.tmp':'another script'});
  assert.equal(await recoverRecord(join(dir,'none')),null);
});

test('the last pick of a month leaves that month for good',async t=>{
  const files=slate(['nfl']),dir=await temp(t),name='picks-2027-01.json';
  await write(dir,files);
  const before=await track(dir);
  assert.deepEqual(before.index.months,['2027-01']);
  const kept=files['live/odds-nfl.json'];
  // Every line is taken down except one that no tool uses.
  files['live/odds-nfl.json']=[{...kept[0],market:'Receptions'}];
  await write(dir,fresh(files));
  const after=await track(dir,{at:later});
  assert.match(after.out,new RegExp(before.picks.size+' pulled lines dropped'));
  assert.equal(await readFile(join(dir,'tracker',name),'utf8'),'[]','emptied, not left with the old picks');
  assert.deepEqual([after.index.months,after.index.picks],[[],0]);
  const again=await track(dir,{at:later});
  assert.deepEqual([again.picks.size,again.index.picks],[0,0],'they do not come back');
  files['live/odds-nfl.json']=kept;await write(dir,fresh(files));
  const back=await track(dir,{at:later});
  assert.deepEqual([[...back.picks.keys()].sort(),back.index.months],[[...before.picks.keys()].sort(),['2027-01']],'posted again, recorded again');
});

test('a damaged month file stops the run before anything is written, and other months are not rewritten',async t=>{
  const files=slate(['nba']),dir=await temp(t),place=join(dir,'tracker');
  await write(dir,files);await track(dir);
  await writeFile(join(place,'picks-2026-10.json'),'[{"k":"nba|2026-10-3');
  const before=await contents(place),run=await track(dir,{at:later}).catch(()=>null);
  assert.equal(run,null,'the helper cannot read the damaged month either');
  assert.deepEqual(await contents(place),before);
});

test('a log that cannot be read is reported and never replaced by an empty one',async t=>{
  const files=slate(['nhl']),dir=await temp(t),log=join(dir,'tracker','nhl-ensemble.json');
  await write(dir,files);await mkdir(join(dir,'tracker'));await writeFile(log,'{"games":{"1":');
  const run=await track(dir);
  assert.equal(run.status,0,run.out);
  assert.equal(await readFile(log,'utf8'),'{"games":{"1":');
  assert.ok(run.picks.size>0,'picks are still recorded');
  assert.deepEqual(run.index.capture.problems.map(p=>p.key),['nhl-ensemble.json']);
});

test('the store finishes an interrupted save before it uploads, and a restore clears what was left of one',async t=>{
  // A stand-in for `gh`: the working copy is a folder, and the tracker branch was committed just now.
  const dir=await temp(t),bin=join(dir,'bin'),shelf=join(dir,'shelf'),place=join(dir,'tracker');
  for(const d of [bin,shelf,place])await mkdir(d);
  await writeFile(join(bin,'gh'),`#!/usr/bin/env bash
case "$1 $2" in
  "api "*) date -u +%Y-%m-%dT%H:%M:%SZ -d "\${BRANCH_AT:-now}";;
  "release upload") cp "$4" "$SHELF"/;;
  "release view") if [[ "$*" == *--jq* ]]; then ls "$SHELF"; else echo '{}'; fi;;
  "release download") while [ $# -gt 0 ]; do case "$1" in --pattern) n=$2;; --dir) d=$2;; esac; shift; done; cp "$SHELF/$n" "$d"/;;
esac`,{mode:0o755});
  const store=(mode,env={})=>spawnSync('bash',[join(root,'scripts/tracker-store.sh'),mode,place],{encoding:'utf8',env:{...process.env,PATH:bin+':'+process.env.PATH,SHELF:shelf,GITHUB_REPOSITORY:'x/y',RUNNER_TEMP:dir,...env}});
  await writeFile(join(place,'picks-2026-12.json'),'["old"]');await writeFile(join(place,'index.json'),'{"new":1}');
  await writeFile(join(place,'picks-2026-12.json.new'),'["new"]');await writeFile(join(place,'record.commit'),'["picks-2026-12.json","index.json"]');
  const saved=store('save');
  assert.equal(saved.status,0,saved.stderr);
  assert.match(saved.stdout,/interrupted save of the pick record was finished/);
  await writeFile(join(place,'picks-2026-12.json'),'["local"]');
  await writeFile(join(place,'picks-2026-12.json.new'),'["stale"]');await writeFile(join(place,'record.commit'),'["picks-2026-12.json"]');
  const restored=store('restore',{BRANCH_AT:'yesterday'});
  assert.equal(restored.status,0,restored.stderr);
  assert.deepEqual(await contents(place),{'index.json':'{"new":1}','picks-2026-12.json':'["new"]'});
});
