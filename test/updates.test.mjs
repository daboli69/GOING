import test from 'node:test';
import assert from 'node:assert/strict';
import {UPDATES,latest} from '../site/updates.mjs';
import {routes} from '../site/config.mjs';

test('site updates: newest first, unique versions, every link opens a real page', ()=>{
  assert.equal(latest,UPDATES[0]);
  const dates=UPDATES.map(u=>u.date);
  assert.deepEqual([...dates].sort().reverse(),dates,'newest first');
  assert.equal(new Set(UPDATES.map(u=>u.version)).size,UPDATES.length);
  const paths=new Set(routes.map(r=>r.path.replace(/#.*/,'')));
  for(const u of UPDATES)for(const [area,text,path] of u.items){
    assert.ok(area&&text.length>10);
    if(path!=null)assert.ok(paths.has(path),'no page at '+path);
  }
  assert.ok(routes.some(r=>r.id==='updates'&&r.path==='updates.html'));
});
