import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ESPN,scoreboard,sportPath} from '../site/feeds.mjs';
import {dateAdd,dateKey} from '../site/ui.mjs';
import {readDraftKingsMainLines,readDraftKingsMilestones} from '../site/nba-main-lines.mjs';
import {nbaCoreProps} from '../site/nba-sportsbooks.mjs';
import {compareNbaOffers,matchNbaGame,nbaAuditCriteria,nbaBdlReader,nbaPropPath,
  normalizeNbaBdlOffers,validatedNbaSnapshot} from './nba-balldontlie.mjs';
import {gradeOpeningSnapshot} from './nba-balldontlie-replay.mjs';

const mode=process.argv[2]||'capture';
const out=process.argv[3]||'.cache/nba-book-audit';
const files=process.argv.slice(4);
const today=dateKey();
const days=[today,dateAdd(today,1)];
const reverse=Object.fromEntries(Object.entries(nbaCoreProps).map(([k,v])=>[v,k]));
const books=['draftkings','fanatics'];
const batches=(rows,n)=>Array.from({length:Math.ceil(rows.length/n)},(_,i)=>rows.slice(i*n,(i+1)*n));
const get=(url)=>fetch(url,{signal:AbortSignal.timeout(12000)});
const read=nbaBdlReader(process.env.BALLDONTLIE_API_KEY,{spacing:process.env.BDL_GOAT_PAID==='true'?250:12500});
const write=(name,data)=>writeFile(join(out,name+'.json'),JSON.stringify(data,null,2)+'\n');
const readFileJson=async path=>JSON.parse(await readFile(path,'utf8'));

async function schedules(){
  return Promise.all(days.map(async date=>{
    try{
      const r=await get(ESPN+'/'+sportPath.nba+'/scoreboard?dates='+date.replaceAll('-',''));
      if(!r.ok)return {date,games:null,status:r.status};
      const json=await r.json();
      if(!Array.isArray(json.events))return {date,games:null,status:'invalid-response'};
      return {date,games:scoreboard(json,'nba').map(g=>({...g,date})),status:200};
    }catch{return {date,games:null,status:'request-failed'};}
  }));
}

function referenceRows(board,games,kind,failures){
  failures.push(...board.failed.map(x=>({book:'DraftKings',market:reverse[x.market],kind})));
  return board.quotes.flatMap(q=>{
    const game=games.find(g=>g.date===q.date&&g.a===q.a&&g.h===q.h);
    if(!game)return [];
    const common={book:'DraftKings',market:reverse[q.market],period:'game',kind,date:q.date,gameId:game.id,a:game.a,h:game.h,
      player:q.player,team:q.team,observedAt:q.capturedAt,tip:game.iso,
      line:kind==='milestone'?q.milestone:q.line,lineKind:kind==='milestone'?'milestone':'main',
      referenceSource:'DraftKings direct US-IL'};
    return kind==='milestone'?[{...common,side:'yes',price:Number(q.over)}]:
      [{...common,side:'over',price:Number(q.over)},{...common,side:'under',price:Number(q.under)}];
  });
}

