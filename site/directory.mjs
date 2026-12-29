import {christmasOpen,routes,sections,href,inSeason} from './config.mjs';
import {dateKey,esc} from './ui.mjs';

// Everyday words people type that no page title uses.
const words=[
  [/^nba-live$/,'live betting in game in-game ingame halftime score scores scoreboard box score right now tonight prices'],
  [/^(td|nfl-best|nfl-tdboard|endzone|nfl-td-jackpot|nfl-parlays)$/,'touchdown touchdowns anytime td scorer'],
  [/(-models|-ensemble)$|^(market-watch|college-slate|college-lines|nfl-models)$/,'moneyline spread total winner odds lines picks predictions'],
  [/^(nfl-preview|nhl-preview|keys|nba-roles|n(ba|fl)-injury-news|nhl-lines)$/,'injury injuries lineup lineups who is out'],
  [/(-sgp)$/,'sgp same game parlay'],
  [/^yard-(board|top|picks|daily|converge)$/,'home run home runs homer hr'],
  [/^(payout-builder|nba-parlays|nfl-parlays|nfl-target-odds|yard-parlays|yard-sgp)$/,'parlay builder parlays ticket'],
  [/^plus-ev$/,'ev +ev plus ev positive expected value edge sharp pinnacle novig kalshi fanatics draftkings nba nfl'],
  [/^calculators$/,'calculator promo profit boost bonus bet free bet fancash hedge arbitrage vig no-vig converter odds half point key numbers kalshi'],
  [/^tonight$/,'today tonight games schedule slate'],
  [/^(basket)$/,'first basket scorer fb'],
  [/^(tracker|nba-parlay-tracker|nfl-parlay-tracker|yard-record|sources)$/,'record results win rate history roi'],
  [/^(best-bets)$/,'best bets picks today'],
  [/^(nfl-weather|yard-weather|nfl-weather-research)$/,'wind rain temperature snow'],
  [/^(nhl-props)$/,'goalscorer shots on goal saves'],
  [/^n(ba|fl)-injury-news$/,'hurt injured status out doubtful questionable who is playing news'],
  [/^(nba-jackpot|nfl-td-jackpot|court|endzone|crease|ice|hat)$/,'promo promos fanatics parlay jackpot free'],
  [/^(payout-builder)$/,'fanatics parlay bet slip build draftkings bonus bet'],
  [/^(n(ba|fl)-(book-lag|price-finder))$/,'best price better odds kalshi fanatics draftkings alerts discord value bet slip line shopping'],
  [/^market-watch$/,'best price kalshi odds compare lines'],
  [/^nba-props$/,'props 3s threes three pointers pra points rebounds assists double double steals blocks over under'],
  [/^nba-book-lag$/,'pra double double triple double steals blocks'],
  [/^nfl-(props|best|tdboard)$/,'props over under yards catches receptions'],
  [/^tracker$/,'yesterday today results how did picks do graded'],
  [/^updates$/,'whats new what’s new changes news'],
  [/^myplays$/,'favorites saved bets my bets slip'],
  [/^(keys|standouts|zones|types|nba-roles|nfl-preview|td|drives)$/,'matchup matchups defense'],
  [/^(best-bets)$/,'ev value edge']
];
// Always derive shortcuts from the actual routes, including query and hash views.
export function directoryLinks(sport='',day=dateKey()){
  const groups=new Map();
  for(const r of routes){
    if(r.id==='christmas-ladder'&&!christmasOpen(day))continue;
    const label=sections[r.sport]?.name||'GOING';
    if(!groups.has(label))groups.set(label,[]);
    groups.get(label).push(r);
  }
  // The sport being read comes first, then the site's own tools, then sports in season, then the rest.
  const rank=name=>{
    const key=Object.keys(sections).find(k=>sections[k].name===name);
    return key&&key===sport?0:!key?1:inSeason(sections[key])?2:3;
  };
  return [...groups].sort((a,b)=>rank(a[0])-rank(b[0])).map(([name,entries])=>`<section><h3>${esc(name)}</h3>${entries.map(r=>{
    const title=r.id==='home'?'Home':r.title;
    const keywords=[name,sections[r.sport]?.sport,r.sport,r.group,title,r.path,['nba-parlays','nfl-parlays'].includes(r.id)?'player props':'',...words.filter(([test])=>test.test(r.id)).map(([,w])=>w)].join(' ').toLowerCase();
    return `<a href="${href(r.path)}" data-find="${esc(keywords)}">${esc(title)}</a>`;
  }).join('')}</section>`).join('');
}
