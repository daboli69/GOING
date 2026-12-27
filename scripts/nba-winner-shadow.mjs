import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {dateAdd,dateKey} from '../site/ui.mjs';
import {ESPN,sportPath} from '../site/feeds.mjs';
import {proplineReader,readBoard} from './propline.mjs';
import {espnGame,marketPairs,newFinals,newTrial,propLineGame,propLineMoneylines,protocol,trialProgress,updateTrial} from './nba-winner-shadow-core.mjs';

const stamp=()=>new Date().toISOString();
// The trial's saved records are encrypted with the first odds provider's key. That subscription is over and the key is no longer
// used for requests, but the secret must stay: without it the records cannot be opened.
const key=process.env.BALLDONTLIE_API_KEY;
const odds=process.env.PROPLINE_API_KEY?proplineReader(process.env.PROPLINE_API_KEY,{reserve:100,timeout:15000}):null;
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:20*1024*1024}).trim();
const statePath=process.argv[3]||'.cache/nba-winner-shadow/ledger.enc';
const command=process.argv[2]||'capture';
const partPath=name=>join(dirname(statePath),name+'.enc');

function deriveKey(secret){
  if(!secret)throw new Error('The existing BALLDONTLIE credential is required');
  return scryptSync(secret,'going '+protocol.id+' ledger',32);
}

function encrypt(data,k){
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',k,nonce);
  const encrypted=Buffer.concat([cipher.update(gzipSync(JSON.stringify(data))),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),encrypted]);
}

function decrypt(data,k){
  const cipher=createDecipheriv('aes-256-gcm',k,data.subarray(0,12));
  cipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(gunzipSync(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()])));
}

async function readPart(path,k){
  try{return decrypt(await readFile(path),k);}
  catch(error){if(error.code==='ENOENT')return null;throw error;}
}

async function loadState(k){
  const main=await readPart(statePath,k);
  if(!main)return newTrial();
  const eloHistory=await readPart(partPath('elo'),k),settlements=await readPart(partPath('settlements'),k);
  if(!eloHistory||!settlements)throw new Error('Incomplete shadow ledger');
  return {...main,eloHistory,settlements};
}

