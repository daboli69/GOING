import {parseFightConsensus,ufcCore} from '../site/fights-feeds.mjs';

const archiveCommit='8524e139a08384cff001c222db3b173e2a7a3776';
const archiveURL=`https://raw.githubusercontent.com/komaksym/UFC-DataLab/${archiveCommit}/data/stats/stats_raw.csv`;
const detailsURL=`https://raw.githubusercontent.com/komaksym/UFC-DataLab/${archiveCommit}/data/external_data/raw_fighter_details.csv`;
const archiveThrough='2026-06-27';
export const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const pairKey=(a,b)=>[normalize(a),normalize(b)].sort().join('|');
const counts=s=>/^(\d+) of (\d+)$/.exec(s||'')?.slice(1).map(Number)||[];
const clock=s=>{const m=/^(\d+):([0-5]\d)$/.exec(s||'');return m?60*Number(m[1])+Number(m[2]):null;};

function fields(line){
  return [...line.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)]
    .map(m=>m[1]?.replaceAll('""','"')??m[2]);
}
function statLine(sig,td,sub,control,clinch,ground,kd){
  if(sig.length!==2||td.length!==2||[...sig,...td,sub,clinch,ground,kd].some(v=>!Number.isFinite(v)||v<0))return null;
  return {sig:sig[0],att:sig[1],td:td[0],tdAtt:td[1],sub,control,close:clinch+ground,kd};
}
export function parseUfcArchive(raw){
  const lines=raw.trim().split(/\r?\n/),keys=fields(lines.shift());
  if(!keys.includes('red_fighter_sig_str')||!keys.includes('event_date'))throw new Error('Unexpected UFC Stats archive columns');
  const rows={};
  for(const l of lines){
    const v=fields(l);
    if(v.length!==keys.length)continue;
    const r=Object.fromEntries(keys.map((k,i)=>[k,v[i]]));
    const date=r.event_date.split('/').reverse().join('-');
    // The full archive starts in 1994. Fights without usable statistics still count toward ratings and records.
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||date>archiveThrough||!r.red_fighter_name||!r.blue_fighter_name)continue;
    const names=[r.red_fighter_name,r.blue_fighter_name],time=clock(r.time),round=Number(r.round);
    const minutes=round>0&&time!=null?((round-1)*300+time)/60:0;
    const stats=['red','blue'].map(side=>{
      const f=key=>r[side+'_fighter_'+key],count=v=>v===''||v==null?NaN:Number(v);
      return statLine(counts(f('sig_str')),counts(f('TD')),count(f('sub_att')),clock(f('ctrl')),
        counts(f('sig_str_clinch'))[0],counts(f('sig_str_ground'))[0],count(f('KD')));
    });
    const result=r.red_fighter_result??'',item={date,names,result:/^[WLD]$/.test(result)?result:null,method:r.method||null};
    if(minutes>0&&stats.every(Boolean))Object.assign(item,{minutes,stats});
    if(item.result||item.stats)(rows[pairKey(...names)]??=[]).push(item);
  }
  return rows;
}

export function archiveFight(rows,card,bout){
  const names=bout.fighters.map(f=>f.name),matches=(rows[pairKey(...names)]||[]).filter(r=>
    Math.abs(Date.parse(card.date)-Date.parse(r.date))<=86400000);
  if(matches.length!==1)return null;
  const r=matches[0];
  if(!r.stats)return null;
  return {minutes:r.minutes,method:r.method,stats:normalize(names[0])===normalize(r.names[0])?r.stats:[...r.stats].reverse()};
}

export function espnFightStats(bout,results){
  const time=clock(bout.clock),minutes=bout.round&&time!=null?((bout.round-1)*300+time)/60:0;
  const stats=results.map(data=>{
    const v=Object.fromEntries((data.splits?.categories||[]).flatMap(c=>c.stats.map(s=>[s.name,s.value])));
    return statLine([v.sigStrikesLanded,v.sigStrikesAttempted],[v.takedownsLanded,v.takedownsAttempted],v.submissions,
      Number.isFinite(v.timeInControl)&&v.timeInControl>=0?v.timeInControl:null,
      v.sigClinchHeadStrikesLanded+v.sigClinchBodyStrikesLanded+v.sigClinchLegStrikesLanded,
      v.sigGroundHeadStrikesLanded+v.sigGroundBodyStrikesLanded+v.sigGroundLegStrikesLanded,v.knockDowns);
  });
  return minutes>0&&stats.length===2&&stats.every(Boolean)?{minutes,stats}:null;
}