async function capture(){
  const slates=await schedules(), goals=slates.flatMap(s=>s.games||[]);
  const games=await read('/v1/games',{'dates[]':days,per_page:100});
  const captures=[], status={games:games.status,schedules:slates.map(s=>[s.date,s.status]),props:[],players:[],reference:[]};
  const open=goals.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>Date.now());
  const providers=(Array.isArray(games.data)?games.data:[]).filter(r=>Date.parse(r.datetime)>Date.now())
    .map(raw=>({raw,game:matchNbaGame(raw,goals)})).filter(({game})=>!game||open.includes(game));
  const mapped=new Map();
  for(const {game,raw} of providers.filter(p=>p.game))
    mapped.set(game.id,mapped.has(game.id)?null:raw);
  const upcoming=[...open.map(game=>({game,raw:mapped.get(game.id)||null})),...providers.filter(p=>!p.game)].slice(0,32);
  let denied=false;
  for(const batch of batches(upcoming,4)){
    for(const {raw,game} of batch){
      if(!raw){
        status.props.push({id:null,gameId:game.id,tip:game.iso,status:'unresolved-game',rawRows:null});
        continue;
      }
      if(denied)continue;
      const queried=await read(nbaPropPath,{game_id:raw.id,'vendors[]':books});
      status.props.push({id:raw.id,gameId:game?.id??null,tip:raw.datetime,status:queried.status,
        rawRows:Array.isArray(queried.data)?queried.data.length:null});
      captures.push({game,queried});
      denied=[401,403].includes(queried.status);
    }
    const batchGames=batch.map(b=>b.game).filter(Boolean);
    const [main,milestones]=await Promise.all([readDraftKingsMainLines(batchGames),readDraftKingsMilestones(batchGames)]);
    const failures=[];
    references.push(...referenceRows(main,batchGames,'over_under',failures),
      ...referenceRows(milestones,batchGames,'milestone',failures));
    status.reference.push(...failures);
  }
  const playerIds=[...new Set(captures.flatMap(c=>Array.isArray(c.queried.data)?c.queried.data.map(r=>r.player_id):[])
    .filter(id=>Number.isSafeInteger(id)&&id>0))];
  const people=new Map();
  for(const subset of batches(playerIds,100)){
    const players=await read('/v1/players',{'player_ids[]':subset,per_page:100});
    status.players.push({requested:subset.length,returned:Array.isArray(players.data)?players.data.length:null,status:players.status});
    for(const p of Array.isArray(players.data)?players.data:[])people.set(p.id,p);
  }
  const normalized=captures.map(({game,queried})=>normalizeNbaBdlOffers(queried.data,game,people,queried.observedAt));
  const offers=normalized.flatMap(c=>c.offers);
  status.rejected=normalized.reduce((sum,c)=>{
    for(const [reason,count] of Object.entries(c.rejected))sum[reason]=(sum[reason]||0)+count;
    return sum;
  },{});
  // A capture retains both denominators and missing identities. It can be replayed without a key.
  return {capturedAt:new Date().toISOString(),slates:slates.filter(s=>s.games).map(s=>({date:s.date,games:s.games.length})),
    status,offers,references};
}

function audit(captures,extraRefs=[]){
  const slates=[...new Map(captures.flatMap(c=>c.slates.map(s=>[s.date,s]))).values()];
  const offers=captures.flatMap(c=>c.offers), refs=[...captures.flatMap(c=>c.references),...extraRefs];
  // Keep a single paired capture per game and book in a replay. Retain separate runs as evidence.
  const newest=new Map();
  const captureKey=o=>[o.book,o.gameId??o.providerGameId,o.date].join('|');
  for(const o of offers){
    const k=captureKey(o);
    if(!newest.has(k)||newest.get(k)<o.observedAt)newest.set(k,o.observedAt);
  }
  const last=offers.filter(o=>newest.get(captureKey(o))===o.observedAt);
  const refsNearest=new Map();
  for(const ref of refs){
    const k=captureKey(ref), stamp=Date.parse(newest.get(k));
    const gap=Math.abs(Date.parse(ref.observedAt)-stamp);
    if(!refsNearest.has(k)||gap<refsNearest.get(k).gap)
      refsNearest.set(k,{gap,time:ref.observedAt,stamp});
  }
  const matching=refs.filter(ref=>{
    const choice=refsNearest.get(captureKey(ref));
    // A direct board capture can take several seconds across market requests.
    return Math.abs(Date.parse(ref.observedAt)-Date.parse(choice.time))<=12000;
  });
  const {coverage,rows}=compareNbaOffers(last,matching,slates);
  const referencedIds=new Set(rows.filter(r=>r.providerOfferId!=null)
    .map(r=>[r.book,r.providerOfferId,r.side].join('|')));
  const inventory={};
  for(const o of last){
    const counts=(inventory[[o.book,o.market,o.period,o.kind].join('|')]??={sides:0,unresolved:0,pregame:0});
    counts.sides++;
    if(!o.player)counts.unresolved++;
    if(Date.parse(o.observedAt)<Date.parse(o.tip))counts.pregame++;
  }
  return {criteria:nbaAuditCriteria,slates,statuses:captures.map(c=>c.status),coverage,inventory,rows,
    unreferencedOffers:last.filter(o=>!referencedIds.has([o.book,o.offerId,o.side].join('|')))};
}

