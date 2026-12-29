import test from 'node:test';
import assert from 'node:assert/strict';
import {boards,CONDITIONS,kingBoard,kingSlate,leadChances,sneaky} from '../site/nba-king-core.mjs';
import tested from '../site/nba-king-trends-data.mjs';
import {homeSpread,kingTrends,targetsBox,totalsBox} from '../site/nba-king-trends.mjs';
import {current as S} from '../site/ui.mjs';

const teams=['BOS','NY','LAL','GS','MIA','DAL'], day=i=>`2026-12-${String(i+1).padStart(2,'0')}`;
const log=(t,o,i,min,p,a,r)=>['g'+i+[t,o].sort().join(''),day(i),t,o,'home',min,p,2,a,r,15];
const players=teams.flatMap((t,n)=>['Star','Second','Third'].map((s,j)=>({id:t+j,name:s+' '+t,pos:['G','F','C'][j],team:t,logs:[...Array(12)].map((_,i)=>log(t,teams[(n+3)%6],i,34-3*j,30-7*j+(i%3)*2+n/10,6-j,5+2*j))})));
const games=[0,1,2].map(i=>({id:'x'+i,a:teams[i],h:teams[i+3],spread:[-2,-11,5][i],total:[235,220,226][i]}));
const slate=(x={})=>kingSlate({date:'2026-12-14',players,games,...x});

