import test from 'node:test';
import assert from 'node:assert/strict';
import {reloadStalePage} from '../site/ui.mjs';

test('a page from an older build reloads once for each new build',()=>{
  const saved=new Map(), storage=()=>({getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v)});
  const page=v=>({querySelector:()=>({src:'https://x/app.mjs'+(v?'?v='+v:'')})});
  let reloads=0;
  const run=(module,doc,store=storage)=>reloadStalePage('https://x/ui.mjs'+(module?'?v='+module:''),doc,store,()=>reloads++);
  assert.equal(run('aaa',page('aaa')),false);
  assert.equal(run('',page('')),false,'local files carry no version');
  assert.equal(run('bbb',page('aaa')),true);
  assert.equal(run('bbb',page('aaa')),false,'the same build never reloads twice');
  assert.equal(run('ccc',page('aaa')),true);
  assert.equal(run('ddd',page('aaa'),()=>{throw new Error('blocked');}),false,'no storage, no reload');
  assert.equal(reloads,2);
});
