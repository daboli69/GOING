// GOING FBS Ensemble Forecasts page. Built by scripts/fbs-ensemble.mjs (site/data/college/fbs-ensemble.json): three
// rating models replayed over every FBS game since 2022, stacked, plus kickoff weather with the NFL research applied.
import {current as S,esc,get,dataURL,today,dateLabel,tools,select,table,box,empty,pct,cell,grid,metric,espnLogo,badge} from './ui.mjs';

export const fbsEnsembleLoad=()=>get(dataURL('college/fbs-ensemble.json'),null);
const logo=t=>/^\d+$/.test(t.id)?`<img class="team-mark" src="${espnLogo('ncaa/500/'+t.id+'.png')}" alt="" loading="lazy" decoding="async" onerror="this.remove()"> `:'';
const name=t=>`<span class="team-inline">${logo(t)}${esc(t.abbr||t.name)}</span>`;
const kick=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const stamp=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' ET';
const one=x=>(Math.round(x*10)/10).toFixed(1);
const half=x=>x==null?'—':(Math.round(x*2)/2).toFixed(1);
// A home margin as a line for the favorite: +6.2 for the home side reads "HOME −6.2".
export const fbsLine=(g,margin)=>margin==null?'—':Math.abs(margin)<.05?'Pick’em':`${esc(margin>0?g.h.abbr:g.a.abbr)} −${one(Math.abs(margin))}`;
const rec=x=>`${x.w}-${x.l}${x.p?'-'+x.p:''}`;
const rate=x=>x.w+x.l?pct(x.w/(x.w+x.l),1):'—';

// Weather cell: the forecast, then the NFL total angle if one applies.
export function weatherCell(g){
  const w=g.weather;
  if(!w)return cell('<span class="muted">Forecast within 7 days of kickoff</span>','left');
  if(w.roof==='dome')return cell('Indoors','left');
  const play=w.play;
  return cell(esc(w.text)+(w.conditions?.length?`<br><strong>${esc(w.conditions.join(', '))}</strong>`:'')+
    (play?`<br>${badge(play.strength==='Play'?'Under angle':play.side+' lean',play.strength==='Play'?'g':'')} ${esc(play.side)} ${g.market?.total!=null?half(g.market.total):''}`+
      (w.adjTotal!=null?` <span class="tiny">weather-adjusted total ${one(w.adjTotal)}</span>`:''):''),'left');
}

function rows(games){
  return games.map(g=>{
    const f=g.forecast,m=g.market;
    const wp=f?Math.max(f.wpH,1-f.wpH):null, fav=f?(f.wpH>=.5?g.h:g.a):null;
    const mwp=m?.wpH!=null?(f?.wpH>=.5?m.wpH:1-m.wpH):null;
    const gap=f&&m?.spread!=null?f.margin+m.spread:null, tgap=f?.total!=null&&m?.total!=null?f.total-m.total:null;
    return [cell(`${name(g.a)} <span class="muted">${g.neutral?'vs':'at'}</span> ${name(g.h)}`+(g.note?`<br><span class="tiny">${esc(g.note)}</span>`:''),'left'),
      kick(g.start),
      f?`${esc(fav.abbr)} ${pct(wp)}`+(mwp!=null?`<br><span class="tiny">market ${pct(mwp)}</span>`:''):'—',
      f?fbsLine(g,f.margin):'—',
      m?.spread!=null?fbsLine(g,-m.spread):'—',
      gap==null?'—':`${esc(gap>0?g.h.abbr:g.a.abbr)} ${one(Math.abs(gap))}`,
      f?.total!=null?one(f.total):'—',
      m?.total!=null?half(m.total):'—',
      tgap==null?'—':`${tgap>0?'Over':'Under'} ${one(Math.abs(tgap))}`,
      weatherCell(g)];
  });
}

