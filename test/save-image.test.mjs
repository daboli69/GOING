import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const src=await readFile(new URL('../site/save-image.mjs',import.meta.url),'utf8');
// The page modules need a browser, so the two pure helpers are read on their own.
const pure=new Function(src.slice(src.indexOf('export function gradientParts'),src.indexOf('function boxPath')).replace('export ','')+src.slice(src.indexOf('const espnNhl'),src.indexOf('const load=async')).replace('export ','')+';return {gradientParts,drawable};')();
test('gradients are read the way browsers report them',()=>{
  const {angle,stops}=pure.gradientParts('linear-gradient(90deg, rgba(1, 2, 3, 0.5) 0%, rgb(4, 5, 6), color(srgb 0.1 0.2 0.3) 100%)');
  assert.equal(angle,90);assert.deepEqual(stops.map(s=>s.at),[0,.5,1]);assert.equal(stops[0].color,'rgba(1, 2, 3, 0.5)');
  assert.equal(pure.gradientParts('linear-gradient(rgb(1, 1, 1), rgb(2, 2, 2))').angle,180);
  for(const x of ['none','url("a.png")','radial-gradient(red, blue)','linear-gradient(red 0px, blue 3px)','linear-gradient(red, blue), linear-gradient(red, blue)'])assert.equal(pure.gradientParts(x),null,x);
});
test('NHL logos come from a copy that may be drawn',()=>{
  assert.match(pure.drawable('https://assets.nhle.com/logos/nhl/svg/TBL_dark.svg'),/nhl\/500\/tb\.png/);assert.equal(pure.drawable('/books/fanatics.png'),'/books/fanatics.png');
});
