// The one place for season dates. A date is an Eastern day, 'YYYY-MM-DD'.
// NFL and NHL seasons are named by the year they start in, the NBA season by the year it ends in (as the feeds name them).
// The NHL switches in mid September because its regular season can open before October (September 29 in 2026).
export const seasonStart={nfl:'09-01',nhl:'09-15',nba:'10-01'};
export function seasonFor(sport,date){
  const year=+date.slice(0,4),started=date.slice(5)>=seasonStart[sport];
  return sport==='nba'?year+started:year-!started;
}
// NFL playoff rounds continue the week count: 19 is the Wild Card round, 22 the Super Bowl.
const nflRounds={19:'Wild Card',20:'Divisional Round',21:'Conference Championships',22:'Super Bowl'};
export const nflWeekName=week=>week==null?'Week —':nflRounds[week]??'Week '+week;
// The archive files a season needs, and what an unplayed season looks like. scripts/season-files.mjs publishes these on the
// first day of a season, so pages open with no games instead of an error until the first results arrive.
export const nhlTag=year=>''+year+(year+1);
export const emptySeason={
  nfl:year=>({['nfl-'+year+'.json']:{players:{},events:{}}}),
  nba:year=>({['nba-'+year+'.json']:{teams:{},players:{},pg:{},tg:{},first:{},assists:{},dates:{}},['nba-shots-'+year+'.json']:{}}),
  nhl:year=>({['nhl-'+nhlTag(year)+'.json']:{teams:{},teamRows:{},skaters:[],goalies:[],logs:{},opening:{},special:{},schedule:{},boxGames:0},
    ['nhl-shots-'+nhlTag(year)+'.json']:{}})
};

// Shown on NFL pick pages in Week 18. From 2021 to 2025, 23% of regulars on playoff teams sat out that week and another 21% played
// well under their usual snaps, against 8% and 4% in Weeks 14 to 17.
export const restWarning=week=>Number(week)===18?'<p class="callout"><strong>Week 18: check who is resting.</strong> From 2021 to 2025, about one regular in four on a playoff team sat out Week 18, and another one in five played far fewer snaps than usual. These numbers do not know a team’s plans.</p>':'';
