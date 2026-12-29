import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {moved,routes} from '../site/config.mjs';
import {loaders,views} from '../site/views.mjs';
import {current as S,keep,local,store} from '../site/ui.mjs';
import {emptySeason} from '../site/season.mjs';

const own=new Set(['home','updates','myplays','market-watch']);
test('every page in the view table names a real module, data function and page function',async()=>{
  const ids=new Set(routes.map(r=>r.id));
  for(const [id,view] of Object.entries(views)){
    assert.ok(ids.has(id),id+' has no route');
    const code=await loaders[view.module]();
    assert.equal(typeof code[view.page],'function',id+' page');
    if(view.load){
      assert.equal(typeof code[view.load],'function',id+' load');
      assert.ok(view.key&&view.name,id);
      assert.equal(!!view.every,!!view.stamp&&id!=='payout-builder',id+' refresh');
    }
  }
});
test('every route has something that draws it',async()=>{
  for(const r of routes){
    if(views[r.id]||own.has(r.id)||r.sport==='going'&&r.id==='home')continue;
    assert.ok(loaders[r.sport]||['cbb','cwb','fbs'].includes(r.sport),r.path);
  }
  assert.ok(!routes.some(r=>r.id==='gta-special'));
  assert.equal(moved['gta6-special.html'],'updates.html','old links to the GTA page still land somewhere');
});
test('pages open on an empty new season instead of failing',async()=>{
  const saved={...S};
  try{
    for(const [sport,year,files] of [['nba',2027,2],['nhl',2026,2]]){
      const [archive,shots]=Object.values(emptySeason[sport](year));
      const {page}=await loaders[sport]();
      for(const route of routes.filter(r=>r.sport===sport)){
        // Pages with their own code or feeds are covered above and by their own tests.
        if(views[route.id]||/-models$|jackpot|parlays|sgp|spots|fair|lab|roles|market-watch|court|prop-leans|tracker|ensemble/.test(route.id))continue;
        const {viewSetup}=await import('../site/config.mjs');
        Object.assign(S,{route,f:viewSetup(route,''),sort:null,day:'2026-10-02',data:{...archive,shots,model:null},games:[],game:null,odds:[],injuries:{},lineups:{},hoops:2027,ice:2026});
        assert.equal(typeof page(),'string',route.path);
      }
    }
  }finally{for(const k of Object.keys(S))delete S[k];Object.assign(S,saved);}
});

const withStorage=(value,run)=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,...value});
  try{run();}finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;}
};
test('damaged or wrong saved values count as not saved',()=>{
  const data={};
  withStorage({value:{getItem:k=>data[k]??null,setItem:(k,v)=>{data[k]=v;}}},()=>{
    data['suite:plays']='{"not":"a list"}';assert.deepEqual(local('plays',[]),[]);
    data['suite:plays']='[null,{"id":1}]';assert.deepEqual(local('plays',[]),[{id:1}]);
    data['suite:plays']='{broken';assert.deepEqual(local('plays',[]),[]);
    data['suite:picks']='[1]';assert.deepEqual(local('picks',{}),{});
    data['suite:theme']='"light"';assert.equal(local('theme','dark'),'light');
    assert.equal(store('theme','dark'),true);assert.equal(local('theme','light'),'dark');
  });
});
test('a browser that blocks storage does not break the page',()=>{
  withStorage({get(){throw new Error('blocked');}},()=>{
    assert.deepEqual(local('plays',[]),[]);
    assert.equal(store('plays',[]),false);
    assert.throws(()=>keep('plays',[]));
  });
});
test('no page saves outside a guard',async()=>{
  const {readdir}=await import('node:fs/promises');
  const dir=new URL('../site/',import.meta.url);
  for(const file of (await readdir(dir)).filter(f=>f.endsWith('.mjs')&&f!=='ui.mjs')){
    const src=await readFile(new URL(file,dir),'utf8');
    for(const line of src.split('\n'))if(/(^|[^\w.])keep\(/.test(line)&&!/try\s*\{/.test(line)&&!/write:tickets/.test(line))
      assert.fail(file+': use store() or a try block: '+line.trim().slice(0,100));
  }
});