test('chances add up to one and favor the higher projection',()=>{
  const c=leadChances([40,35,20],x=>x,()=>9);assert.ok(Math.abs(c.reduce((a,b)=>a+b)-1)<1e-9);assert.ok(c[0]>c[1]&&c[1]>c[2]);
  assert.ok(Math.abs(leadChances([30,30],x=>x,()=>8)[0]-.5)<1e-6);
});
test('a star who is out leaves the field, and his teammates get the trend',()=>{
  const all=slate(), hurt=slate({playing:p=>p.id!=='BOS0'}), of=(s,id)=>s.rows.find(r=>r.id===id), has=(r,id)=>CONDITIONS.find(c=>c.id===id).test(r,'pra');
  assert.equal(of(hurt,'BOS0'),undefined);assert.equal(hurt.out.BOS[0].name,'Star BOS');assert.ok(hurt.out.BOS[0].fresh);
  assert.ok(has(of(hurt,'BOS1'),'star')&&!has(of(all,'BOS1'),'star'));assert.ok(has(of(hurt,'GS0'),'foe'),'the opponent is told too');
  assert.equal(of(all,'GS0').spread,-2);assert.equal(of(all,'BOS0').spread,2);assert.ok(has(of(all,'BOS0'),'close')&&has(of(all,'BOS0'),'top'));
  const rise=id=>s=>kingBoard(s,'pra',tested.boards.pra).find(r=>r.id===id);
  assert.ok(rise('BOS1')(hurt).chance>rise('BOS1')(all).chance);
  assert.ok(sneaky(kingBoard(hurt,'pra',tested.boards.pra)).every(r=>r.place>5&&r.chance>r.base));
});
test('betting lines take over most of the projection',()=>{
  const r=slate({linesFor:p=>p.id==='NY2'?{Points:40,Rebounds:12,Assists:8}:null}).rows.find(r=>r.id==='NY2'), was=slate().rows.find(r=>r.id==='NY2');
  assert.ok(Math.abs(r.s.pra.proj-(.75*60+.25*was.s.pra.proj))<1e-9);assert.equal(kingBoard(slate(),'pra',tested.boards.pra)[0].lined,false);
});
test('every condition has a tested result and a weight on every board, and the page draws them',()=>{
  for(const k in boards){const b=tested.boards[k];assert.deepEqual(b.trends.map(t=>t.id),CONDITIONS.map(c=>c.id));assert.ok(CONDITIONS.every(c=>Number.isFinite(b.weights[c.id])));}
  assert.equal(homeSpread({h:'BOS',odds:{details:'NY -3.5'}}),3.5);assert.equal(homeSpread({h:'BOS',odds:{details:'BOS -3.5'}}),-3.5);assert.equal(homeSpread({h:'BOS'}),undefined);
  for(const label of Object.values(boards)){S.f={kingBoard:label};const html=kingTrends({date:'2026-12-14',players,games:games.map(g=>({...g,odds:{details:g.h+' '+g.spread,total:g.total}})),out:()=>false,lines:()=>null});
    assert.match(html,/(Star|Third) \w+<\/strong>/);assert.match(html,/Held up/);assert.match(html,/What Goes With a Big Night/);assert.doesNotMatch(html,/undefined|NaN/);}
  assert.match(kingTrends({date:'2026-12-14',players,games:[],out:()=>false,lines:()=>null}),/No slate/);
});
test('over/under leans name the players they suit, count the record and stay away from other days',()=>{
  S.route={sport:'nba',id:'court'};
  const g=(id,lean,x={})=>({id,date:'2026-12-29',a:'BOS',h:'NY',total:220.5,size:lean?1.3:.2,lean,strong:!!lean,parts:{score:1,players:-.5,schedule:2},...x});
  const file={games:{1:g('1','Over'),2:g('2',null),3:g('3','Under',{won:true,points:201}),4:g('4','Over',{date:'2026-12-28'})},record:{all:{w:1,l:0,units:.91}}};
  const board=[{game:'1',name:'Big Star'},{game:'3',name:'Glass Man'}], html=totalsBox(file,'2026-12-29','pra',board), reb=totalsBox(file,'2026-12-29','reb',board);
  assert.equal(html.split('<li>').length-1,3);
  assert.match(html,/team scoring, line and schedule\. Suits a big PRA night from Big Star/);assert.match(html,/Goes against a big PRA night from Glass Man/);assert.match(html,/No lean/);assert.match(html,/ended 201/);assert.match(html,/1-0, \+0\.9 units/);
  assert.match(reb,/Goes against a big rebound night from Big Star/);assert.match(reb,/Suits a big rebound night from Glass Man/);
  assert.equal(totalsBox(null,'2026-12-29','pra',board),'');assert.equal(totalsBox(file,'2026-12-20','pra',board),'');
});
test('the field is narrowed by lean, with ten favorites and the rest apart',()=>{
  const at='2026-12-29', way=[1,0,-1], board=Array.from({length:15},(_,i)=>({id:'p'+i,name:'Man '+i+'.',team:'T'+i%6,opp:'X',home:true,game:'g'+i%3,proj:45-i,chance:(20-i)/200}));
  const day={players:board.map((p,i)=>({id:p.id,lean:way[i%3],why:i%3===0?[['Regulars Out, More of the Ball',1]]:[]}))}, zero={players:0,led:0}, record={up:{players:4,led:1},mid:zero,down:zero,restUp:zero,restDown:zero};
  const totals={games:{g0:{id:'g0',date:at,lean:'Over'}}}, html=targetsBox({days:{[at]:day},nights:0,record},totals,at,board), part=(a,b)=>[...html.split(a)[1].split(b)[0].matchAll(/Man (\d+)\./g)].map(m=>Number(m[1]));
  assert.deepEqual(part('Favorites Leaning Up','Favorites With'),[0,3,6,9]);assert.deepEqual(part('No Clear Lean','Favorites Leaning Down'),[1,4,7]);assert.deepEqual(part('Favorites Leaning Down','Long Shots'),[2,5,8]);
  assert.deepEqual(part('Long Shots Leaning Up','Cross Off'),[12]);assert.deepEqual(part('Cross Off','Live since'),[11,14]);
  assert.equal(html.split('Game leans Over').length-1,5);assert.equal(html.split('Several Small Signs').length-1,3);assert.match(html,/no finished nights yet/);assert.doesNotMatch(html,/undefined|NaN/);
  assert.match(targetsBox({days:{[at]:day},nights:2,record},totals,at,board),/2 nights finished\. Favorites leaning up led 1 of 4/);
  assert.equal(targetsBox(null,totals,at,board),'');assert.equal(targetsBox({days:{}},totals,at,board),'');
});
