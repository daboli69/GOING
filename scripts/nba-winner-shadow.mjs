import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {dateAdd,dateKey} from '../site/ui.mjs';
import {ESPN,sportPath} from '../site/feeds.mjs';
import {bdlGame,espnGame,marketPairs,newTrial,protocol,trialProgress,updateTrial} from './nba-winner-shadow-core.mjs';

const stamp=()=>new Date().toISOString();
const key=process.env.BALLDONTLIE_API_KEY;
const address='https://api.balldontlie.io';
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

async function bdl(path,query){
  const rows=[];
  const params=new URLSearchParams();
  for(const [k,v] of Object.entries({...query,per_page:100}))
    for(const item of Array.isArray(v)?v:[v])params.append(k,String(item));
  for(let page=0;page<40;page++){
    const {data,observedAt}=await fetchJSON(address+path+'?'+params,{Authorization:key});
    if(!Array.isArray(data.data))throw new Error('Unexpected BALLDONTLIE response');
    rows.push(...data.data.map(record=>({record,observedAt})));
    const next=data.meta?.next_cursor;
    if(next==null)return rows;
    if(params.get('cursor')===String(next))throw new Error('Repeated provider cursor');
    params.set('cursor',String(next));
  }
  throw new Error('Provider capture exceeded its page limit');
}

const dayFormat=day=>day.replaceAll('-','');
async function espn(day){
  const {data,observedAt}=await fetchJSON(ESPN+'/'+sportPath.nba+'/scoreboard?dates='+dayFormat(day)+'&limit=100');
  if(!Array.isArray(data.events)||data.events.length>=100)throw new Error('Incomplete ESPN schedule');
  return data.events.map(espnGame).filter(Boolean).map(g=>({...g,observedAt}));
}

const games=(start_date,end_date)=>bdl('/nba/v1/games',{start_date,end_date})
  .then(rows=>rows.map(({record,observedAt})=>({...bdlGame(record),observedAt})));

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
  const [byDay,b,f,h]=await Promise.all([
    Promise.all(wanted.map(async day=>[day,await result(()=>espn(day))])),
    result(()=>games(wanted[0],lastDay)),
    result(forecast),
    Object.values(state.eloHistory).some(row=>row.seed)?Promise.resolve({status:'ok',value:[]}):
      result(()=>games('2025-10-21',dateAdd(protocol.firstSlate,-1)))
  ]);
  const er=byDay.flatMap(([,res])=>res.value??[]),br=b.value??[];
  const ids=br.filter(g=>g.day>=protocol.firstSlate&&!g.cupFinal&&!g.postponed&&
    Date.parse(g.tip)-Date.now()>=protocol.cutoffMinutes*60000&&Date.parse(g.tip)-Date.now()<=180*60000).map(g=>g.id);
  const odds=ids.length?await result(()=>bdl('/nba/v2/odds',{'game_ids[]':ids})):
    {status:b.status==='ok'?'no_game_in_quote_window':b.status,value:[]};
  const regularSeed=g=>g.season===2025&&g.day<='2026-04-12'||g.season===2026&&g.day>='2026-10-20';
  const seed=(h.value??[]).filter(regularSeed).map(g=>({...g,seed:true}));
  const scheduleFailures=Object.fromEntries(byDay.filter(([,r])=>r.status!=='ok').map(([day,r])=>[day,r.status]));
  const confirmedSlates=b.status==='ok'?byDay.filter(([day,r])=>day>=protocol.firstSlate&&day<today&&r.status==='ok'&&
    r.value.filter(g=>g.day===day&&g.seasonType===2).length>=br.filter(g=>g.day===day&&!g.postseason&&!g.postponed).length)
    .map(([day])=>day):[];
  return {observedAt:stamp(),espn:er,bdl:br,forecast:f.value,quotes:odds.value??[],
    history:[...seed,...br.filter(g=>g.day>=protocol.firstSlate)],confirmedSlates,
    feedStatus:{schedule:Object.keys(scheduleFailures).length?scheduleFailures:'ok',bdlGames:b.status,forecast:f.status,eloSeed:h.status,odds:odds.status}};
}

async function replaceFile(path,buffer){
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path+'.tmp',buffer);
  await rename(path+'.tmp',path);
}

if(command==='probe'){
  const first=dateKey(),last=dateAdd(first,1);
  const upcoming=(await games(first,last)).filter(g=>g.status==='scheduled'&&Date.parse(g.tip)>Date.now());
  const sample=upcoming.slice(0,12);
  const prices=sample.length?await bdl('/nba/v2/odds',{'game_ids[]':sample.map(g=>g.id)}):[];
  const checked=stamp(),paired=sample.map(g=>marketPairs(prices,g,checked));
  console.log(JSON.stringify({checked,upcoming:upcoming.length,pairedGames:paired.filter(p=>p.length).length,
    pairedQuotes:paired.reduce((n,p)=>n+p.length,0)}));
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
