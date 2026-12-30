// The records the tracker makes from one frozen night, field by field. test/fixtures/capture-golden.json was written by the
// tracker as it was before picks were separated from the pages (main at b9b343f), when it read them out of the drawn HTML.
// A difference here means a pick, a price, a projection or an identity key changed. Regenerate it only for a change you intend:
//   GOING_GOLDEN=write node --test test/pick-capture-golden.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {slate,track,write} from './fixtures/capture-slate.mjs';

const golden=new URL('./fixtures/capture-golden.json',import.meta.url);
test('every captured NBA, NHL and NFL record matches the original tracker field by field',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-golden-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await write(dir,slate());
  const run=await track(dir);
  assert.equal(run.status,0,run.out);
  const got=[...run.picks.values()];
  if(process.env.GOING_GOLDEN==='write')await writeFile(golden,'[\n'+got.map(p=>JSON.stringify(p)).join(',\n')+'\n]\n');
  const want=JSON.parse(await readFile(golden,'utf8'));
  assert.deepEqual(got.map(p=>p.k),want.map(p=>p.k));
  for(const [i,p] of got.entries())assert.deepEqual(p,want[i]);
});
