// FBS v2 raw layer 2: schedule facts (neutral site, venue, conference game) from ESPN's scoreboard and opening and
// closing lines from ESPN's odds feed (every book it lists, including its "Opening" line on older seasons), 2014 on.
//   node research/fbs-v2/lines.mjs [first last]   -> research/fbs-v2/data/lines.json
import {writeFile,readFile} from 'node:fs/promises';
import {seasonGames} from '../../scripts/fbs-history.mjs';

const CORE='https://sports.core.api.espn.com/v2/sports/football/leagues/college-football';
const out=new URL('./data/lines.json',import.meta.url);
async function getJson(url){
  for(let i=0;i<4;i++){
    try{const r=await fetch(url,{signal:AbortSignal.timeout(20000)});if(r.ok)return await r.json();if(r.status===404)return null;}catch{}
    await new Promise(d=>setTimeout(d,1000*(i+1)));
  }
  return null;
}
const num=x=>{const v=parseFloat(String(x??'').replace(/[^\d.+-]/g,'').replace(/^[ou]/,''));return Number.isFinite(v)?v:null;};
const pk=x=>/^(pk|even|pick)/i.test(String(x??''))?0:num(x);
const median=a=>{const s=a.filter(Number.isFinite).sort((x,y)=>x-y);return s.length?(s.length%2?s[(s.length-1)/2]:(s[s.length/2-1]+s[s.length/2])/2):null;};
// Home spread in ESPN's sign (negative = home favored).
export function linesOf(items){
  const books=(items||[]).filter(x=>x&&!/live/i.test(x.provider?.name||''));
  const opening=books.filter(x=>/^opening$/i.test(x.provider?.name||''));
  const rest=books.filter(x=>!/^opening$/i.test(x.provider?.name||''));
  const home=(x,k)=>pk(x.homeTeamOdds?.[k]?.pointSpread?.american);
  const openSpread=median([...opening.map(x=>home(x,'current')??x.spread),...rest.map(x=>home(x,'open'))]);
  const closeSpread=median(rest.map(x=>home(x,'close')??home(x,'current')??(Number.isFinite(x.spread)?x.spread:null)));
  const openTotal=median([...opening.map(x=>x.overUnder),...rest.map(x=>num(x.open?.total?.american??x.open?.total?.alternateDisplayValue))]);
  const closeTotal=median(rest.map(x=>num(x.close?.total?.american??x.close?.total?.alternateDisplayValue)??x.overUnder));
  const ml=k=>median(rest.map(x=>num(x[k]?.close?.moneyLine?.american)??(Number.isFinite(x[k]?.moneyLine)?x[k].moneyLine:null)));
  return {openSpread,closeSpread,openTotal,closeTotal,aml:ml('awayTeamOdds'),hml:ml('homeTeamOdds'),books:rest.map(x=>x.provider?.name).join('|')};
}

async function main(){
  const [lo,hi]=process.argv.length>3?[+process.argv[2],+process.argv[3]]:[2014,2026];
  const prior=JSON.parse(await readFile(out,'utf8').catch(()=>'[]'));
  const all=prior.filter(g=>g.season<lo||g.season>hi);
  for(let y=lo;y<=hi;y++){
    const games=(await seasonGames(y)).filter(g=>g.as!=null);
    let i=0;
    await Promise.all(Array.from({length:12},async()=>{
      while(i<games.length){const g=games[i++];Object.assign(g,linesOf((await getJson(`${CORE}/events/${g.id}/competitions/${g.id}/odds?limit=50`))?.items));}
    }));
    all.push(...games);
    console.log(y,games.length,'games',games.filter(g=>g.closeSpread!=null).length,'close',games.filter(g=>g.openSpread!=null).length,'open');
    await writeFile(out,JSON.stringify(all));
  }
}
if(import.meta.url===`file://${process.argv[1]}`)main().catch(e=>{console.error(e);process.exit(1);});
