// Injury News, NBA and NFL: ESPN's injury report as a feed, newest update first, and who is listed for each upcoming game. The browser
// reads the report itself; the copy saved in the last deploy is the fallback.
// recentAbsences also names players in the forecast pages' "Check the news" note.
import {current as S,badge,box,cell,dataURL,empty,esc,get,search,select,table,team,tools} from './ui.mjs';
import {ESPN,sportPath,compactInjuries} from './feeds.mjs';
import {readJson} from './pro-refresh.mjs';
import {teamCode} from './market-watch-data.mjs';
import {nflTeams} from './config.mjs';

const codes={Hawks:'ATL',Celtics:'BOS',Nets:'BKN',Hornets:'CHA',Bulls:'CHI',Cavaliers:'CLE',Mavericks:'DAL',Nuggets:'DEN',Pistons:'DET',Warriors:'GSW',Rockets:'HOU',
  Pacers:'IND',Clippers:'LAC',Lakers:'LAL',Grizzlies:'MEM',Heat:'MIA',Bucks:'MIL',Timberwolves:'MIN',Pelicans:'NO',Knicks:'NYK',Thunder:'OKC',Magic:'ORL','76ers':'PHI',
  Suns:'PHX',Blazers:'POR',Spurs:'SAS',Kings:'SAC',Raptors:'TOR',Jazz:'UTAH',Wizards:'WSH'};
const nflCodes=Object.fromEntries(Object.entries(nflTeams).map(([code,[name]])=>[name,code]));
const codeOf=(name,sport)=>sport==='nfl'?teamCode('nfl',nflCodes[name]??''):teamCode('nba',codes[String(name).split(' ').at(-1)]??'');
const isOut=x=>/^(out|suspended|suspension|inactive)$/i.test(x.status||'');
const time=x=>Date.parse(x.date)||0;
const when=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

// {Team Name: [{name,pos,status,date,detail}]} -> one row per player, newest update first.
export function injuryRows(injuries,sport='nba'){
  return Object.entries(injuries||{}).flatMap(([name,list])=>(Array.isArray(list)?list:[]).map(x=>({...x,team:codeOf(name,sport)})))
    .filter(x=>x.team&&x.name&&!/^active$/i.test(x.status||'')).sort((a,b)=>time(b)-time(a)||a.name.localeCompare(b.name));
}
// Players whose entry changed in the last week. Longer absences are already in a team's recent results, so they explain less.
export function recentAbsences(injuries,code,now=Date.now(),days=7){
  const list=injuryRows(injuries).filter(x=>x.team===teamCode('nba',code)&&now-time(x)<=days*864e5);
  return {out:list.filter(isOut).map(x=>x.name),maybe:list.filter(x=>!isOut(x)).map(x=>x.name)};
}
// The report straight from ESPN, else the last saved copy. checked is null for the saved copy.
export async function readInjuries(sport='nba'){
  const live=await readJson(`${ESPN}/${sportPath[sport]}/injuries`).then(j=>j?.injuries?.length?compactInjuries(j):null).catch(()=>null);
  if(live)return {injuries:live,checked:new Date().toISOString()};
  const saved=await get(dataURL('live/injuries-'+sport+'.json')).catch(()=>null);
  return saved&&Object.keys(saved).length?{injuries:saved,checked:null}:null;
}
export async function loadInjuryNews(sport='nba'){
  const key=sport==='nfl'?'nflInjuryNews':'injuryNews';
  const [report,markets]=await Promise.all([readInjuries(sport),get(dataURL('market-watch/'+sport+'.json')).catch(()=>null)]);
  if(!report?.checked&&S[key]?.checked)return S[key];   // what is on screen is newer than the saved copy
  if(!report)throw new Error('The injury report could not be read');
  return {...report,games:(markets?.games||[]).map(g=>({a:teamCode(sport,g.a),h:teamCode(sport,g.h),iso:g.iso}))};
}
const names=x=>[x.out.length&&esc(x.out.join(', ')),x.maybe.length&&`<span class="subtle">Questionable: ${esc(x.maybe.join(', '))}</span>`].filter(Boolean).join('<br>')||'<span class="subtle">No recent change</span>';
export const nflInjuryNewsPage=(d,now=Date.now())=>injuryNewsPage(d,now,'nfl');
export function injuryNewsPage(d,now=Date.now(),sport='nba'){
  const nfl=sport==='nfl', find=String(S.f?.search||'').toLowerCase().trim();
  const games=(d?.games||[]).filter(g=>Date.parse(g.iso)>now).sort((x,y)=>Date.parse(x.iso)-Date.parse(y.iso));
  const next=code=>games.find(g=>g.a===code||g.h===code), f=S.f||{};
  const rows=injuryRows(d?.injuries,sport).filter(x=>(!find||(x.name+' '+x.team).toLowerCase().includes(find))&&(f.injuryStatus==='Out'?isOut(x):f.injuryStatus==='Questionable'?!isOut(x):true)&&(f.injuryTeams!=='Playing next'||next(x.team)));
  const checked=d?.checked?`Checked ${esc(when(Date.parse(d.checked)))} ET. This page looks again every three minutes while it is open.`:'ESPN could not be reached, so this is the copy saved at the last site update.';
  return `<h1>Injury News</h1><p class="subtle">Every ${nfl?'NFL':'NBA'} injury update, newest first, from ESPN’s injury report. ${checked}</p>`+
    (games.length&&!nfl?box('Recent absences in the next games',table(['Game','Tip','Away team','Home team'],games.map(g=>[cell(`${team(g.a)} <span class="muted">@</span> ${team(g.h)}`),esc(when(Date.parse(g.iso))),
      cell(names(recentAbsences(d.injuries,g.a,now)),'left'),cell(names(recentAbsences(d.injuries,g.h,now)),'left')]),{cls:'compact',wrap:'box'}),
      'Players listed out or questionable whose entry changed in the last seven days. Longer absences are in the list below.'):'')+
    box('Latest updates',tools(search('Player or team')+select('Status','injuryStatus',['All','Out','Questionable'])+select('Teams','injuryTeams',['All teams','Playing next']))+
      (rows.length?table(['Player','Status','Team','Updated','Next game','Report'],rows.map(x=>{const g=next(x.team);return [
        esc([x.name,x.pos].filter(Boolean).join(' · ')),cell(badge(isOut(x)?'Out':x.status||'Unknown',isOut(x)?'r':'')),cell(team(x.team)),{...cell(esc(when(time(x)))+(now-time(x)<12*3600000?' '+badge('New','g'):'')),value:time(x)},
        g?esc((g.a===x.team?'at '+g.h:'vs '+g.a)+', '+when(Date.parse(g.iso))):'—',cell(esc(x.detail||'—'),'left')];}),{cls:'compact',wrap:'box',sort:sport+'-injury-news',limit:40,cards:'TPssxx'}):empty('No players match these filters.')),
      'Times are Eastern and show when ESPN last changed the entry. “New” means the last 12 hours.'+(nfl?'':' ESPN calls questionable players Day-To-Day.'))+
    '<p class="tiny">Sportsbooks usually move within minutes of this news, so use it to avoid a price or forecast that is out of date. The league’s own report: '+(nfl?'<a href="https://www.nfl.com/injuries/" target="_blank" rel="noopener">NFL injury report</a>':'<a href="https://www.nba.com/players/injury-report" target="_blank" rel="noopener">NBA injury report</a>')+'.</p>';
}
