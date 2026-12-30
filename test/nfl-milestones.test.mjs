import test from 'node:test';
import assert from 'node:assert/strict';
import {betFor,build,chanceAt} from '../scripts/nfl-milestones.mjs';
import {milestonesPage,money,worth} from '../site/nfl-milestones-page.mjs';
import {BONUSES} from '../site/nfl-milestones-list.mjs';

const quote=(line,over,under)=>({player:'Khalil Shakir',market:'Receiving',line,over,under,date:'2027-01-03',a:'BUF',h:'MIA'});
const schedule=[{id:'2026_16_BUF_NYJ',week:16,a:'BUF',h:'NYJ',date:'2026-12-27',time:'13:00',sa:20,sh:10},{id:'2026_17_BUF_MIA',week:17,a:'BUF',h:'MIA',date:'2027-01-03',time:'13:00',sa:null,sh:null},
  {id:'2026_18_NE_BUF',week:18,a:'NE',h:'BUF',date:'2027-01-10',time:'13:00',sa:null,sh:null}];
const game=(week,yards,more={})=>({player_id:'1',player_display_name:'Khalil Shakir',position:'WR',team:'BUF',season_type:'REG',week:String(week),receiving_yards:String(yards),receptions:'4',...more});
const rows=[...Array.from({length:15},(_,i)=>game(i+1,64)),game(16,3)];

test('the chance is read at the exact number he needs',()=>{
  const lines=[quote(29.5,'-300','+300'),quote(39.5,'+100','-100')];
  assert.ok(Math.abs(chanceAt(lines,40)-.5)<1e-9);
  const p=chanceAt(lines,37);assert.ok(p>.5&&p<.75);
  assert.equal(chanceAt(lines,55),null);assert.equal(chanceAt(lines,20),null);
});
test('the bet always gets him to the number',()=>{
  assert.deepEqual(betFor('recY',37),{market:'Receiving yards',line:39.5});assert.deepEqual(betFor('recY',40),{market:'Receiving yards',line:39.5});
  assert.deepEqual(betFor('passY',213),{market:'Passing yards',line:224.5});assert.deepEqual(betFor('rec',3),{market:'Receptions',line:2.5});
  assert.equal(betFor('sack',1),null);assert.equal(betFor('td',3),null);
});
test('bonuses count down after each game, and the page says when one is reached',()=>{
  const make=r=>build({rows:r,career:{players:{}},schedule,quotes:[quote(29.5,'-300','+300'),quote(39.5,'+100','-100')],injuries:{'Buffalo Bills':[{name:'Khalil Shakir',status:'Questionable'}]},teamNames:{'Buffalo Bills':'BUF'}});
  const d=make(rows), p=d.players.find(x=>x.name==='Khalil Shakir'), first=p.needs.find(n=>n.kind==='bonus'&&n.target===1000);
  assert.equal(first.need,37);assert.ok(first.chance>.5);assert.equal(p.status,'Questionable');assert.equal(p.game.week,17);
  assert.equal(p.needs.filter(n=>n.stat==='recY'&&n.target===1000).length,1,'a bonus at 1,000 is not listed again as a 1,000-yard season');
  assert.ok(d.missing.length>10);
  const html=milestonesPage(d,Date.parse('2027-01-02T12:00:00Z'));
  assert.match(html,/Needs <b>37<\/b> receiving yards/);assert.match(html,/\$150K/);assert.equal(worth(d.players)[0].n.kind,'bonus');
  const after=make([...rows,game(17,50)]).players.find(x=>x.name==='Khalil Shakir').needs;
  assert.equal(after.find(n=>n.target===1000).need,0);assert.equal(after.find(n=>n.target===1100).need,87);
});
test('every bonus asks for more than he has, and money reads plainly',()=>{
  for(const [name,,stat,now,target,pays] of BONUSES)assert.ok(target>now&&pays>0,name+' '+stat);
  assert.equal(money(1400000),'$1.4M');assert.equal(money(75000),'$75K');
});
