import {current as S,box,empty,esc,espnLogo,pct,round,select,table,tools} from './ui.mjs';

const chance=p=>Number.isFinite(p)?p>0&&p<.001?'&lt;0.1%':pct(p,1):'—';
const fmt=(x,d)=>Number.isFinite(x)?round(x,d):'—';
const eastern=(value,withTime=true)=>new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',
  ...(withTime?{hour:'numeric',minute:'2-digit',timeZoneName:'shortGeneric'}:{})}).format(new Date(value));
const teamName=t=>t?`<span class="cfp-team"><small class="cfp-seed" aria-label="Seed ${esc(t.seed)}">${esc(t.seed)}</small>
  <img class="team-mark" src="${espnLogo('ncaa/500/'+encodeURIComponent(t.id)+'.png')}" alt="" loading="lazy" decoding="async">
  <span>${esc(t.name)}</span></span>`:'<span class="subtle">Winner to be determined</span>';
const pickName=t=>t?esc(t.name):'Awaiting projection';

function bracketCard(g,byId,byKey){
  const ev=g.evidence, p=ev?.pHome;
  const name=g.bowl||(g.teams[1]?byId.get(g.teams[1])?.name+' hosts':'Campus game');
  const slotTitle=g.result?'Final':g.live?'In progress · model baseline':g.confirmed?'Scheduled matchup':'Projected matchup';
  const tie=p===.5;
  const origins=g.sources.filter(Boolean).map(key=>{
    const prior=byKey.get(key);
    return prior.bowl??prior.teams.map(id=>byId.get(id)?.name).filter(Boolean).join(' / ');
  }).filter(Boolean);
  const teams=g.teams.map((id,i)=>{
    const value=g.result?.[i]??(Number.isFinite(p)?chance(i===1?p:1-p):'—');
    return `<li class="cfp-slot${id&&id===g.pick?' cfp-advances':''}">${teamName(byId.get(id))}
      <strong>${value}</strong></li>`;
  }).join('');
  return `<article class="cfp-game" data-cfp-game="${esc(g.key)}"><div class="cfp-game-top">
    <h3>${esc(name)}</h3>${g.start?`<span class="tiny">${esc(eastern(g.start))}</span>`:''}</div>
    <ul aria-label="${g.result?'Final scores':'Win chance by team'}">${teams}</ul>
    <p class="cfp-game-status"><span>${slotTitle}</span>${g.pick?`<span>${g.result?'Advances':g.scenario?'Scenario result':tie?'Toss-up · path pick':'Pick'} · ${pickName(byId.get(g.pick))}</span>`:''}</p>
    ${origins.length?`<p class="tiny cfp-feeds">From ${esc(origins.join(' and '))}</p>`:''}</article>`;
}

function matchupEvidence(g,byId){
  const names=g.teams.map(id=>byId.get(id)?.name??'TBD').map(esc);
  const ev=g.evidence;
  if(g.result)return `<p class="subtle">Final · ${names[0]} ${g.result[0]}, ${names[1]} ${g.result[1]}.</p>`;
  if(!ev)return empty('This matchup is waiting for both teams or enough completed games.');
  const rows=[
    ['Model win chance',chance(1-ev.pHome),chance(ev.pHome)],
    ['Elo-only win chance',chance(1-ev.baseline),chance(ev.baseline)],
    ['Season Elo',...ev.elo.map(x=>fmt(x,0))],['Completed games used',...ev.games],
    ['Passing EPA per play',...ev.units.map(x=>fmt(x?.pass,3))],
    ['Passing EPA allowed',...ev.units.map(x=>fmt(x?.defPass,3))],
    ['Rushing EPA per play',...ev.units.map(x=>fmt(x?.rush,3))],
    ['Rushing EPA allowed',...ev.units.map(x=>fmt(x?.defRush,3))],
    ['Efficiency profile as of',...ev.units.map(x=>x?.start?esc(eastern(x.start,false)):'—')],
  ];
  const favored=ev.margin>0?names[1]:names[0];
  const margin=Number.isFinite(ev.margin)?(ev.method==='best'||ev.method==='v2'?' · Forecast margin ':' · Schedule-adjusted neutral margin ')+(ev.margin===0?'even':favored+' by '+fmt(Math.abs(ev.margin),1)):'';
  const drivers=ev.drivers?.map(d=>esc(d.label)+' favors '+names[d.side]).join(' · ');
  return `<p class="subtle">${{best:'GOING FBS v2 with the current line',v2:'GOING FBS v2',matchup:'Matchup model'}[ev.method]||'Season Elo baseline'} ·
    ${g.neutral?'Neutral site':`${names[1]} home field`}${margin}</p>`+
    (drivers?`<p class="subtle">${drivers}</p>`:'')+
    table(['Matchup inputs',...names],rows,{cls:'compact cfp-evidence-table'})+
    '<p class="tiny">EPA is expected points added per play. Lower EPA allowed is better for the defense. Profile dates can differ by team.</p>';
}

