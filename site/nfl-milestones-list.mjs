// 2026 contract bonuses and records players can still reach in Weeks 17 and 18. Bonus terms come from public contract reporting as listed on
// December 29, 2026. `now` is the total through Week 16; scripts/nfl-milestones.mjs adds what each player does after that and checks `now`
// against the official stats. Milestones (1,000 yards and so on) are not listed here: the script finds them for every player.
// [player, team, stat, now, target, $, {raise: future salary, years, also: extra condition}]
export const THROUGH=16;
export const BONUSES=[
  ['Jacoby Brissett','BAL','passY',3287,3500,1400000],['Justice Hill','BAL','rec',41,50,250000],['Samaje Perine','CIN','rushY',456,500,100000],
  ['Stefon Diggs','WAS','recY',656,750,250000,{also:'Washington must also make the playoffs'}],['Stefon Diggs','WAS','rec',60,65,250000,{also:'Washington must also make the playoffs'}],
  ['Treylon Burks','WAS','recY',428,500,275000],['Chris Rodriguez Jr.','JAX','rushTD',7,8,250000,{raise:1}],['Kenneth Walker III','KC','scrimY',1418,1500,200000],['Noah Gray','KC','rec',29,30,150000],
  ['Chris Olave','NO','rec',89,101,400000,{raise:1}],['Noah Fant','NO','recTD',4,5,125000],['Drake London','ATL','recY',1123,1200,1000000,{raise:1,also:'$1M in each of 2029 and 2030, within contract limits'}],
  ['Khalil Shakir','BUF','recY',963,1000,150000,{raise:1}],['Khalil Shakir','BUF','recY',963,1100,150000,{raise:1}],['Khalil Shakir','BUF','rec',67,80,150000,{raise:1}],['Khalil Shakir','BUF','recTD',5,6,150000,{raise:1}],
  ['Emanuel Wilson','SEA','rushY',724,800,250000],['Jalen Coker','CAR','recY',758,850,1000000,{raise:1}],['Tommy Tremble','CAR','recY',427,500,250000],['Tommy Tremble','CAR','rec',42,50,250000],
  ['Jonathan Taylor','IND','scrimY',1431,1500,375000],['T.J. Hockenson','MIN','recY',658,725,150000],['T.J. Hockenson','MIN','rec',67,70,150000],['T.J. Hockenson','MIN','rec',67,80,150000],['T.J. Hockenson','MIN','td',5,6,200000],
  ['Tyler Allgeier','ARI','rushY',749,750,250000],['Dallas Goedert','PHI','recY',394,500,250000],['Deebo Samuel Sr.','SF','scrimY',686,803,500000],
  ['Keenan Allen','SF','recY',683,800,1000000],['Keenan Allen','SF','rec',69,70,250000],['Keenan Allen','SF','rec',69,80,250000],['Mack Hollins','NE','rec',38,47,300000],
  ['Hunter Henry','NE','rec',51,55,400000],['Hunter Henry','NE','rec',51,60,400000],['Christian Watson','GB','rec',76,85,400000,{raise:1}],['Christian Watson','GB','recTD',11,12,400000,{raise:1}],
  ['Calais Campbell','BAL','sack',5,5.5,500000],['Tim Settle','WAS','sack',3,4,250000],['Rasul Douglas','WAS','int',4,5,100000,{also:'$200K if Washington makes the playoffs'}],
  ["Del'Shawn Phillips",'LAC','sack',1,2,75000],["Del'Shawn Phillips",'LAC','int',2,3,75000],['Carl Granderson','NO','sack',11.5,12,500000],['Carl Granderson','NO','sack',11.5,13,500000],
  ['Chase Young','NO','sack',10,12,500000,{raise:1}],['Amani Hooker','BUF','int',5,6,250000],['Michael Jackson','CAR','int',3,4,1000000],['D.J. Reader','NYG','sack',2,3,500000],['Jacob Martin','TEN','sack',9.5,10,250000],
  ['Zaven Collins','ARI','sack',4.5,5,300000],['D.J. Wonnum','DET','sack',9,10,500000],['Jalen Carter','PHI','sack',8,10,375000,{raise:1}],['Talanoa Hufanga','DEN','int',2,3,250000],['Keisean Nixon','GB','int',1,2,50000]
];
// Bonuses that only need the team to make the playoffs.
export const TEAM_BONUSES=[['Tyler Higbee','LA',200000],['Harrison Smith','MIN',1000000]];
// [player, team, stat, now, target, what it is]
export const RECORDS=[
  ['Patrick Mahomes','KC','passY',45499,45525,'NFL record for a first 10 seasons, playoffs included'],['Travis Kelce','KC','recY',15973,16000,'16,000 career receiving yards, playoffs included'],
  ['Travis Kelce','KC','rec',66,70,'NFL record: 12 straight seasons with 70 catches'],['Jaxon Smith-Njigba','SEA','recY',1734,1794,'Seahawks season record'],['Jaxon Smith-Njigba','SEA','recY',1734,1965,'NFL season record'],
  ['Chuba Hubbard','CAR','rushY',1478,1516,'Panthers season record'],['Chuba Hubbard','CAR','rushTD',18,19,'Panthers season record'],['Chuba Hubbard','CAR','td',20,21,'Panthers season record'],
  ['Bryce Young','CAR','passY',4034,4052,'Second-most passing yards in a Panthers season'],['Jahmyr Gibbs','DET','scrimY',2135,2359,'Lions season record'],["D'Andre Swift",'CHI','rushTD',14,15,'Bears season record'],
  ['C.J. Stroud','HOU','passTD',29,30,'Second-most passing TDs in a Texans season'],['Derrick Henry','BAL','td',14,15,'His fifth season with 15 TDs'],['DK Metcalf','PIT','recY',734,800,'Eighth straight season with 800 yards'],
  ['David Bailey','NYJ','sack',13,15,'NFL rookie sack record (1.5 ties it)']
];
