import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
test('an NFL pick on a player with no stats is graded from the snap counts: zero if he played, void if he did not',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-track-snaps-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'tracker'));
  const put=(name,x)=>writeFile(join(dir,name),JSON.stringify(x)), game='2026_10_BUF_MIA', start='2026-11-15T18:00:00Z';
  const pick=(id,player,more={})=>({k:id,sport:'nfl',kind:'prop',date:'2026-11-15',game,a:'BUF',h:'MIA',start,id,player,team:'BUF',market:'Receiving',side:'Over',line:9.5,odds:'-110',tools:{},at:start,first:{},...more});
  await put('nfl-schedule.json',[{id:game,date:'2026-11-15',time:'13:00',week:10,a:'BUF',h:'MIA',sa:24,sh:20}]);
  const play=Array(29).fill(0);Object.assign(play,{0:'BUF',1:'run',2:4,8:'',9:'',10:'',11:'',12:'someone'});
  await put('nfl-2026.json',{players:{someone:['Some One','RB','']},events:{[game]:[play]}});
  await put('nfl-extra-2026.json',{snaps:{[game]:{BUF:[['Played No Stats','WR',.4,0]]}}});
  await put('tracker/picks-2026-11.json',[pick('a','Played No Stats Jr.'),pick('b','Sat Out'),pick('c','Old Zero',{value:0,result:'lost',graded:'2026-11-16T12:00:00Z'}),
    pick('d','Boxed Zero',{value:0,result:'lost',resultSource:'ESPN final box score'})]);
  await put('tracker/index.json',{months:['2026-11']});
  const r=spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/no-network.mjs')).href,join(root,'scripts/track.mjs')],
    {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:'2026-11-17T12:00:00Z'}});
  assert.equal(r.status,0,r.stderr);
  const got=Object.fromEntries(JSON.parse(await readFile(join(dir,'tracker/picks-2026-11.json'),'utf8')).map(p=>[p.id,[p.value??null,p.result]]));
  assert.deepEqual(got,{a:[0,'lost'],b:[null,'void'],c:[null,'void'],d:[0,'lost']});
  assert.match(r.stdout,/1 corrected/);
});

test('the tracker captures a pick before kickoff, keeps it, and grades it from the final score',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-track-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'models'));
  const put=(name,x)=>writeFile(join(dir,name),JSON.stringify(x));
  const kick='2026-11-15T18:00:00Z',id='2026_10_BUF_MIA';
  const feed=(p,score=null)=>({games:[{game_id:id,home_team:'MIA',away_team:'BUF',kickoff_utc:kick,final_score:score,
    market:{at_forecast:{home_moneyline:130,away_moneyline:-150}},
    forecast:{champion:{p_home:p},models:[{key:'xgboost',label:'XGBoost',p_home:.6}]}}]});
  const run=now=>{
    const r=spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/no-network.mjs')).href,join(root,'scripts/track.mjs')],
      {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:now}});
    assert.equal(r.status,0,r.stderr);
  };
  const picks=async()=>Object.fromEntries(JSON.parse(await readFile(join(dir,'tracker/picks-2026-11.json'),'utf8')).map(p=>[p.id,p]));
  await put('models/nfl.json',feed(.4));
  run('2026-11-15T12:00:00Z');
  let saved=await picks();
  assert.deepEqual([saved.champion.side,saved.champion.odds,saved.champion.result],['BUF',-150,undefined]);
  assert.equal(saved.xgboost.side,'MIA');

  await put('models/nfl.json',feed(.9));
  run('2026-11-15T18:30:00Z');
  saved=await picks();
  assert.equal(saved.champion.side,'BUF','nothing changes after kickoff');

  await put('models/nfl.json',feed(.9,{away:24,home:20}));
  run('2026-11-16T12:00:00Z');
  saved=await picks();
  assert.deepEqual([saved.champion.result,saved.champion.value,saved.xgboost.result],['won','BUF 24, MIA 20','lost']);
  const index=JSON.parse(await readFile(join(dir,'tracker/index.json'),'utf8'));
  assert.deepEqual([index.picks,index.pending,index.graded],[2,0,2]);
});

test('every priced NBA prop is captured, not only the rows the page draws first',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'going-track-nba-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  await mkdir(join(dir,'live'));
  const put=(name,x)=>writeFile(join(dir,name),JSON.stringify(x)), day='2026-12-28';
  const players={},pg={},people={},odds=[],count=70;
  for(let i=0;i<count;i++){
    const id=String(5000+i),name='Player Number'+String.fromCharCode(65+i%26)+String.fromCharCode(97+Math.floor(i/26));
    players[id]=[name,'F','','NO'];people[id]='NO';
    pg[id]=Array.from({length:12},(_,g)=>[String(4000+g),'2026-12-'+String(26-g*2).padStart(2,'0'),'NO','BOS','home',30,18+g%3,2,5,3,4,6,2,0,1,5,1]);
    odds.push({player:name,market:'Points',line:15.5,date:day,a:'NO',h:'TOR',over:'-110',under:'-110',provider:'Kalshi',capturedAt:day+'T14:30:00Z'});
  }
  const teams={NO:['New Orleans Pelicans','','000000','3'],TOR:['Toronto Raptors','','000000','28'],BOS:['Boston Celtics','','000000','2']};
  await put('nba-2027.json',{teams,players,pg,tg:{},first:{},assists:{},dates:{},roster:{day,players:people}});
  await put('live/slate-nba-'+day+'.json',[{id:'401910207',iso:day+'T23:30Z',a:'NO',h:'TOR',status:'FUT',sa:0,sh:0,odds:{}}]);
  await put('live/odds-nba-'+day+'.json',odds);
  await put('live/injuries-nba.json',{});
  const r=spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/no-network.mjs')).href,join(root,'scripts/track.mjs')],
    {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:day+'T15:00:00Z'}});
  assert.equal(r.status,0,r.stderr);
  const saved=JSON.parse(await readFile(join(dir,'tracker/picks-2026-12.json'),'utf8')).filter(p=>p.sport==='nba'&&p.kind==='prop');
  assert.equal(new Set(saved.map(p=>p.id)).size,count,r.stderr);
});
