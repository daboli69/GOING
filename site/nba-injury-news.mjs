// NBA Injury News: ESPN's injury report as a feed, newest update first, and who is listed for each upcoming game. The browser
// reads the report itself; the copy saved in the last deploy is the fallback.
// recentAbsences also names players in the forecast pages' "Check the news" note.
import {current as S,badge,box,cell,dataURL,empty,esc,get,select,table,team,tools} from './ui.mjs';
import {ESPN,sportPath,compactInjuries} from './feeds.mjs';
import {readJson} from './pro-refresh.mjs';
import {teamCode} from './market-watch-data.mjs';

const codes={Hawks:'ATL',Celtics:'BOS',Nets:'BKN',Hornets:'CHA',Bulls:'CHI',Cavaliers:'CLE',Mavericks:'DAL',Nuggets:'DEN',Pistons:'DET',Warriors:'GSW',Rockets:'HOU',
  Pacers:'IND',Clippers:'LAC',Lakers:'LAL',Grizzlies:'MEM',Heat:'MIA',Bucks:'MIL',Timberwolves:'MIN',Pelicans:'NO',Knicks:'NYK',Thunder:'OKC',Magic:'ORL','76ers':'PHI',
  Suns:'PHX',Blazers:'POR',Spurs:'SAS',Kings:'SAC',Raptors:'TOR',Jazz:'UTAH',Wizards:'WSH'};
const codeOf=name=>teamCode('nba',codes[String(name).split(' ').at(-1)]??'');
const isOut=x=>/^(out|suspended|suspension|inactive)$/i.test(x.status||'');
const time=x=>Date.parse(x.date)||0;
const when=t=>new Date(t).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

// {Team Name: [{name,pos,status,date,detail}]} -> one row per player, newest update first.
export function injuryRows(injuries){
  return Object.entries(injuries||{}).flatMap(([name,list])=>(Array.isArray(list)?list:[]).map(x=>({...x,team:codeOf(name)})))
    .filter(x=>x.team&&x.name).sort((a,b)=>time(b)-time(a)||a.name.localeCompare(b.name));
}
// Players whose entry changed in the last week. Longer absences are already in a team's recent results, so they explain less.
export function recentAbsences(injuries,code,now=Date.now(),days=7){
  const list=injuryRows(injuries).filter(x=>x.team===teamCode('nba',code)&&now-time(x)<=days*864e5);
  return {out:list.filter(isOut).map(x=>x.name),maybe:list.filter(x=>!isOut(x)).map(x=>x.name)};
}
// The report straight from ESPN, else the last saved copy. checked is null for the saved copy.
export async function readInjuries(){
  const live=await readJson(`${ESPN}/${sportPath.nba}/injuries`).then(j=>j?.injuries?.length?compactInjuries(j):null).catch(()=>null);
  if(live)return {injuries:live,checked:new Date().toISOString()};
  const saved=await get(dataURL('live/injuries-nba.json')).catch(()=>null);
  return saved&&Object.keys(saved).length?{injuries:saved,checked:null}:null;
}
export async function loadInjuryNews(){
  const [report,markets]=await Promise.all([readInjuries(),get(dataURL('market-watch/nba.json')).catch(()=>null)]);
  if(!report?.checked&&S.injuryNews?.checked)return S.injuryNews;   // what is on screen is newer than the saved copy
  if(!report)throw new Error('The injury report could not be read');
  return {...report,games:(markets?.games||[]).map(g=>({a:teamCode('nba',g.a),h:teamCode('nba',g.h),iso:g.iso}))};
}
const names=x=>[x.out.length&&esc(x.out.join(', ')),x.maybe.length&&`<span class="subtle">Questionable: ${esc(x.maybe.join(', '))}</span>`].filter(Boolean).join('<br>')||'<span class="subtle">No recent change</span>';
export function injuryNewsPage(d,now=Date.now()){
  const games=(d?.games||[]).filter(g=>Date.parse(g.iso)>now).sort((x,y)=>Date.parse(x.iso)-Date.parse(y.iso));
  const next=code=>games.find(g=>g.a===code||g.h===code), f=S.f||{};
  const rows=injuryRows(d?.injuries).filter(x=>(f.injuryStatus==='Out'?isOut(x):f.injuryStatus==='Questionable'?!isOut(x):true)&&(f.injuryTeams!=='Playing next'||next(x.team)));
  const checked=d?.checked?`Checked ${esc(when(Date.parse(d.checked)))} ET. This page looks again every three minutes while it is open.`:'ESPN could not be reached, so this is the copy saved at the last site update.';
  return `<h1>Injury News</h1><p class="subtle">Every NBA injury update, newest first, from ESPN’s injury report. ${checked}</p>`+
    (games.length?box('Recent absences in the next games',table(['Game','Tip','Away team','Home team'],games.map(g=>[cell(`${team(g.a)} <span class="muted">@</span> ${team(g.h)}`),esc(when(Date.parse(g.iso))),
      cell(names(recentAbsences(d.injuries,g.a,now)),'left'),cell(names(recentAbsences(d.injuries,g.h,now)),'left')]),{cls:'compact',wrap:'box'}),
      'Players listed out or questionable whose entry changed in the last seven days. Longer absences are in the list below.'):'')+
    box('Latest updates',tools(select('Status','injuryStatus',['All','Out','Questionable'])+select('Teams','injuryTeams',['All teams','Playing next']))+
      (rows.length?table(['Updated','Player','Team','Status','Next game','Report'],rows.map(x=>{const g=next(x.team);return [
        {...cell(esc(when(time(x)))+(now-time(x)<12*3600000?' '+badge('New','g'):'')),value:time(x)},esc([x.name,x.pos].filter(Boolean).join(' · ')),cell(team(x.team)),cell(badge(isOut(x)?'Out':x.status||'Unknown',isOut(x)?'r':'')),
        g?esc((g.a===x.team?'at '+g.h:'vs '+g.a)+', '+when(Date.parse(g.iso))):'—',cell(esc(x.detail||'—'),'left')];}),{cls:'compact',wrap:'box',sort:'nba-injury-news',limit:40}):empty('No players match these filters.')),
      'Times are Eastern and show when ESPN last changed the entry. “New” means the last 12 hours. ESPN calls questionable players Day-To-Day.')+
    '<p class="tiny">Sportsbooks usually move within minutes of this news, so use it to avoid a price or forecast that is out of date. The league’s own report: <a href="https://www.nba.com/players/injury-report" target="_blank" rel="noopener">NBA injury report</a>.</p>';
}
