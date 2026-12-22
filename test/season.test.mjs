import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {emptySeason,nhlTag,seasonFor} from '../site/season.mjs';
import {ensureSeasons} from '../scripts/season-files.mjs';
import {lineupPage} from '../scripts/lineups.mjs';

test('each sport changes season on its own date',()=>{
  const all=day=>['nfl','nhl','nba'].map(s=>seasonFor(s,day));
  assert.deepEqual(all('2026-08-31'),[2025,2025,2026]);
  assert.deepEqual(all('2026-09-01'),[2026,2025,2026]);
  assert.deepEqual(all('2026-09-29'),[2026,2026,2026],'the NHL opened September 29, 2026');
  assert.deepEqual(all('2026-10-01'),[2026,2026,2027]);
  assert.deepEqual(all('2026-12-31'),all('2027-01-01'),'New Year changes nothing');
  assert.deepEqual(all('2027-08-31'),[2026,2026,2027]);
  assert.equal(nhlTag(2026),'20262027');
  assert.equal(lineupPage(2026),'https://www.nhl.com/news/nhl-lineup-projections-2026-27-season');
});
test('a new season opens with an empty archive, and only then',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-season-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  assert.deepEqual(await ensureSeasons(dir,'2026-10-02'),[],'nothing without last season');
  await writeFile(join(dir,'nba-2026.json'),JSON.stringify({teams:{1:'BOS'},pg:{x:1}}));
  await writeFile(join(dir,'nfl-2025.json'),'{}');
  assert.deepEqual(await ensureSeasons(dir,'2026-12-10'),[],'a file missing in mid season is a failure, not a new season');
  assert.deepEqual((await ensureSeasons(dir,'2026-10-02')).sort(),['nba-2027.json','nba-shots-2027.json','nfl-2026.json']);
  const nba=JSON.parse(await readFile(join(dir,'nba-2027.json'),'utf8'));
  assert.deepEqual(nba,{...emptySeason.nba(2027)['nba-2027.json'],teams:{1:'BOS'}});
  await writeFile(join(dir,'nfl-2026.json'),'{"events":{"g":[]}}');
  assert.deepEqual(await ensureSeasons(dir,'2026-10-02'),[],'existing files are left alone');
  assert.match(await readFile(join(dir,'nfl-2026.json'),'utf8'),/"g"/);
  assert.equal((await readdir(dir)).length,5);
});
