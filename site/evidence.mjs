// Evidence levels, weakest to strongest, for every GOING tool that makes picks. Computed at deploy time from the Pick
// Tracker (scripts/evidence.mjs writes data/evidence.json) and shown as a badge under each tool page's title.
//   1 Too few prices to judge: graded, but too few priced picks to say anything about the price.
//   2 Not proven: 30+ priced picks over 30+ games, but the edge over the price is not proven (t under 3).
//   3 Edge over price: the average of (outcome - price paid, fees in) has t of 3 or more, each game counted once.
//   4 Closing value and out of sample: level 3, plus a positive closing-value record and a passed forward test.
import {moreTimes,luck} from './plain-chance.mjs';
import {esc} from './ui.mjs';
import {BASE} from './config.mjs';

export const LEVELS={1:'Too few prices to judge',2:'Not proven',3:'Beats the price',4:'Beats the price, confirmed'};
export const MIN_PRICED=30, T_BAR=3;

// Pick Tracker tools behind each tool page (sport:route id).
export const ROUTE_TOOLS={
  'nba:nba-props':['nba-props'],'nba:nba-models':['nba-model'],
  'nfl:nfl-models':['nfl-model'],'nfl:nfl-best':['nfl-best'],'nfl:nfl-props':['nfl-props'],'nfl:td':['nfl-td'],
  'nhl:nhl-props':['nhl-best','nhl-goals','nhl-points','nhl-saves','nhl-shots'],
  'cwb:college-slate':['cwb-baseline'],
  'fbs:college-slate':['fbs-baseline','fbs-spread','fbs-total'],'ufc:ufc-forecasts':['ufc-ensemble','ufc-baseline'],
  'mlb:yard-top':['yard-top'],'mlb:yard-board':['yard-heat70'],'mlb:yard-hits':['yard-hits','yard-hrr'],'mlb:yard-ks':['yard-ks']
};
// Pick tools that keep their own record on the page instead of in the Pick Tracker: not on the scale yet.
export const OWN_BADGE=new Set(['nba:nba-book-lag','nfl:nfl-book-lag','nba:nba-price-finder','nfl:nfl-price-finder','nfl:nfl-teasers','nfl:nfl-prop-pattern']);
export const OWN_RECORD=new Set(['nba:nba-parlays','nba:nba-sgp','nba:court','nba:basket','nba:nba-jackpot','nba:nba-trends','nba:nba-fair',
  'nfl:nfl-tdboard','nfl:nfl-parlays','nfl:nfl-target-odds','nfl:nfl-sgp','nfl:endzone','nfl:nfl-td-jackpot',
  'nfl:nfl-trends','nfl:nfl-weather','nhl:nhl-ensemble','nhl:crease','nhl:ice','nhl:hat','cbb:cbb-ensemble','cbb:college-slate','fbs:fbs-ensemble','fbs:fbs-trends']);

// The level from a record's numbers: graded picks, priced picks, games, edge over price, its t, and closing value.
export function evidenceLevel({graded=0,priced=0,games=0,edge=null,t=null,clv=null,forward=false}={}){
  if(!graded)return null;
  if(priced<MIN_PRICED||games<MIN_PRICED)return {level:1,name:LEVELS[1],detail:`${graded.toLocaleString('en-US')} graded picks, ${priced} with a price: too few priced picks to judge against the price.`};
  const e=edge==null?'No comparison with the price yet':'These picks won '+moreTimes(edge)+' than their prices needed';
  if(!(t>=T_BAR&&edge>0))return {level:2,name:t<=-2?'Behind the price':LEVELS[2],...(t<=-2?{behind:true}:{}),detail:`${priced.toLocaleString('en-US')} priced picks over ${games.toLocaleString('en-US')} games. ${e}`+
    (t<=-2?', fees included, and that is unlikely to be bad luck. Most are tracked at Kalshi’s price; a sportsbook’s margin is usually larger.':`, which ${luck(t)}.`)};
  if(!(clv?.mean>0&&clv?.low>0&&forward))return {level:3,name:LEVELS[3],detail:`${e} (very unlikely to be luck) over ${games.toLocaleString('en-US')} games. Not yet confirmed against final prices and in a forward test.`};
  return {level:4,name:LEVELS[4],detail:`${e} (very unlikely to be luck). They also beat the final price and passed a forward test.`};
}

const routeKey=route=>route?.sport+':'+route?.id;
export function evidenceBadge(route,evidence){
  const key=routeKey(route);
  if(OWN_BADGE.has(key))return '';
  const link=`<a href="${BASE}tracker.html">Pick Tracker</a>`;
  if(OWN_RECORD.has(key))return `<p class="evidence-badge" data-level="0"><span class="badge">Evidence: not on the scale yet</span> <span class="tiny subtle">It keeps its own record, shown on its page or tracker once games are graded. This scale only covers tools in the ${link}.</span></p>`;
  if(!ROUTE_TOOLS[key])return '';
  const e=evidence?.routes?.[key];
  if(!e)return `<p class="evidence-badge" data-level="0"><span class="badge">Evidence: no graded picks yet</span></p>`;
  const steps=[1,2,3,4].map(n=>`<i class="${!e.behind&&n<=e.level?'on':''}" title="${esc(LEVELS[n])}"></i>`).join('');
  return `<p class="evidence-badge" data-level="${e.level}"><span class="badge ${e.level>=3?'g':''}">Evidence${e.behind||e.level<3?'':` ${e.level} of 4`}: ${esc(e.name)}</span>`+
    `<span class="evidence-steps" aria-hidden="true">${steps}</span> <span class="tiny subtle">${esc(e.detail)} From the ${link}.</span></p>`;
}
// Places the badge under the page's first heading (once).
export function placeEvidence(main,route,evidence){
  if(!main||main.querySelector('.evidence-badge'))return;
  const html=evidenceBadge(route,evidence);
  if(!html)return;
  const h1=main.querySelector('h1');
  if(h1)h1.insertAdjacentHTML('afterend',html);
}