async function fetchJSON(url,headers={}){
  const response=await fetch(url,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error('HTTP '+response.status);
  const data=await response.json();
  return {data,observedAt:stamp()};
}

const dayFormat=day=>day.replaceAll('-','');
async function espn(day){
  const {data,observedAt}=await fetchJSON(ESPN+'/'+sportPath.nba+'/scoreboard?dates='+dayFormat(day)+'&limit=100');
  if(!Array.isArray(data.events)||data.events.length>=100)throw new Error('Incomplete ESPN schedule');
  return data.events.map(espnGame).filter(Boolean).map(g=>({...g,observedAt}));
}

async function games(from,espnGames){
  if(!odds)throw new Error('unavailable');
  const days=Math.min(30,Math.ceil((Date.now()-Date.parse(from+'T00:00:00Z'))/86400000)+1);
  const rows=await odds('sports/basketball_nba/scores',{days_from:days}),observedAt=stamp(),last=dateAdd(dateKey(),1);
  if(!Array.isArray(rows))throw new Error('Unexpected provider response');
  return rows.map(r=>propLineGame(r,espnGames,observedAt)).filter(g=>g&&g.day>=from&&g.day<=last);
}
async function moneylines(){
  if(!odds)throw new Error('unavailable');
  const events=await readBoard(odds,'nba','h2h',protocol.books);
  return propLineMoneylines(events,stamp());
}

function forecast(){
  git('fetch','--quiet','--depth=1','origin','+refs/heads/model-feeds:refs/remotes/origin/model-feeds');
  const commit=git('rev-parse','origin/model-feeds');
  return {commit,committedAt:git('show','-s','--format=%cI',commit),
    data:JSON.parse(git('show',commit+':models/nba.json')),observedAt:stamp()};
}

function shiftDays(first,last){
  const days=[];
  for(let day=first;day<=last;day=dateAdd(day,1))days.push(day);
  return days;
}

async function result(fn){
  try{return {status:'ok',value:await fn()};}
  catch(error){return {status:/^HTTP [0-9]{3}$/.test(error.message)?error.message:'unavailable',value:null};}
}

async function collect(state){
  const today=dateKey(), lastDay=dateAdd(today,1);
  const confirmed=new Set(state.polls.flatMap(p=>p.confirmedSlates??[]));
  const pending=Object.values(state.schedules).map(r=>r.at(-1)).filter(g=>!state.settlements[g.id]).map(g=>g.day);
  const uncovered=shiftDays(protocol.firstSlate,dateAdd(today,-1)).filter(day=>!confirmed.has(day));
  const wanted=[...new Set([...uncovered.slice(0,7),dateAdd(today,-1),today,lastDay,...pending])].sort();
  const [byDay,f]=await Promise.all([Promise.all(wanted.map(async day=>[day,await result(()=>espn(day))])),result(forecast)]);
  const er=byDay.flatMap(([,res])=>res.value??[]),b=await result(()=>games(wanted[0],er)),br=b.value??[];
  // The 2025-26 warm-up games were stored when the trial began.
  const h={status:Object.values(state.eloHistory).some(row=>row.seed)?'ok':'missing'};
  const ids=br.filter(g=>g.day>=protocol.firstSlate&&!g.cupFinal&&!g.postponed&&
    Date.parse(g.tip)-Date.now()>=protocol.cutoffMinutes*60000&&Date.parse(g.tip)-Date.now()<=180*60000).map(g=>g.id);
  const prices=ids.length?await result(moneylines):
    {status:b.status==='ok'?'no_game_in_quote_window':b.status,value:[]};
  const scheduleFailures=Object.fromEntries(byDay.filter(([,r])=>r.status!=='ok').map(([day,r])=>[day,r.status]));
  const confirmedSlates=b.status==='ok'?byDay.filter(([day,r])=>day>=protocol.firstSlate&&day<today&&r.status==='ok'&&
    r.value.filter(g=>g.day===day&&g.seasonType===2).length>=br.filter(g=>g.day===day&&!g.postseason&&!g.postponed).length)
    .map(([day])=>day):[];
  return {observedAt:stamp(),espn:er,bdl:br,forecast:f.value,quotes:prices.value??[],
    history:newFinals(state.eloHistory,br.filter(g=>g.day>=protocol.firstSlate)),confirmedSlates,
    feedStatus:{schedule:Object.keys(scheduleFailures).length?scheduleFailures:'ok',bdlGames:b.status,forecast:f.status,eloSeed:h.status,odds:prices.status}};
}

async function replaceFile(path,buffer){
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path+'.tmp',buffer);
  await rename(path+'.tmp',path);
}

if(command==='probe'){
  const first=dateKey(),last=dateAdd(first,1),listed=(await Promise.all([espn(first),espn(last)])).flat();
  const [upcoming,prices]=[(await games(first,listed)).filter(g=>g.status==='scheduled'&&Date.parse(g.tip)>Date.now()),await moneylines()];
  const checked=stamp(),paired=upcoming.map(g=>marketPairs(prices,g,checked));
  console.log(JSON.stringify({checked,upcoming:upcoming.length,onSchedule:upcoming.filter(g=>listed.some(e=>e.tip===g.tip)).length,
    pairedGames:paired.filter(p=>p.length).length,pairedQuotes:paired.reduce((n,p)=>n+p.length,0)}));
  process.exit(0);
}

const secret=deriveKey(key), state=await loadState(secret);
if(command==='capture'){
  if(!state.report){
    const before=[JSON.stringify(state.eloHistory),JSON.stringify(state.settlements)];
    updateTrial(state,await collect(state));
    const {eloHistory,settlements,...main}=state;
    for(const [i,[part,value]] of Object.entries({elo:eloHistory,settlements}).entries()){
      const path=partPath(part);
      if(JSON.stringify(value)!==before[i]||!await readPart(path,secret))await replaceFile(path,encrypt(value,secret));
    }
    await replaceFile(statePath,encrypt(main,secret));
  }
  console.log(JSON.stringify({progress:trialProgress(state),result:state.report},null,2));
}else if(command==='export'){
  const out=process.argv[4];
  if(!out)throw new Error('An export directory is required');
  await mkdir(out,{recursive:true});
  await Promise.all(Object.entries({pregame:state.frozen,settlements:state.settlements,
    schedules:state.schedules,polls:state.polls,report:state.report})
    .map(([file,value])=>writeFile(join(out,file+'.json'),JSON.stringify(value,null,2)+'\n')));
}else throw new Error('Unknown shadow command');
