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
// Shrunk rate used for the joint chance: the 2018+ record pulled toward 72% (a typical leg) with 100 games of weight.
export const shrunk=(rec,prior=.72,weight=100)=>{
  const s=rec.y2018;if(!s||s.n<10)return prior;
  const decided=s.n-s.pushes;return (s.wins+prior*weight)/(decided+weight);
};
export function tier(rec){
  const a=rec.y2018,b=rec.y2022,c=rec.y2010;
  if(!a||a.n<40||a.rate==null)return 'Thin';
  const recent=b&&b.n>=25&&b.rate!=null?b.rate:a.rate;
  if(a.rate>=.74&&recent>=.70)return 'Strong';
  if(a.rate>=.70&&recent>=.66&&(c?.rate??a.rate)>=.70)return 'OK';
  return 'Avoid';
}
const fmt=x=>x==null?'—':(x>0?'+':'')+(Number.isInteger(x)?x:x.toFixed(1));
// legs for every unplayed game: both sides, with market line, teased line and the historical record.
export function teaserLegs(rows,slate,{today}={}){
  const legs=[];
  for(const g of slate){
    if(g.as!=null||g.spread==null||(today&&g.date<today))continue;
    for(const home of [true,false]){
      const q=home?g.spread:-g.spread, team=home?g.home:g.away;   // q: points the side is favored by
      const line=-q, teasedLine=line+TEASER_POINTS;               // the bettor's line (+ for an underdog) and the teased line
      const rec=legRecord(rows,{home,q,total:g.total});
      legs.push({game:g.away+'@'+g.home,date:g.date,time:g.time||null,team,opp:home?g.away:g.home,home,line,total:g.total,
        text:`${team} ${fmt(line)}`,teased:`${team} ${fmt(teasedLine)}`,teasedLine,record:rec,shrunk:shrunk(rec),tier:tier(rec),
        crosses:{three:line<3&&teasedLine>3,seven:line<7&&teasedLine>7}});
    }
  }
  return legs;
}
// Best k-team teasers from the legs rated Strong or OK, one leg per game, with the chance, the DraftKings price and the value.
export function teaserTickets(legs,{prices=TEASER_PRICES,pool=['Strong','OK']}={}){
  const byGame=new Map();
  for(const l of legs.filter(l=>pool.includes(l.tier)).sort((a,b)=>b.shrunk-a.shrunk))if(!byGame.has(l.game))byGame.set(l.game,l);
  const ranked=[...byGame.values()].sort((a,b)=>b.shrunk-a.shrunk);
  const tickets=[];
  for(const [k,price] of Object.entries(prices)){
    const n=Number(k);if(ranked.length<n)continue;
    const picked=ranked.slice(0,n),chance=picked.reduce((p,l)=>p*l.shrunk,1);
    tickets.push({legs:picked.map(l=>l.text+' → '+l.teased),teams:n,price,chance,breakeven:breakeven(price),ev:chance*decimal(price)-1});
  }
  return tickets;
}