function firstRoundOutlook(outlook,byId){
  if(!outlook)return '';
  const {counts,title,contender}=outlook, team=byId.get(contender);
  const bestCount=counts?.indexOf(Math.max(...counts));
  const semifinalists=n=>n===1?'first-round team in the semifinals':'first-round teams in the semifinals';
  const history=`<details class="cfp-method"><summary>Playoff history · First-round teams won 7 of 8 quarterfinals</summary>
    <ul class="cfp-history">
      <li><strong>2024–25.</strong> All four bye teams lost in the quarterfinals. No. 8 Ohio State beat No. 7 Notre Dame for the title.</li>
      <li><strong>2025–26.</strong> Only No. 1 Indiana won its quarterfinal among the bye teams. Indiana beat No. 10 Miami for the title.</li>
    </ul>
    <p class="tiny">The 2024–25 byes went to conference champions. In 2025–26 they went to the four highest-ranked teams.
    The model uses the current teams and matchups. <a href="https://collegefootballplayoff.com/sports/2019/5/22/history">Official results</a> ·
    <a href="https://collegefootballplayoff.com/news/2025/5/22/2526-seeding-rev">Bye rule change</a></p></details>`;
  return box('First-round upset outlook',
    `${counts?`<p><strong>${chance(1-counts[0])}</strong> chance of at least one first-round team reaching the semifinals
      ${Number.isFinite(title)?`· <strong>${chance(title)}</strong> chance a first-round team wins the title`:''}</p>`:
      '<p class="subtle">Waiting for complete quarterfinal probabilities.</p>'}
    ${team?`<p class="subtle">Best chance among first-round teams to reach the semifinals · <strong>${esc(team.name)} ${chance(team.advance[1])}</strong></p>`:''}
    ${counts?`<details class="cfp-method"><summary>How many first-round teams reach the semifinals?</summary>
      <p class="tiny">Most likely count · ${bestCount} ${semifinalists(bestCount)} (${chance(counts[bestCount])}). All four bye teams advancing is ${chance(counts[0])}.</p>
      ${table(['First-round teams in the semifinals','Model chance'],counts.map((p,i)=>[i,chance(p)]),{cls:'compact'})}</details>`:''}
    ${history}`);
}

