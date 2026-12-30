// One frozen night of NBA, NHL and NFL for the pick-capture tests. Everything is generated, so the same call always gives the
// same files. `slate()` returns {file name: contents}; a test changes what it needs and writes them with `write`.
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,readdir,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

export const root=fileURLToPath(new URL('../../',import.meta.url));
export const day='2026-12-28', now=day+'T15:00:00Z';
const at=(h,m='00')=>day+'T'+String(h).padStart(2,'0')+':'+m+':00Z';
const letters=i=>String.fromCharCode(65+i%26)+String.fromCharCode(97+Math.floor(i/26));
const back=(from,n)=>new Date(Date.parse(from+'T12:00:00Z')-n*86400000).toISOString().slice(0,10);

function nba(){
  // Two games tonight (one has started), 18 players a team. The first game alone has more than 50 prop rows.
  const games=[{id:'401910207',iso:at(23,30),a:'NO',h:'TOR',status:'FUT',sa:0,sh:0,odds:{am:'+120',hm:'-140',total:228.5}},
    {id:'401910208',iso:at(14),a:'BOS',h:'NY',status:'LIVE',sa:41,sh:40,odds:{}}];
  const teams={NO:['New Orleans Pelicans','','000000'],TOR:['Toronto Raptors','','000000'],BOS:['Boston Celtics','','000000'],NY:['New York Knicks','','000000']};
  const players={},pg={},people={},odds=[];let i=0;
  for(const t of Object.keys(teams))for(let n=0;n<18;n++,i++){
    const id=String(5000+i),name=(n===3?"D'Angelo O'Test":'Player')+' Number'+letters(i)+(n===5?' Jr.':''), opp={NO:'TOR',TOR:'NO',BOS:'NY',NY:'BOS'}[t];
    players[id]=[name,['G','F','C'][n%3],'',t];people[id]=t;
    // Two bench players sit under the 12-minute rule and must never be captured.
    pg[id]=Array.from({length:12},(_,g)=>[String(4000+g),back(day,26-g*2),t,g%2?opp:'BOS',g%2?'home':'away',n>15?8:20+n,30-n+(g*7+n)%6,2,5+(n+g)%3,3+n%4,6,2,0,1,5,1,0]);
    const game=games.find(g=>g.a===t||g.h===t), base={player:name,date:day,a:game.a,h:game.h,provider:'Kalshi',capturedAt:at(14,30)};
    odds.push({...base,market:'Points',line:20.5-n,over:n%2?'-110':'+105',under:n===7?null:'-115'});
    odds.push({...base,market:'Rebounds',line:3.5,over:n===8?null:'-120',under:'+100'});
    if(n<6)odds.push({...base,market:'Assists',line:5.5,over:'+130',under:'-160',provider:'DraftKings'});
    if(n===9)odds.push({...base,market:'Threes',line:null,over:'+130',under:'-160'});
  }
  odds.push({player:'Nobody Known',date:day,a:'NO',h:'TOR',market:'Points',line:9.5,over:'-110',under:'-110',provider:'Kalshi'});
  return {'nba-2027.json':{teams,players,pg,tg:{},first:{},assists:{},dates:{},roster:{day,players:people}},
    ['live/slate-nba-'+day+'.json']:games,['live/slate-nba-2026-12-29.json']:[],['live/odds-nba-'+day+'.json']:odds,['live/odds-nba-2026-12-29.json']:[],
    'live/injuries-nba.json':{'Toronto Raptors':[{name:'Player Number'+letters(20),status:'Out',pos:'F'}]}};
}

function nhl(){
  // Three games, 20 skaters and 2 goalies a team: 120 goal rows, more than the page draws at first.
  const pairs=[['BOS','TOR'],['NYR','PIT'],['COL','VGK']], teams={},skaters=[],goalies=[],logs={},schedule={},teamRows={},odds=[];let i=0;
  const games=pairs.map(([a,h],n)=>({id:'20260206'+(40+n),iso:at(n===2?14:23,'00'),a,h,status:n===2?'LIVE':'FUT',sa:0,sh:0,odds:{am:'+110',hm:'-130'}}));
  for(const [p,[a,h]] of pairs.entries())for(const t of [a,h]){
    teams[t]=[t+' Club'];teamRows[t]={gamesPlayed:12,goalsForPerGame:2.6+p*.3,goalsAgainstPerGame:3.1-p*.2,shotsForPerGame:28+p,shotsAgainstPerGame:31-p};schedule[t]=[];
    for(let n=0;n<22;n++,i++){
      const goal=n>19,id=String(8470000+i),name=(goal?'Goalie':'Skater')+' Num'+letters(i),opp=t===a?h:a;
      const row={playerId:+id,teamAbbrevs:t,gamesPlayed:12,positionCode:goal?undefined:n%3?'C':'D',timeOnIcePerGame:1000};
      if(goal)goalies.push({...row,goalieFullName:name,savePct:.905,saves:300-n*4,gamesStarted:n===20?10:2});
      else skaters.push({...row,skaterFullName:name,goals:12-n%12,assists:6+n%5,points:18-n%12+n%5,shots:30+n});
      logs[id]=Array.from({length:12},(_,g)=>['20260200'+String(10+g),back(day,26-g*2),t,opp,'home',1000,goal?0:+((g+n)%5===0),goal?0:+((g+n)%4===0),goal?0:1+(g+n)%4,goal?24+(g+n)%6:0,goal?29:0,goal?(n===20?1:0):0,60]);
      const q={player:name,date:day,a,h,provider:'Kalshi',capturedAt:at(14,30)};
      if(!goal&&n<14)odds.push({...q,market:'Anytime Goals',line:.5,over:n%4?'+450':'+150',under:'-900'});
      if(!goal&&n<10)odds.push({...q,market:'Points',line:.5,over:'-105',under:n%3?'-110':'+240'});
      if(n===20)odds.push({...q,market:'Saves',line:23.5,over:'-110',under:'-110'});
    }
  }
  return {'nhl-20262027.json':{teams,teamRows,skaters,goalies,logs,opening:{},special:{},schedule,boxGames:0},'nhl-model.json':{},
    ['live/slate-nhl-'+day+'.json']:games,['live/slate-nhl-2026-12-29.json']:[],['live/odds-nhl-'+day+'.json']:odds,['live/odds-nhl-2026-12-29.json']:[],'live/injuries-nhl.json':{}};
}

