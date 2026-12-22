import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {readLegTracker,saveLegTracker} from '../scripts/leg-tracker-storage.mjs';
import {publishTrackerHistory} from '../scripts/tracker-history.mjs';
import {readData} from '../scripts/read-data.mjs';
import {trackerFeed} from '../site/tracker-feed.mjs';
import {trackerFiles} from '../site/tracker-layout.mjs';

test('NBA tracker migrates monthly data to bounded daily files and publishes all original records',async t=>{
  const root=resolve(tmpdir()), dir=await mkdtemp(join(root,'going-nba-tracker-'));
  assert.equal(dirname(dir),root);
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const november='2026-11', first=november+'-01', second=november+'-02', indexName='parlay-legs-index.json';
  const row=(date,k)=>({k,date,tip:date+'T20:00:00Z',result:k%2?'won':'lost',note:'é'.repeat(25)});
  const original=[row(first,1),row(first,2),row(first,3),row(second,4),row(second,5)].map(r=>({...r,k:String(r.k)}));
  const metadata={updated:'2026-11-03T08:00:00Z',finalChecks:{existing:{confirmed:true}}};
  await writeFile(join(dir,'parlay-legs-'+november+'.json'),JSON.stringify(original));
  await writeFile(join(dir,indexName),JSON.stringify({...metadata,months:[november],count:original.length}));

  const state=await readLegTracker(dir);
  await saveLegTracker(dir,state,metadata,{limit:230});
  assert.ok(!(await readdir(dir)).includes('parlay-legs-'+november+'.json'));
  const migrated=await readLegTracker(dir);
  assert.deepEqual([...migrated.store.values()],original);
  assert.ok(migrated.files.length>=3);
  for(const {stem} of migrated.files)assert.ok((await stat(join(dir,stem+'.json'))).size<=230);
  assert.deepEqual(migrated.previous.finalChecks,metadata.finalChecks);

  const untouched=migrated.files.find(file=>file.key.startsWith(second)), closed=join(dir,untouched.stem+'.json');
  const oldTime=(await stat(closed)).mtimeMs;
  const added={...row(first,6),k:'6'};
  migrated.store.set(added.k,added);
  migrated.changed.add(first);
  await saveLegTracker(dir,migrated,metadata,{limit:230});
  assert.equal((await stat(closed)).mtimeMs,oldTime);

  await publishTrackerHistory(dir);
  const index=JSON.parse(await readFile(join(dir,indexName),'utf8'));
  const files=trackerFiles(index,'parlay-legs');
  for(const file of files)assert.ok((JSON.stringify(await readData(join(dir,file.file)))).length>0);
  assert.ok(!(await readdir(dir)).includes(untouched.stem+'.json'));
  const load=trackerFeed('parlay-legs',undefined,async url=>{
    const path=url.includes('/history/')?'history/'+basename(url):basename(url);
    return readData(join(dir,path));
  });
  const published=await load();
  assert.equal(published.notice,'');
  assert.deepEqual(published.rows.sort((a,b)=>Number(a.k)-Number(b.k)),[...original,added]);
});