export function fbsPlayoffPage(playoff){
  const head='<h1>College Football Playoff</h1>';
  if(!playoff)return head+box('',empty('Playoff projections will appear when GOING has the official bracket for this season.'));
  const {teams,updated,validation,source,schedule,season,firstRoundRun,outlook}=playoff;
  const byId=new Map(teams.map(t=>[t.id,t]));
  if(!firstRoundRun||S.f.cfpView!=='firstRound')S.f.cfpView='favorites';
  const scenario=S.f.cfpView==='firstRound'?firstRoundRun:null;
  const {rounds,champion}=scenario??playoff;
  const scenarioTeam=byId.get(firstRoundRun?.team);
  const games=rounds.flatMap(r=>r.games);
  const byKey=new Map(games.map(g=>[g.key,g]));
  const selected=byKey.get(S.f.cfpGame)??games[0];
  S.f.cfpGame=selected.key;
  const ranked=teams.slice().sort((a,b)=>(b.advance.at(-1)??-1)-(a.advance.at(-1)??-1)||a.seed-b.seed);
  const leader=ranked.every(t=>t.advance.at(-1)!=null)?ranked[0]:null;
  const final=rounds.at(-1).games[0],finished=Boolean(final.result);
  const bracket=`<div class="cfp-bracket">${rounds.map(r=>`<section class="cfp-round"><h2>${esc(r.name)}</h2>
    <div class="cfp-round-games">${r.games.map(g=>bracketCard(g,byId,byKey)).join('')}</div></section>`).join('')}</div>`;
  const method=validation?`<p class="subtle">${esc(eastern(validation.start+'T12:00:00Z',false))}–${esc(eastern(validation.end+'T12:00:00Z',false))}
    replay · ${validation.games} matched games ·
    Brier ${fmt(validation.matchup.brier,3)} matchup / ${fmt(validation.baseline.brier,3)} Elo ·
    Log loss ${fmt(validation.matchup.logLoss,3)} matchup / ${fmt(validation.baseline.logLoss,3)} Elo.
    ${validation.selected?'The bracket uses the matchup model where inputs are available.':'The bracket uses season Elo based on this comparison.'}</p>`:'';
  return `${head}<div class="cfp-leaders">
    <section class="panel cfp-leader"><h2>${finished?'National champion':scenario?'Scenario bracket winner':'Projected bracket winner'}</h2>
    <strong>${pickName(byId.get(champion))}</strong><p class="subtle">${finished?'Official final result':scenario?
      'If '+esc(scenarioTeam.name)+' reaches the semifinals':'Follows the winner projected in each game'}.</p></section>
    <section class="panel cfp-leader"><h2>Highest title probability</h2>
    <strong>${leader?pickName(leader)+' · '+chance(leader.advance.at(-1)):'Awaiting full field coverage'}</strong>
    <p class="subtle">Accounts for every possible opponent.</p></section></div>
    <p class="subtle">Season ${esc(season)} · Model updated ${esc(eastern(updated))} ·
    <a href="${esc(source)}">Official bracket</a> · <a href="${esc(schedule)}">CFP schedule</a></p>`+
    firstRoundOutlook(outlook,byId)+
    (scenarioTeam?tools(select('Bracket view','cfpView',[['favorites','Game-by-game favorites'],['firstRound',scenarioTeam.name+' reaches the semifinals']])):'')+
    (scenario?`<p class="subtle">This view advances ${esc(scenarioTeam.name)} through the quarterfinal. Game percentages still show the model estimates for each matchup.</p>`:'')+
    bracket+
    box('Advancement probabilities',table(['Team','Reach quarters','Reach semis','Reach final','Win title'],
      ranked.map(t=>[teamName(t),t.seed<=4?'Bye':chance(t.advance[0]),...t.advance.slice(1).map(chance)]),{cls:'compact cfp-odds-table'})+
      '<p class="tiny">Game percentages apply to the two teams shown. Advancement probabilities include alternate paths and update as final results are published.</p>')+
    box('Matchup evidence',tools(select('Game','cfpGame',games.map(g=>[g.key,g.bowl??g.teams.map(id=>byId.get(id)?.name??'TBD').join(' at ')])))+
      matchupEvidence(selected,byId)+`<details class="cfp-method"><summary>Model and validation</summary>
      <p class="subtle">Games with both teams set use the same win chance as <a href="models.html">Ensemble Forecasts</a>, which counts missing players and the current line. Later rounds use GOING FBS v2 on a neutral field with everyone playing, so a new injury or opt-out is not in those numbers yet. Exact 50–50 picks use the higher seed for the displayed path.</p>
      ${method}<p class="subtle">Play-by-play is from SportsDataverse. Scores and kickoff times are from ESPN.</p></details>`);
}
