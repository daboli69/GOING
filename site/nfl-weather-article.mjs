// Findings of the published fantasy football weather study (Dec 15, 2026; 2001 through Week 13 of 2026, measured in-game
// weather, archived GFS MOS forecasts). Fantasy cells: % change against each player's own average that season, full PPR.
// GOING's own check of these is in research/nfl-weather (RESULTS.md, BLEND.md).
export const ARTICLE={
  glance:[
    // [condition, games, team scoring %, QB, RB, WR, TE, K]
    ['Light rain (under 6 mm)',531,-.066,-.080,-.038,-.069,-.083,-.041],
    ['Heavy rain (6 mm+)',67,-.210,-.266,-.072,-.208,-.083,-.179],
    ['Rain forecast 50%+ (pregame)',478,null,-.105,-.030,-.090,-.080,null],
    ['Light snow (under ½ in)',97,.043,.006,.087,-.019,-.003,-.104],
    ['Heavy snow (½ in+)',33,-.118,-.251,.064,-.150,-.319,-.330],
    ['Wind 10–14 mph',1188,-.038,-.032,-.010,-.029,-.020,-.045],
    ['Wind 15–19 mph',390,-.053,-.072,-.010,-.075,.025,-.072],
    ['Wind 20+ mph',119,-.132,-.130,.009,-.109,-.172,null],
    ['20°F or colder (dry)',54,-.143,-.179,-.023,-.147,-.037,-.132],
    ['21–39°F (dry)',402,null,-.025,.036,-.030,-.025,-.077],
    ['Above 85°F (dry)',206,.011,.020,-.080,-.005,-.065,null],
    ['Perfect outdoor',2453,.010,.020,.000,.005,.025,null],
    ['Dome or closed roof',1738,.041,.030,.020,.040,-.005,null],
    ['Extreme (heavy rain, 20+ wind or ≤20°F)',222,-.154,-.170,-.025,-.135,-.090,-.130]
  ],
  scoring:[
    ['Light rain','−1.13 points per team (−2.26 per game)'],['Heavy rain','−4.30 points per team (−8.60 per game)'],
    ['Light rain, 2001–17 → 2018–26','−0.52 → −2.18 per team'],['Heavy rain, 2001–17 → 2018–26','−3.56 → −5.20 per team'],
    ['TDs per drive, dry, 2001–17 → 2018–26','20.1% → 23.7%'],['TDs per drive, rain, 2001–17 → 2018–26','18.2% → 18.0%'],
    ['20°F or colder','−2.6 points per team'],['21–39°F','−0.2 per team (not significant)']
  ],
  notes:{
    rain:['QBs and WRs fall most; RB rushing holds (+0.6% in light rain) but RB receiving yards fall 8% (light) and 16% (heavy): prefer early-down backs over pass-catching backs.',
      'Passing volume barely drops (dropbacks −2.2%) but yards per dropback fall 9%: the problem is accuracy (QB accuracy −3.0 points, completion over expected −2.8), not shorter throws or more pressure.',
      'Heavy rain often comes with wind: 30% of heavy-rain games had 25+ mph gusts.'],
    wind:['Sustained wind matters, gusts add nothing once sustained wind is known. Worry from 15 mph, take it seriously at 20+.',
      'Deep-threat WRs are hit no harder than underneath WRs (−14.5% vs −13.3% at 20+ mph).',
      'RBs run for 10.5% more yards at 20+ mph but catch 9% fewer passes and score 7.5% fewer TDs: no fantasy upgrade.'],
    snow:['Snow barely moves scoring (+0.2%): rushing gains (+14% RB rushing yards, +8% yards per carry) offset passing losses.',
      'The edge starts in the trenches: quick pressure falls from 17.7% to 14.2% and yards before contact rise 15%.',
      'Kickers suffer (−16%; 40–49 yard field goals 63% against 76%). Heavy snow (½ inch+) is where QBs, WRs and TEs drop hard.'],
    cold:['Only 20°F or colder matters (−14% scoring); wind chill of 10°F or colder −15.6%. Above 20°F the effect is small.',
      'Not a late-season effect: dry 40–85°F games in the same weeks scored 1.9% above average.'],
    dome:['Indoors beats even perfect outdoor weather by 3.1 points of scoring (+6.7 for outdoor teams visiting a dome). WRs and kickers gain most; TEs gain nothing.',
      'Dome teams are no worse than outdoor teams in bad weather on the road.'],
    defense:['Heavy rain is the only big boost for fantasy defenses (+15.3%, +1.1 points a game); 15+ mph wind adds 5.3%.']
  },
  betting:[
    // [condition, games, under rate, ROI]
    ['Rain forecast 50%+ (pregame rule)',478,.597,.157],['Rain of 1 mm or more (measured)',314,.585,.135],['Heavy rain (measured)',67,.636,.227],
    ['Wind 20+ mph (measured)',119,.591,.137],['20°F or colder (measured)',54,.604,.161],['Extreme weather combined',222,.616,.184],['Snow (measured)',130,.440,-.145]
  ],
  forecastSplit:[
    ['Rain forecast and it rained',344,.615,.194],['…of which heavy rain',57,.661,.274],['Rain forecast, stayed dry',134,.549,.063],
    ['No rain forecast, rained anyway',210,.541,.051],['No rain forecast, dry',3287,.498,-.034]
  ],
  bettingNotes:['Totals came down only about 1 point for rain that cost 4.6: the market priced roughly a fifth of it.',
    'Every forecast threshold from 30% to 90% was profitable, rising with the chance of rain. Forecasts 24+ hours out still went 57.0% (+10.7%).',
    'Profitable in 20 of 26 seasons; stronger since 2018. The 50% cutoff was chosen after seeing the data, so the backtest overstates the evidence.'],
  rule:'Use weather as the deciding factor only when two players project within about 10% of each other; in extreme weather (a quarter inch of rain, half an inch of snow, 20+ mph sustained wind, or 20°F and colder) widen that to about 25%. Weather adjusts a projection; it rarely replaces it.'
};