export function fbsEnsemblePage(feed){
  const head=`<h1>Ensemble Forecasts <span class="muted">· FBS</span></h1>`;
  if(!feed)return head+box('',empty('The FBS ensemble has not been published yet.'));
  const dates=[...new Set(feed.games.map(g=>g.date))].sort();
  const day=S.f.fbsEnsembleDay=dates.includes(S.f.fbsEnsembleDay)?S.f.fbsEnsembleDay:dates.includes(today)?today:dates[0];
  const games=feed.games.filter(g=>g.date===day);
  const meta=`<p class="subtle">Updated ${esc(stamp(feed.updated))}. Every FBS game since ${feed.seasons[0]} from ESPN, with DraftKings lines.</p>`;
  const controls=dates.length?tools(select('Day','fbsEnsembleDay',dates.map(d=>[d,dateLabel(d,true)]))):'';
  const how=`Three rating models feed one forecast: a margin Elo carried over from last season, power ratings on scoring margin, and separate offense and defense ratings that also give a total. Each is rescaled on past forecasts and weighted by its past accuracy (about one third each). Win chance assumes a game margin varies by ${one(feed.sd)} points around the forecast. Gap is how far the ensemble sits from the market, toward the team or side shown.`;
  const board=games.length?table(['Game','Kickoff (ET)','Win chance','Ensemble line','Market line','Spread gap','Ensemble total','Market total','Total gap','Weather'],rows(games),{cls:'compact'}):empty('No games on this day.');
  const h=feed.holdout||[];
  const research=table(['Season','Games','Margin error: market / ensemble','Total error: market / ensemble','Winners picked','Spread, 3+ gap','Total, 3+ gap'],
    h.map(r=>[cell(String(r.season),'left'),r.games.toLocaleString('en-US'),`${one(r.mktMae)} / ${one(r.mae)}`,`${one(r.mktTMae)} / ${one(r.tMae)}`,pct(r.winPct,1),
      `${rec(r.ats)} (${rate(r.ats)})`,`${rec(r.ou)} (${rate(r.ou)})`]),{cls:'compact'});
  const weatherNote=`<p>The weather column uses GOING LONG’s NFL weather research (rain, wind, cold and snow) on the college forecast for the stadium’s city at kickoff. <strong>It has not been tested on college games.</strong> College totals, offenses and kickers differ from the NFL, so treat these as NFL leans carried over, not tested college plays. The rain-forecast Under is the one angle that passed GOING’s NFL test; the rest are leans from a published NFL study.</p>`;
  const ratings=table(['Rank',{t:'Team',cls:'left'},'Power','Offense','Defense'],(feed.ratings||[]).map((r,i)=>[i+1,cell(esc(r.name||r.abbr),'left'),
    (r.net>0?'+':'')+one(r.net),r.off==null?'—':(r.off>0?'+':'')+one(r.off),r.def==null?'—':(r.def>0?'+':'')+one(r.def)]),{cls:'compact'});
  return head+meta+controls+
    box(`Forecasts, ${esc(dateLabel(day,true))}`,board,how)+
    box('Weather',weatherNote)+
    box('How accurate it is',
      `<p>In every holdout season the ensemble is less accurate than the closing line, by about 1 to 1.6 points per game on margins. It sees only scores: no injuries, opt-outs, transfers, coaching changes or recruiting. Bowl games add opt-outs and motivation, which the market prices and the model cannot. Spread bets where it sat 3+ points from the close won fewer than half the time in 2 of 3 seasons, short of the 52.4% needed at −110. Totals with a 3+ point gap swung from above break-even to below it from season to season, so they show no steady edge either. <strong>Use it as a second opinion, not as picks.</strong></p>`+research,
      'Each season was forecast by a stack fitted only on earlier seasons; the first season only warms the ratings up. Errors are mean absolute errors in points against the final score.')+
    box('Team ratings',`<p class="subtle">Points better than an average opponent on a neutral field, from this season with last season at reduced weight. Offense is points scored above average; defense is points held below average.</p>`+ratings);
}
