// Fetch ESPN D1 scoreboards per date, then closing odds per event. Resumable.
import {writeFileSync,existsSync,readFileSync} from 'node:fs';
const dir=(process.env.CBB_DATA||'.cache/cbb-research/')+'espn/';
const seasons=[['2023-11-06','2024-04-08'],['2024-11-04','2025-04-07'],['2025-11-03','2026-04-06'],['2026-11-02','2026-12-09']];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function get(u,tries=4){for(let i=0;i<tries;i++){try{const r=await fetch(u,{signal:AbortSignal.timeout(20000)});if(r.status===404)return null;if(r.ok)return await r.json();}catch{}await sleep(1500*(i+1));}return undefined;}
const days=[];for(const [a,b] of seasons)for(let d=new Date(a+'T12:00Z');d<=new Date(b+'T12:00Z');d.setUTCDate(d.getUTCDate()+1))days.push(d.toISOString().slice(0,10));
const sbFile=dir+'scoreboards.json';const SB=existsSync(sbFile)?JSON.parse(readFileSync(sbFile)):{};
async function pool(items,n,fn){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const x=items[i++];await fn(x);}}));}
await pool(days.filter(d=>!SB[d]),6,async d=>{
  const j=await get(`https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates=${d.replaceAll('-','')}&groups=50&limit=400`);
  if(!j)return;SB[d]=(j.events||[]).map(e=>{const c=e.competitions[0];const t=s=>c.competitors.find(x=>x.homeAway===s);
    return {id:e.id,date:d,start:e.date,neutral:!!c.neutralSite,conf:!!c.conferenceCompetition,type:e.season?.type,status:c.status?.type?.name,
      h:{id:t('home').team.id,n:t('home').team.location,a:t('home').team.abbreviation,s:+t('home').score},a:{id:t('away').team.id,n:t('away').team.location,a:t('away').team.abbreviation,s:+t('away').score},notes:(c.notes||[]).map(x=>x.headline).join('|')};});
});
writeFileSync(sbFile,JSON.stringify(SB));
const evs=Object.values(SB).flat().filter(e=>e.status==='STATUS_FINAL');
console.log('days',Object.keys(SB).length,'final events',evs.length);
const oFile=dir+'odds.json';const O=existsSync(oFile)?JSON.parse(readFileSync(oFile)):{};
let n=0;
await pool(evs.filter(e=>!(e.id in O)),8,async e=>{
  const j=await get(`https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball/events/${e.id}/competitions/${e.id}/odds`);
  if(j===undefined)return;
  O[e.id]=(j?.items||[]).filter(o=>!/live/i.test(o.provider?.name||'')).map(o=>({p:o.provider?.name,pid:o.provider?.id,spread:o.spread,total:o.overUnder,hml:o.homeTeamOdds?.moneyLine,aml:o.awayTeamOdds?.moneyLine,
    hso:o.homeTeamOdds?.spreadOdds,aso:o.awayTeamOdds?.spreadOdds,oo:o.overOdds,uo:o.underOdds,
    open:{spread:o.homeTeamOdds?.open?.pointSpread?.american,total:o.open?.total?.american??o.open?.overUnder?.american,hml:o.homeTeamOdds?.open?.moneyLine?.american,aml:o.awayTeamOdds?.open?.moneyLine?.american},
    close:{spread:o.homeTeamOdds?.close?.pointSpread?.american,total:o.close?.total?.american,hso:o.homeTeamOdds?.close?.spread?.american,aso:o.awayTeamOdds?.close?.spread?.american,oo:o.close?.over?.american,uo:o.close?.under?.american,hml:o.homeTeamOdds?.close?.moneyLine?.american,aml:o.awayTeamOdds?.close?.moneyLine?.american}}));
  if(++n%500===0){writeFileSync(oFile,JSON.stringify(O));console.log('odds',n);}
});
writeFileSync(oFile,JSON.stringify(O));
console.log('odds done',Object.keys(O).length,'with lines',Object.values(O).filter(x=>x.length).length);
