// Tonight: one page for the day. Your bets, picks still open, injury news and every NBA and NFL game with its lines.
// It reads what other pages already use, so it costs no odds requests.
import {badge,box,dataURL,dateKey,empty,esc,get,local,logo,table} from './ui.mjs';
import {href} from './config.mjs';
import {bet,gameBets} from './bet-slip.mjs';
import {betName} from './book-lag-names.mjs';
import {loadBookLag,loadNflBookLag,todayPlays} from './book-lag-page.mjs';
import {readInjuries,injuryRows} from './nba-injury-news.mjs';
import {loadPicks,picksSection} from './tonight-picks-view.mjs';
import {marketSnapshot,teamCode} from './market-watch-data.mjs';

const HOUR=36e5, SPORTS=['nba','nfl'];
const clock=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'});
export async function loadTonight(){
  const quiet=p=>p.catch(()=>null);
  const [nbaLag,nflLag,nbaGames,nflGames,nbaHurt,nflHurt,picks]=await Promise.all([quiet(loadBookLag()),quiet(loadNflBookLag()),
    get(dataURL('market-watch/nba.json'),null),get(dataURL('market-watch/nfl.json'),null),quiet(readInjuries('nba')),quiet(readInjuries('nfl')),quiet(loadPicks())]);
  if(![nbaLag,nflLag,nbaGames,nflGames,picks].some(Boolean))throw new Error('No feed could be read');
  return {picks,lag:{nba:nbaLag,nfl:nflLag},games:{nba:nbaGames,nfl:nflGames},hurt:{nba:nbaHurt,nfl:nflHurt},read:new Date().toISOString()};
}
// Today's games, plus the ones that started in the last four hours. After midnight a late game still counts as tonight.
export function tonightGames(d,now=Date.now()){
  const day=dateKey(new Date(now));
  return SPORTS.flatMap(sport=>(marketSnapshot(d?.games?.[sport])?d.games[sport].games:d?.games?.[sport]?.games??[]).map(g=>({sport,iso:g.iso,a:teamCode(sport,g.a),h:teamCode(sport,g.h)})))
    .filter(g=>{const t=Date.parse(g.iso);return t>now-4*HOUR&&(dateKey(new Date(t))===day||t<now);}).sort((x,y)=>x.iso.localeCompare(y.iso)||x.a.localeCompare(y.a));
}
export function openPlays(d,now=Date.now()){
  return SPORTS.flatMap(sport=>d?.lag?.[sport]?todayPlays(d.lag[sport]).filter(f=>f.open&&Date.parse(f.tip)>now).map(f=>({...f,sport})):[]).sort((x,y)=>x.tip.localeCompare(y.tip));
}
export function tonightPage(d,now=Date.now()){
  const day=dateKey(new Date(now)), mine=local('plays',[]).filter(p=>p.date===day), games=tonightGames(d,now), open=openPlays(d,now);
  const playing=new Set(games.map(g=>g.sport+g.a).concat(games.map(g=>g.sport+g.h)));
  const news=SPORTS.flatMap(sport=>injuryRows(d?.hurt?.[sport]?.injuries,sport).filter(x=>playing.has(sport+x.team)&&now-Date.parse(x.date)<24*HOUR).map(x=>({...x,sport})))
    .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const link=(path,text)=>`<a class="pill" href="${href(path)}">${esc(text)}</a>`;
  const live=games.some(g=>g.sport==='nba'&&Date.parse(g.iso)<now);
  return `<h1>Tonight</h1><p class="subtle">The picks, your bets, injury news and the games, in one place.</p>`+
    picksSection(d?.picks,{now,games:d?.games?.nba&&d.games.nfl?games.map(g=>({sport:g.sport,start:Date.parse(g.iso)})):null})+
    box('Your bets',(mine.length?`<ul class="tonight-mine">${mine.map(p=>`<li><strong>${esc(p.title)}</strong> ${esc([p.side,p.line,p.odds].filter(x=>x!=null&&x!=='').join(' · '))}</li>`).join('')}</ul>`:'<p class="subtle">None saved for today. Tap + beside a price to start your slip.</p>')+`<div class="tools">${link('plays.html','My Plays')}${live?link('up/live.html','NBA Live'):''}</div>`)+
    '<div id="open-book-lag">'+box('Book Lag picks still open',(open.length?table(['Bet','Price','Sport','Start'],open.map(f=>[esc(betName({...f,player:f.name,market:f.stat})),
      bet({sport:f.sport,player:f.name,market:f.stat,side:f.side,line:f.line,tip:f.tip,game:f.matchup??f.game,book:f.book,price:f.american}),f.sport.toUpperCase(),esc(when(f.tip))]),{cls:'compact',cards:'TPss'}):
      '<p class="subtle">Nothing open right now. That is normal: a pick is only here while a book’s price is behind Kalshi’s.</p>')+
      `<p class="tiny">Book Lag picks at the last check. They have beaten the final price; a profit is not proven.</p><div class="tools">${link('up/book-lag.html','NBA Book Lag')}${link('long/book-lag.html','NFL Book Lag')}</div>`)+'</div>'+
    box('Games',games.length?games.map(g=>`<div class="game-bet-block"><strong>${esc(g.a)} @ ${esc(g.h)}</strong> <span class="tiny">${g.sport.toUpperCase()} · ${Date.parse(g.iso)<now?'started '+clock(g.iso):clock(g.iso)+' ET'}</span>${Date.parse(g.iso)>now?gameBets(g.sport,g.a,g.h,{tip:g.iso}):''}<div class="tools">${g.sport==='nba'?link('up/','Forecast')+link('up/trends.html','Trends')+link('up/all-props.html','Props'):link('long/','Forecast')+link('long/trends.html','Trends')+link('long/td-board.html','TD Board')}</div></div>`).join(''):empty('No NBA or NFL games left today.'))+
    box('Injury news for these games',(news.length?table(['Player','Team','Status','Updated','Report'],news.slice(0,40).map(x=>[esc([x.name,x.pos].filter(Boolean).join(' · ')),`<span class="team-inline">${logo(x.team,x.sport)} ${esc(x.team)}</span>`,badge(x.status||'Unknown',/^out/i.test(x.status)?'r':''),esc(when(x.date)),esc(x.detail||'—')]),{cls:'compact',cards:'TPPsx',limit:12}):
      '<p class="subtle">No change in the last 24 hours for a team playing today.</p>')+`<div class="tools">${link('up/injury-news.html','NBA injuries')}${link('long/injury-news.html','NFL injuries')}</div>`);
}
