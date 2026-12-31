// GOING UP schedule spots: each team's back-to-back order, travel distance, time zones crossed, altitude and
// 3-in-4 load for tonight, from its game logs and public arena locations, plus the effects measured on player props
// (research/jackpot-players/TRAVEL_RESULTS.md). Points and assists passed the out-of-sample test and use these
// multipliers in GOING's projection; rebounds and threes did not and are left unchanged.

// Latitude, longitude, standard UTC offset, altitude flag (going-labs nba_lab/strength.py).
export const ARENAS={ATL:[33.757,-84.396,-5,0],BKN:[40.683,-73.976,-5,0],BOS:[42.366,-71.062,-5,0],CHA:[35.225,-80.839,-5,0],
  CHI:[41.881,-87.674,-6,0],CLE:[41.497,-81.688,-5,0],DAL:[32.790,-96.810,-6,0],DEN:[39.749,-105.008,-7,1],
  DET:[42.341,-83.055,-5,0],GS:[37.768,-122.388,-8,0],HOU:[29.751,-95.362,-6,0],IND:[39.764,-86.155,-5,0],
  LAC:[33.945,-118.341,-8,0],LAL:[34.043,-118.267,-8,0],MEM:[35.138,-90.051,-6,0],MIA:[25.781,-80.188,-5,0],
  MIL:[43.045,-87.917,-6,0],MIN:[44.979,-93.276,-6,0],NO:[29.949,-90.082,-6,0],NY:[40.751,-73.993,-5,0],
  OKC:[35.463,-97.515,-6,0],ORL:[28.539,-81.384,-5,0],PHI:[39.901,-75.172,-5,0],PHX:[33.446,-112.071,-7,0],
  POR:[45.532,-122.667,-8,0],SA:[29.427,-98.438,-6,0],SAC:[38.580,-121.500,-8,0],TOR:[43.643,-79.379,-5,0],
  UTAH:[40.768,-111.901,-7,1],UTA:[40.768,-111.901,-7,1],WSH:[38.898,-77.021,-5,0],WAS:[38.898,-77.021,-5,0],
  GSW:[37.768,-122.388,-8,0],NYK:[40.751,-73.993,-5,0],NOP:[29.949,-90.082,-6,0],SAS:[29.427,-98.438,-6,0]};

// Multipliers fit on 2024-25 and scored on the 2026 season (travel.json). Orders are relative to home-then-home.
export const travelEffects={
  pts:{AA:.9836,HA:1.0105,AH:1.01,km:.9971,east:.9999,west:1.003,altitude:1.0463,threeInFour:1.0071,c:.9988},
  ast:{AA:.9706,HA:1.0301,AH:1.0181,km:.9954,east:.9911,west:1.0104,altitude:1.0937,threeInFour:.9976,c:1.0015}
};

const rad=x=>x*Math.PI/180;
export function km(a,b){
  if(!a||!b)return 0;
  const p1=rad(a[0]),p2=rad(b[0]),dl=rad(b[1]-a[1]);
  return 6371*Math.acos(Math.min(1,Math.max(-1,Math.sin(p1)*Math.sin(p2)+Math.cos(p1)*Math.cos(p2)*Math.cos(dl))));
}
const day=d=>String(d).slice(0,10);
// A page asks about the same few hundred dates for every leg, so each one is read once.
const numbers=new Map();
const number=d=>{const k=day(d);let n=numbers.get(k);if(n===undefined)numbers.set(k,n=Date.parse(k+'T12:00Z')/86400000);return n;};
export const daysBetween=(a,b)=>Math.round(number(a)-number(b));
const days=daysBetween;

// Each team's games from player logs (rows [gameId, date, team, opp, 'home'|'away', ...]) and, because the box-score
// release behind the logs can run a day late, from GOING UP's game list (data/nba-trends-games.json, refreshed from
// ESPN on every deploy: [id, season, date, home, away, ...]), so last night's game is never missed.
export function teamSchedules(logs,games=[]){
  const by=new Map();
  const add=(team,id,g)=>{const m=by.get(team)||new Map();m.set(String(id),g);by.set(team,m);};
  for(const rows of Object.values(logs||{}))for(const r of rows||[]){
    if(!r?.[2]||!r[1])continue;
    add(r[2],r[0],{date:day(r[1]),opp:r[3],home:String(r[4]).toLowerCase()==='home'});
  }
  for(const g of games||[]){
    if(!g?.[2]||!g[3]||!g[4])continue;
    add(g[3],g[0],{date:day(g[2]),opp:g[4],home:true});add(g[4],g[0],{date:day(g[2]),opp:g[3],home:false});
  }
  return new Map([...by].map(([t,g])=>[t,[...g.values()].sort((a,b)=>a.date.localeCompare(b.date))]));
}

// Tonight's spot for a team playing on `date`, at home or at `opp`.
const spots=new WeakMap();
export function scheduleSpot(team,date,home,opp,schedules){
  if(!schedules)return readSpot(team,date,home,opp,schedules);
  if(!spots.has(schedules))spots.set(schedules,new Map());
  const seen=spots.get(schedules), key=[team,date,!!home,opp].join('|');
  if(!seen.has(key))seen.set(key,readSpot(team,date,home,opp,schedules));
  return seen.get(key);
}
function readSpot(team,date,home,opp,schedules){
  const past=(schedules?.get(team)||[]).filter(g=>g.date<date), prev=past.at(-1);
  const here=ARENAS[home?team:opp], spot={team,opp,home:!!home,date,rest:null,order:null,km:0,east:0,west:0,
    altitude:!home&&!!here?.[3],threeInFour:false,prev:prev||null};
  if(!prev)return spot;
  spot.rest=days(date,prev.date);
  const before=ARENAS[prev.home?team:prev.opp];
  if(spot.rest<=4&&before&&here){
    spot.km=km(before,here);
    const shift=here[2]-before[2];
    spot.east=Math.max(0,shift);spot.west=Math.max(0,-shift);
  }
  if(spot.rest===1)spot.order=(prev.home?'H':'A')+(home?'H':'A');
  spot.threeInFour=past.filter(g=>days(date,g.date)<=3).length>=2;
  return spot;
}

export function spotMultiplier(stat,spot){
  const e=travelEffects[stat];
  if(!e||!spot)return 1;
  return e.c*(spot.order&&spot.order!=='HH'?e[spot.order]:1)*e.km**(spot.km/1000)*e.east**spot.east*e.west**spot.west*
    (spot.altitude?e.altitude:1)*(spot.threeInFour?e.threeInFour:1);
}

const orderText={HH:'home then home',HA:'home then away',AH:'away then home',AA:'away then away'};
export function spotText(spot){
  if(!spot)return '';
  const parts=[];
  if(spot.order)parts.push('back-to-back, '+orderText[spot.order]);
  else if(spot.rest!=null)parts.push(spot.rest-1+' '+(spot.rest-1===1?'day':'days')+' off');
  if(spot.km>=300)parts.push(Math.round(spot.km).toLocaleString('en-US')+' km since last game');
  if(spot.east)parts.push(spot.east+' time '+(spot.east===1?'zone':'zones')+' east');
  if(spot.west)parts.push(spot.west+' time '+(spot.west===1?'zone':'zones')+' west');
  if(spot.altitude)parts.push('playing at altitude');
  if(spot.threeInFour)parts.push('3 games in 4 nights');
  return parts.join(' · ');
}