export async function attachUfcStats(cards,{cached,download,mapLimit,day}){
  const archive=await cached('ufc-stat-archive-v2',30*day,async()=>{
    const data=parseUfcArchive(await download(archiveURL,'text'));
    if(Object.keys(data).length<2000)throw new Error('UFC Stats archive is incomplete');
    return data;
  });
  const rows=archive?.data||{},jobs=[];
  const counts={bouts:0,archive:0,espn:0};
  for(const card of cards)for(const bout of card.bouts){
    if(bout.status!=='final'||(!bout.winner&&bout.outcome!=='draw')||bout.outcome==='no-contest')continue;
    counts.bouts++;
    bout.modelStats=archiveFight(rows,card,bout);
    if(bout.modelStats){counts.archive++;continue;}
    if(card.date<=archiveThrough)continue;
    jobs.push(async()=>{
      const ids=bout.fighters.map(f=>f.id),url=`${ufcCore}/leagues/ufc/events/${card.id}/competitions/${bout.id}/competitors/`;
      const entry=await cached(['model-stats-v1',bout.id,...ids].join('-'),180*day,async()=>{
        const data=espnFightStats(bout,await Promise.all(ids.map(id=>download(url+id+'/statistics'))));
        if(!data)throw new Error('UFC bout statistics unavailable');
        return data;
      });
      if(entry?.data){bout.modelStats=entry.data;counts.espn++;}
    });
  }
  await mapLimit(jobs,8,job=>job());
  return {counts,rows};
}

// Archive bouts before ESPN coverage starts, in date order, with results from the first-named fighter's view.
export function archiveHistory(rows,before){
  return Object.values(rows).flat().filter(r=>r.date<before&&r.result)
    .sort((a,b)=>a.date.localeCompare(b.date)||a.names.join().localeCompare(b.names.join()));
}

const csvFields=line=>[...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>m[1]?.replaceAll('""','"')??m[2]);
const bioDate=v=>{const t=Date.parse(v);return Number.isFinite(t)&&t>Date.parse('1940-01-01')?new Date(t).toISOString().slice(0,10):null;};
const positive=v=>Number.isFinite(v)&&v>0?v:null;
export function parseFighterDetails(raw){
  const lines=raw.trim().split(/\r?\n/),keys=csvFields(lines.shift());
  if(!['fighter_name','Height','Reach','Stance','DOB'].every(k=>keys.includes(k)))throw new Error('Unexpected fighter details columns');
  const out={};
  for(const line of lines){
    const r=Object.fromEntries(csvFields(line).map((v,i)=>[keys[i],v]));
    const height=/(\d+)' ?(\d+)/.exec(r.Height||'');
    // Only fixed traits are used. Career averages in this file include later fights.
    out[normalize(r.fighter_name||'')]={dob:bioDate(r.DOB),height:height?positive(12*height[1]+Number(height[2])):null,
      reach:positive(parseFloat(r.Reach)),stance:r.Stance||null};
  }
  return out;
}
export const parseEspnBio=a=>({dob:bioDate(a?.dateOfBirth),height:positive(a?.height),reach:positive(a?.reach),stance:a?.stance?.text??null});

// Bios and closing lines rarely change once known, so each run fetches only a bounded number of missing entries.
export async function attachUfcPriors(cards,upcoming,{cached,download,mapLimit,day},limit=900){
  const details=await cached('ufc-fighter-details-v1',30*day,async()=>parseFighterDetails(await download(detailsURL,'text')));
  const bios={},markets={},jobs=[],counts={bios:0,markets:0,fetched:0};
  let budget=limit;
  const take=async(name,read)=>{
    const entry=await cached(name,3650*day,async()=>{
      if(budget--<=0)throw new Error('deferred');
      counts.fetched++;
      return await read()??{none:true};
    },true);
    return entry?.data&&!entry.data.none?entry.data:null;
  };
  const ids=new Set([...cards,...upcoming].flatMap(c=>c.bouts.flatMap(b=>b.fighters.map(f=>f.id))));
  for(const id of ids)jobs.push(async()=>{
    const bio=await take('ufc-bio-v1-'+id,async()=>parseEspnBio(await download(ufcCore+'/athletes/'+id)));
    if(bio){bios[id]=bio;counts.bios++;}
  });
  for(const card of cards)for(const bout of card.bouts){
    if(bout.status!=='final'||card.date<'2019-01-01')continue;
    jobs.push(async()=>{
      const m=await take('ufc-close-v1-'+bout.id,async()=>parseFightConsensus(
        await download(`${ufcCore}/leagues/ufc/events/${card.id}/competitions/${bout.id}/odds`),bout.fighters,'close'));
      if(m){markets[bout.id]=m;counts.markets++;}
    });
  }
  const quiet=console.warn;
  console.warn=(...a)=>{if(!/deferred/.test(a.join(' ')))quiet(...a);};
  try{await mapLimit(jobs,8,job=>job());}finally{console.warn=quiet;}
  return {details:details?.data||{},bios,markets,counts};
}