function nfl(){
  const schedule=[],events={},players={},odds=[], game='2026_17_BUF_MIA';
  for(let w=1;w<=8;w++)for(const [a,h] of [['BUF','MIA'],['KC','LAC']])schedule.push({id:`2026_${String(w).padStart(2,'0')}_${a}_${h}`,date:back('2026-12-27',7*(9-w)),time:'13:00',week:w,a,h,sa:24,sh:20});
  schedule.push({id:game,date:'2027-01-03',time:'13:00',week:17,a:'BUF',h:'MIA'},{id:'2026_17_KC_LAC',date:'2027-01-02',time:'16:30',week:17,a:'KC',h:'LAC'});
  for(const [ti,t] of ['BUF','MIA','KC','LAC'].entries())for(const [n,pos] of ['QB','RB','RB','WR','WR','WR','TE'].entries())players[t+n]=[`${t} ${pos} ${letters(ti*7+n)}`,pos,''];
  for(const g of schedule.filter(g=>g.sa!=null)){
    events[g.id]=[g.a,g.h].flatMap((t,s)=>Array.from({length:30},(_,i)=>{
      const p=Array(29).fill(null), pass=i%2, who=t+(pass?3+i%4:1+i%3%2), td=(i+g.week+s)%9===0;
      Object.assign(p,{0:t,1:pass?'pass':'run',2:3+(i*5+g.week)%14,3:td?8:40,4:1+Math.floor(i/8),5:3600-i*100,6:s*20+Math.floor(i/5),7:td?'Touchdown':'Punt',8:td?t:'',9:td?who:'',10:pass?t+0:'',11:pass?who:'',12:pass?'':who,13:7,14:3,15:pass&&i%5?1:0,16:1,18:'left',19:'left',24:1});
      return p;
    }));
  }
  for(const g of schedule.filter(g=>g.sa==null))for(const t of [g.a,g.h])for(let n=0;n<7;n++){
    const q={player:players[t+n][0],date:g.date,a:g.a,h:g.h,team:t,provider:'Kalshi',capturedAt:at(14,30)};
    if(n===0)odds.push({...q,market:'Passing',line:60.5,over:'-115',under:'-105'});
    if(n===1||n===2)odds.push({...q,market:'Rushing',line:38.5,over:n===1?'+140':'-110',under:'-120'});
    if(n>2)odds.push({...q,market:'Receiving',line:14.5+n,over:'-105',under:n===4?null:'-115'});
    if(n)odds.push({...q,market:'Anytime TD',line:.5,over:n%2?'+260':'+130'},{...q,market:'First TD',line:.5,over:'+1200'});
  }
  return {'nfl-schedule.json':schedule,'nfl-2026.json':{players,events},'live/odds-nfl.json':odds,
    'live/nfl-availability.json':{checkedAt:at(14),reportAt:at(14),teams:{'Miami Dolphins':[{name:players.MIA4[0],pos:'WR',status:'Out',date:at(12)}]},games:{}},
    'live/injuries-nfl.json':{},'live/nfl-projections.json':null};
}

const sports={nba,nhl,nfl};
export function slate(only=Object.keys(sports)){
  return {...Object.assign({},...only.map(s=>sports[s]())),'live/manifest.json':{updated:at(14,45),missing:[]}};
}
export async function write(dir,files){
  for(const [name,value] of Object.entries(files)){await mkdir(dirname(join(dir,name)),{recursive:true});await writeFile(join(dir,name),JSON.stringify(value));}
}
// Runs the real tracker script on `dir`. Returns its exit status, output and every record it keeps, by identity key.
export async function track(dir,{at=now,script=join(root,'scripts/track.mjs')}={}){
  const run=spawnSync(process.execPath,['--import',pathToFileURL(join(root,'test/fixtures/frozen-clock.mjs')).href,script],
    {encoding:'utf8',env:{...process.env,GOING_DATA:dir,TRACK_NOW:at}});
  const files=(await readdir(join(dir,'tracker')).catch(()=>[])).filter(f=>/^picks-/.test(f)).sort(), picks=new Map();
  for(const f of files)for(const p of JSON.parse(await readFile(join(dir,'tracker',f),'utf8')))picks.set(p.k,p);
  return {status:run.status,out:run.stdout+run.stderr,picks,index:await readFile(join(dir,'tracker/index.json'),'utf8').then(JSON.parse,()=>null)};
}
