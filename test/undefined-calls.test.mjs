// Every function a module calls must be declared, imported or a known global. A missing import only fails when the
// branch runs (the Jackpot's schedule-spot line broke the page on the first slate with a spot), so check statically.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
// acorn is a dev dependency; without it (npm ci skipped) the check is skipped rather than blocking a deploy.
const tools=await Promise.all([import('acorn'),import('acorn-walk')]).catch(()=>null);
const parse=tools?.[0].parse, full=tools?.[1].full;

const BROWSER=['window','document','navigator','location','history','localStorage','sessionStorage','requestAnimationFrame',
  'cancelAnimationFrame','getComputedStyle','matchMedia','alert','confirm','prompt','open','scrollTo','addEventListener',
  'removeEventListener','IntersectionObserver','ResizeObserver','MutationObserver','Image','Blob','File','FileReader',
  'createImageBitmap','OffscreenCanvas','indexedDB','caches','CustomEvent','Event','DOMParser','XMLSerializer','Worker',
  'BroadcastChannel','Notification','requestIdleCallback','HTMLElement','FormData','print','close','focus','gtag','dataLayer'];
const known=new Set([...Object.getOwnPropertyNames(globalThis),...BROWSER]);

function undefinedCalls(src){
  const ast=parse(src,{ecmaVersion:'latest',sourceType:'module'});
  const declared=new Set();
  const addPattern=p=>{
    if(!p)return;
    if(p.type==='Identifier')declared.add(p.name);
    else if(p.type==='ObjectPattern')p.properties.forEach(x=>addPattern(x.type==='RestElement'?x.argument:x.value));
    else if(p.type==='ArrayPattern')p.elements.forEach(addPattern);
    else if(p.type==='AssignmentPattern')addPattern(p.left);
    else if(p.type==='RestElement')addPattern(p.argument);
  };
  const calls=[];
  full(ast,n=>{
    if(n.type==='ImportSpecifier'||n.type==='ImportDefaultSpecifier'||n.type==='ImportNamespaceSpecifier')declared.add(n.local.name);
    else if(n.type==='VariableDeclarator')addPattern(n.id);
    else if(/Function/.test(n.type)){if(n.id)declared.add(n.id.name);n.params.forEach(addPattern);}
    else if(n.type==='ClassDeclaration'&&n.id)declared.add(n.id.name);
    else if(n.type==='CatchClause')addPattern(n.param);
    else if(n.type==='CallExpression'&&n.callee.type==='Identifier')calls.push(n.callee.name);
  });
  return [...new Set(calls.filter(c=>!declared.has(c)&&!known.has(c)))];
}

for(const dir of ['site','scripts']){
  test(`${dir}: every called function is declared or imported`,{skip:tools?false:'acorn is not installed'},()=>{
    const bad={};
    for(const f of readdirSync(dir).filter(f=>f.endsWith('.mjs'))){
      const src=readFileSync(dir+'/'+f,'utf8');
      // Generated verbatim copies of another project's code (yard-engine.mjs) are not ours to fix.
      if(src.startsWith('// GENERATED'))continue;
      const missing=undefinedCalls(src);
      if(missing.length)bad[f]=missing;
    }
    assert.deepEqual(bad,{});
  });
}
