// The bet types added to Book Lag on December 28, 2026, and how a play is written out. Shared by the alerts and the pages.
// `more` maps the odds provider's market (":team" for a team total, ":h1" and ":q1" for part of the game) to GOING's name.
const lines={h2h:'Moneyline',spreads:'Spread',totals:'Total','totals:team':'Team total','spreads:h1':'1st half spread','totals:h1':'1st half total',
  'spreads:q1':'1st quarter spread','totals:q1':'1st quarter total'};
export const more={
  nba:{player_points_rebounds_assists:'Pts+Reb+Ast',player_steals:'Steals',player_blocks:'Blocks',player_double_double:'Double-double',player_triple_double:'Triple-double',...lines},
  nfl:{player_2plus_td:'2+ TDs',player_1st_td:'First TD',...lines,'totals:team:h1':'1st half team total'},
  fbs:{h2h:'Moneyline',spreads:'Spread',totals:'Total'}   // +EV Bets only
};
const names=new Set(Object.values(more).flatMap(Object.values));
export const isMore=market=>names.has(market);
const yes={'Double-double':['to get a double-double','no double-double'],'Triple-double':['to get a triple-double','no triple-double'],
  '2+ TDs':['to score 2+ TDs','under 2 TDs'],'First TD':['to score the first TD','not to score the first TD'],'Anytime TD':['to score a TD','not to score a TD']};
// A spread or moneyline is stored as the home team's margin: Over 4.5 is home -4.5, Under 4.5 is away +4.5.
export function betName({player,market,side,line,matchup}){
  const over=side==='Over', part=market.match(/^1st (half|quarter) /)?.[0]??'', kind=part?market.slice(part.length):market.toLowerCase();
  if(yes[market])return player+' '+yes[market][over?0:1];
  if(!isMore(market)||!/^(moneyline|spread|total|team total)$/.test(kind))return `${player} ${side} ${line} ${market}`;
  if(kind==='total')return `${player} ${part}${side} ${line} points`;
  if(kind==='team total')return `${player} ${part}${side} ${line} team points`;
  const team=over?player:matchup.split('@')[0], point=over?-line:Number(line);
  return kind==='moneyline'?team+' moneyline':`${team} ${point>0?'+':''}${point===0?'pick’em':point}${part?' ('+part.trim()+')':''}`;
}
// The label on every alert, best first (scripts/book-lag-alerts.mjs, grade). The icons are only for Discord.
export const GRADES={perfect:{icon:'⭐',label:'PERFECT MATCH'},good:{icon:'✅',label:'GOOD MATCH'},mixed:{icon:'➖',label:'MIXED'},
  conflict:{icon:'⚠️',label:'CONFLICT'},none:{icon:'❔',label:'NO SEASON DATA'},more:{icon:'🆕',label:'NEW TYPE, STILL TESTING'}};
