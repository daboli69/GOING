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
test('players to target are the ten highest projected in games that lean Over',()=>{
  const at='2026-12-29', game=(id,lean)=>({id,date:at,total:220.5,lean,strong:false}), file={games:{1:game('1','Over'),2:game('2','Under'),3:game('3',null)}};
  const board=Array.from({length:14},(_,i)=>({id:'p'+i,name:'Man '+i,team:'T'+i%6,opp:'X',home:true,game:String(i%3+1),proj:45-i,chance:.1})), html=targetsBox(file,at,board), [main,rest]=html.split('Also in Those Games'), [also,care]=rest.split('Be Careful With');
  assert.deepEqual([...main.matchAll(/Man \d+/g)].map(String),['Man 0','Man 3','Man 6','Man 9']);
  assert.deepEqual([...also.matchAll(/Man \d+/g)].map(String),['Man 12']);assert.deepEqual([...care.matchAll(/Man \d+/g)].map(String),['Man 1','Man 4','Man 7']);
  assert.equal(html.split('>First option<').length-1,4);assert.doesNotMatch(html,/undefined|NaN/);
  assert.equal(targetsBox(null,at,board),'');assert.equal(targetsBox(file,'2026-12-20',board),'');assert.match(targetsBox({games:{3:game('3',null)}},at,board),/None of the ten/);
});