function report({criteria,slates,coverage,inventory,statuses,rows}){
  const lines=['# NBA sportsbook validation','','Slate sizes: '+slates.map(s=>s.date+' ('+s.games+')').join(', '),
    '',`Minimum per book/market on each of ${criteria.days} slates: ${criteria.minSides} reference sides, ${criteria.coverage*100}% coverage, ${criteria.exact*100}% price agreement, ${criteria.fresh*100}% timely. One slate must have at least ${criteria.busyGames} games.`,
    '',`Provider sides: ${Object.values(inventory).reduce((n,x)=>n+x.sides,0)}. Independent reference sides: ${rows.length}. Passed cohorts: ${coverage.filter(x=>x.passed).length}.`,
    '', '| Book | Market | Period | Form | Date | Feed | Reference | Matched | Exact | Fresh | Pass |',
    '|---|---|---|---|---|---:|---:|---:|---:|---:|---|'];
  for(const c of coverage)for(const [day,d] of Object.entries(c.days))
    lines.push(`| ${c.book} | ${c.market} | ${c.period} | ${c.kind} | ${day} | ${d.provider} | ${d.reference} | ${d.matched} | ${d.exact} | ${d.fresh} | ${c.passed?'yes':'pending'} |`);
  if(!rows.some(r=>r.book==='Fanatics'))lines.push('','Fanatics requires an independent timestamped sportsbook board. The public NBA landing page does not expose an auditable offer list.');
  lines.push('','Provider game requests: '+statuses.map(s=>s.games).join(', '),'');
  return lines.join('\n');
}

await mkdir(out,{recursive:true});
const references=[];
if(mode==='publish'){
  const gate=await readFileJson(new URL('./nba-sportsbook-admissions.json',import.meta.url));
  if(!process.env.BALLDONTLIE_API_KEY||!gate.cohorts?.length){
    console.log(process.env.BALLDONTLIE_API_KEY?'NBA sportsbook publishing is pending independent validation.':
      'BALLDONTLIE_API_KEY missing. Existing GOING prices remain available.');
  }else{
    const extra=(await Promise.all(files.map(readFileJson))).flat();
    const collected=await capture(), result=audit([collected],extra);
    for(const day of days)await write('nba-sportsbooks-'+day,validatedNbaSnapshot(result,gate,day));
  }
}else if(mode==='capture'){
  const collected=await capture();
  await write('capture',collected);
  const result=audit([collected]);
  await write('audit',result);
  await writeFile(join(out,'coverage.md'),report(result));
}else if(mode==='replay'){
  const captures=[], extra=[];
  for(const file of files){
    const data=await readFileJson(file);
    if(Array.isArray(data))extra.push(...data);
    else if(Array.isArray(data.offers)&&Array.isArray(data.references)&&Array.isArray(data.slates))captures.push(data);
    else throw new Error('Unrecognized audit input.');
  }
  const result=audit(captures,extra);
  await write('audit',result);
  await writeFile(join(out,'coverage.md'),report(result));
}else if(mode==='replay-opening'){
  if(files.length!==1)throw new Error('Provide one archived opening-replay.json file.');
  const saved=await readFileJson(files[0]), rows=gradeOpeningSnapshot(saved.snapshots);
  if(JSON.stringify(rows)!==JSON.stringify(saved.rows))throw new Error('Opening replay differs from the saved result.');
  console.log('Offline opening replay reproduced '+rows.length+' offer joins.');
  await write('opening-grades',rows);
}else throw new Error('Use capture, replay, replay-opening, or publish.');
