// NFL 6-point teaser finder: how often each side of this week's games has covered its teased line in the same spot (same side
// of the line, home or road, similar total) since 2010, 2018 and 2022. Pure functions over the game history in
// site/data/nfl-trends-games.json (spread is home-favored positive, nflverse convention). Used by scripts/nfl-teasers.mjs.

// DraftKings 6-point NFL teaser prices (DraftKings house rules, Oct 7 2026: 2 to 6 teams). Fanatics does not publish its chart.
export const TEASER_PRICES={2:-135,3:140,4:240,5:333,6:500};
export const decimal=a=>a>0?1+a/100:1+100/-a;
export const breakeven=a=>1/decimal(a);
export const TEASER_POINTS=6;
const SINCE={y2010:2010,y2018:2018,y2022:2022};

// rows: compact games {season,type,home,away,hs,as,neutral,spread,total}.
export function sample(rows,{home,q,total},since,{totalBand=4,exactRole=true}={}){
  let n=0,wins=0,pushes=0;
  for(const g of rows){
    if(g.season<since||g.hs==null||g.as==null||g.spread==null||g.neutral)continue;
    for(const asHome of exactRole?[home]:[true,false]){
      const own=asHome?g.spread:-g.spread;
      if(Math.abs(own-q)>.01)continue;
      if(totalBand!=null&&total!=null&&g.total!=null&&Math.abs(g.total-total)>totalBand)continue;
      const margin=asHome?g.hs-g.as:g.as-g.hs, v=margin-q+TEASER_POINTS;   // q = points this side is favored by
      n++;if(v>0)wins++;else if(v===0)pushes++;
    }
  }
  const decided=n-pushes;
  return {n,wins,pushes,rate:decided?wins/decided:null};
}
// A spot's record: the exact line and total band first; if that is a thin sample, the same line with any total.
export function legRecord(rows,spot){
  const out={};
  for(const [k,since] of Object.entries(SINCE)){
    let s=sample(rows,spot,since);
    if(s.n<40&&k!=='y2022')s=sample(rows,spot,since,{totalBand:null});
    out[k]=s;
  }
  return out;
}
// The classic spots: underdogs of 1.5 to 2.5 and favorites of 7.5 to 8.5, whose teased lines cross both 3 and 7. In a
// week-by-week backtest from 2018 using only earlier games, they covered about 75% and every other spot covered less than
// a leg needs, including legs this page once rated "Strong" from their own past record.
export const classicSpot=line=>(line>=1.5&&line<=2.5)||(line>=-8.5&&line<=-7.5);
// kind: 'dogs' or 'favorites' for one of the two spots, nothing for both.
export function classicRecord(rows,since,kind){
  let n=0,wins=0,pushes=0;
  for(const g of rows){
    if(g.season<since||g.hs==null||g.as==null||g.spread==null||g.neutral)continue;
    for(const side of [1,-1]){
      const line=-side*g.spread;
      if(!classicSpot(line)||kind&&(line>0?'dogs':'favorites')!==kind)continue;
      const v=side*(g.hs-g.as)+line+TEASER_POINTS;
      n++;if(v>0)wins++;else if(v===0)pushes++;
    }
  }
  const decided=n-pushes,rate=decided?wins/decided:null,half=decided?1.96*Math.sqrt(rate*(1-rate)/decided):null;
  return {n,wins,pushes,rate,low:decided?rate-half:null,high:decided?rate+half:null};
}
const fmt=x=>x==null?'—':(x>0?'+':'')+(Number.isInteger(x)?x:x.toFixed(1));
// Kickoff as a timestamp from the schedule's Eastern date and time.
export function startsAt(g){
  const guess=Date.parse(g.date+'T'+g.time+':00Z');
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit'}).formatToParts(guess).map(p=>[p.type,p.value]));
  return guess+(guess-Date.parse(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`));
}
// legs for every unplayed game: both sides, with market line, teased line and the historical record.
export function teaserLegs(rows,slate,{today,now}={}){
  const legs=[];
  for(const g of slate){
    if(g.as!=null||g.spread==null||(today&&g.date<today)||(now&&g.time&&startsAt(g)<=now))continue;
    for(const home of [true,false]){
      const q=home?g.spread:-g.spread, team=home?g.home:g.away;   // q: points the side is favored by
      const line=-q, teasedLine=line+TEASER_POINTS;               // the bettor's line (+ for an underdog) and the teased line
      const rec=legRecord(rows,{home,q,total:g.total});
      legs.push({game:g.away+'@'+g.home,date:g.date,time:g.time||null,team,opp:home?g.away:g.home,home,line,total:g.total,
        text:`${team} ${fmt(line)}`,teased:`${team} ${fmt(teasedLine)}`,teasedLine,record:rec,classic:classicSpot(line),
        crosses:Object.fromEntries([['three',3],['seven',7]].map(([name,n])=>[name,[-n,n].some(m=>line<m&&teasedLine>m)]))});
    }
  }
  return legs;
}
// One teaser at the bettor's price: one classic leg per game, underdogs first, each at its own spot's rate (`spots` holds the
// records of the two spots; without them both use `rate`). Legs are not ranked by their own small records, because that
// ranking did not hold up.
export function teaserTicket(legs,{teams,price,rate,low,spots}){
  const byGame=new Map();
  for(const l of legs)if(l.classic&&!byGame.has(l.game))byGame.set(l.game,l);
  const spot=l=>spots?.[l.line>0?'dogs':'favorites']??{rate,low};
  const picked=[...byGame.values()].sort((a,b)=>spot(b).rate-spot(a).rate).slice(0,teams), full=picked.length>=teams;
  const product=key=>full?picked.reduce((p,l)=>p*spot(l)[key],1):Math.pow(key==='rate'?rate:low,teams);
  const chance=product('rate'), pays=decimal(price);
  return {teams,price,available:byGame.size,legs:full?picked:null,
    chance,needs:Math.pow(breakeven(price),1/teams),ev:chance*pays-1,evLow:product('low')*pays-1};
}
