// GOING UP Trends core: situational records for NBA teams from every regular-season game since 2022-23 with ESPN's
// closing lines, the situations each team is in tonight, trend mining and grading. Shared by scripts/nba-trends.mjs
// (publishes tonight's trends and grades past ones) and site/nba-trends.mjs (page and Trend Builder).
import {ARENAS,km} from './nba-schedule-spots.mjs';

export const NBA_TRENDS_VERSION=1;
export const MARKETS={su:{label:'Straight up',short:'SU'},ats:{label:'Against the spread',short:'ATS'},ou:{label:'Total',short:'O/U'}};
const day=d=>String(d).slice(0,10);
const days=(a,b)=>Math.round((Date.parse(day(a)+'T12:00Z')-Date.parse(day(b)+'T12:00Z'))/86400000);
const implied=ml=>ml==null?null:ml<0?-ml/(-ml+100):100/(ml+100);

// Team-game rows in date order, with each team's schedule and form going into the game. A game with no final score
// (tonight's) gets a row too, with no result.
export function teamRows(games){
  const sorted=[...games].sort((a,b)=>day(a.date).localeCompare(day(b.date))||String(a.id).localeCompare(String(b.id)));
  const medians=new Map();
  for(const season of new Set(sorted.map(g=>g.season))){
    const tots=sorted.filter(g=>g.season===season&&g.tot!=null).map(g=>g.tot).sort((a,b)=>a-b);
    medians.set(season,tots.length?tots[Math.floor(tots.length/2)]:null);
  }
  const last=new Map(), rows=[];
  for(const g of sorted){
    const final=g.hs!=null&&g.as!=null&&(g.hs+g.as)>0;
    const pair=[];
    for(const home of [true,false]){
      const team=home?g.h:g.a, opp=home?g.a:g.h, prev=last.get(team);
      const line=g.sp==null?null:home?g.sp:-g.sp, ml=home?g.hml:g.aml, oml=home?g.aml:g.hml;
      const here=ARENAS[g.h], before=prev?ARENAS[prev.home?team:prev.opp]:null;
      const rest=prev?days(g.date,prev.date):null;
      const shift=rest!=null&&rest<=4&&here&&before?here[2]-before[2]:0;
      const row={id:g.id,season:g.season,date:day(g.date),team,opp,home,line,total:g.tot,ml,
        expected:(()=>{const p=implied(ml),q=implied(oml);return p&&q?p/(p+q):null;})(),
        rest,order:rest===1?(prev.home?'H':'A')+(home?'H':'A'):null,km:rest!=null&&rest<=4?km(before,here):0,
        east:Math.max(0,shift),west:Math.max(0,-shift),altitude:!home&&!!here?.[3],
        threeInFour:!!prev&&(prev.recent||[]).filter(d=>days(g.date,d)<=3).length>=2,
        prevWon:prev?.won??null,prevCover:prev?.cover??null,prevMargin:prev?.margin??null,prevOver:prev?.over??null,
        winStreak:prev?.winStreak||0,lossStreak:prev?.lossStreak||0,coverStreak:prev?.coverStreak||0,failStreak:prev?.failStreak||0,
        totalLevel:g.tot!=null&&medians.get(g.season)!=null?(g.tot>=medians.get(g.season)+6?'high':g.tot<=medians.get(g.season)-6?'low':'mid'):null};
      if(final){
        const pts=home?g.hs:g.as, opts=home?g.as:g.hs, margin=pts-opts;
        row.margin=margin;row.won=margin>0;
        row.cover=line==null?null:Math.sign(margin+line);
        row.over=g.tot==null?null:Math.sign(g.hs+g.as-g.tot);
      }
      pair.push(row);
    }
    // Opponent context needs both rows.
    pair[0].oppRest=pair[1].rest;pair[1].oppRest=pair[0].rest;pair[0].oppB2b=pair[1].rest===1;pair[1].oppB2b=pair[0].rest===1;
    for(const row of pair){
      rows.push(row);
      if(row.margin==null)continue;
      const prev=last.get(row.team);
      last.set(row.team,{date:row.date,home:row.home,opp:row.opp,won:row.won,cover:row.cover,margin:row.margin,over:row.over,
        recent:[row.date,...(prev?.recent||[])].slice(0,3),
        winStreak:row.won?(prev?.winStreak||0)+1:0,lossStreak:row.won?0:(prev?.lossStreak||0)+1,
        coverStreak:row.cover>0?(prev?.coverStreak||0)+1:0,failStreak:row.cover<0?(prev?.failStreak||0)+1:0});
    }
  }
  return rows;
}

// Situations a team can be in. Each is a plain-language label and a test on a team-game row.
export const ATOMS=[
  ['home','At home',r=>r.home],['away','On the road',r=>!r.home],
  ['fav','Favorite',r=>r.line!=null&&r.line<0],['dog','Underdog',r=>r.line!=null&&r.line>0],
  ['bigfav','Favored by 8 or more',r=>r.line!=null&&r.line<=-8],['bigdog','Underdog by 8 or more',r=>r.line!=null&&r.line>=8],
  ['close','Line within 3 points',r=>r.line!=null&&Math.abs(r.line)<=3],
  ['b2b','Second night of a back-to-back',r=>r.rest===1],['b2bAA','Back-to-back, away then away',r=>r.order==='AA'],
  ['b2bHA','Back-to-back, home then away',r=>r.order==='HA'],['b2bAH','Back-to-back, away then home',r=>r.order==='AH'],
  ['rested','2+ days off',r=>r.rest!=null&&r.rest>=3],['restEdge','More rest than the opponent',r=>r.rest!=null&&r.oppRest!=null&&r.rest>r.oppRest],
  ['restDeficit','Less rest than the opponent',r=>r.rest!=null&&r.oppRest!=null&&r.rest<r.oppRest],
  ['oppB2b','Opponent on a back-to-back',r=>r.oppB2b],['threeInFour','3 games in 4 nights',r=>r.threeInFour],
  ['east2','Traveled 2+ time zones east',r=>r.east>=2],['west2','Traveled 2+ time zones west',r=>r.west>=2],
  ['far','Traveled 2,000+ km',r=>r.km>=2000],['altitude','Visiting Denver or Utah',r=>r.altitude],
  ['afterWin','Won last game',r=>r.prevWon===true],['afterLoss','Lost last game',r=>r.prevWon===false],
  ['afterBlowoutLoss','Lost last game by 15+',r=>r.prevMargin!=null&&r.prevMargin<=-15],['afterBlowoutWin','Won last game by 15+',r=>r.prevMargin!=null&&r.prevMargin>=15],
  ['afterCover','Covered last game',r=>r.prevCover>0],['afterNoCover','Failed to cover last game',r=>r.prevCover<0],
  ['winStreak3','Won 3+ straight',r=>r.winStreak>=3],['lossStreak3','Lost 3+ straight',r=>r.lossStreak>=3],
  ['coverStreak3','Covered 3+ straight',r=>r.coverStreak>=3],['failStreak3','Failed to cover 3+ straight',r=>r.failStreak>=3],
  ['afterOver','Last game went over',r=>r.prevOver>0],['afterUnder','Last game went under',r=>r.prevOver<0],
  ['highTotal','Total 6+ above the season’s typical',r=>r.totalLevel==='high'],['lowTotal','Total 6+ below the season’s typical',r=>r.totalLevel==='low']
].map(([id,label,test])=>({id,label,test}));
export const atomById=new Map(ATOMS.map(a=>[a.id,a]));
// Pairs that say the same thing (or contradict) are not combined.
const NESTED=[['fav','bigfav'],['dog','bigdog'],['b2b','b2bAA'],['b2b','b2bHA'],['b2b','b2bAH'],['away','b2bAA'],['away','b2bHA'],['home','b2bAH'],
  ['afterLoss','afterBlowoutLoss'],['afterWin','afterBlowoutWin'],['afterWin','winStreak3'],['afterLoss','lossStreak3'],['afterCover','coverStreak3'],
  ['afterNoCover','failStreak3'],['away','altitude'],['b2b','threeInFour'],['b2b','restDeficit'],['oppB2b','restEdge']];
const nested=new Set(NESTED.flatMap(([a,b])=>[a+'|'+b,b+'|'+a]));

export function record(rows,ids,market){
  const atoms=ids.map(id=>atomById.get(id)).filter(Boolean);
  let w=0,l=0,p=0,exp=0,n=0;
  for(const r of rows){
    if(r.margin==null||!atoms.every(a=>a.test(r)))continue;
    const res=market==='su'?(r.won?1:-1):market==='ats'?r.cover:r.over;
    if(res==null)continue;
    if(res>0)w++;else if(res<0)l++;else p++;
    if(market==='su'&&r.expected!=null){exp+=r.expected;n++;}
  }
  return {w,l,p,expected:n?exp/n:null};
}

const wilsonLow=(w,n,z=1.96)=>{if(!n)return 0;const p=w/n,d=1+z*z/n;return (p+z*z/(2*n)-z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n)))/d;};
// Tonight's trends for one team row: combinations of up to three situations it is in, with at least `minGames`
// past games and a record at least `minRate` one way. Moneyline trends are judged against the market's own
// expected win rate in those games, so backing favorites does not look like a trend.
export function mineTrends(history,row,{minGames=40,minRate=.6,max=3,top=3}={}){
  const atoms=ATOMS.filter(a=>a.test(row)).map(a=>a.id), out=[];
  const combos=[];
  for(let i=0;i<atoms.length;i++){combos.push([atoms[i]]);
    for(let j=i+1;j<atoms.length;j++){if(nested.has(atoms[i]+'|'+atoms[j]))continue;combos.push([atoms[i],atoms[j]]);
      if(max<3)continue;
      for(let k=j+1;k<atoms.length;k++){if(nested.has(atoms[i]+'|'+atoms[k])||nested.has(atoms[j]+'|'+atoms[k]))continue;combos.push([atoms[i],atoms[j],atoms[k]]);}}}
  for(const ids of combos)for(const market of ['su','ats','ou']){
    const r=record(history,ids,market), n=r.w+r.l;
    if(n<minGames)continue;
    const base=market==='su'&&r.expected!=null?r.expected:.5, rate=r.w/n;
    const back=rate>=base, strength=back?wilsonLow(r.w,n)-base:wilsonLow(r.l,n)-(1-base);
    if((back?rate:1-rate)<minRate&&market!=='su')continue;
    if(market==='su'&&Math.abs(rate-base)<.1)continue;
    if(strength<=0)continue;
    out.push({ids,market,...r,n,back,strength});
  }
  out.sort((a,b)=>b.strength-a.strength||b.n-a.n);
  const kept=[],seen=new Set();
  for(const t of out){const k=t.market;if(seen.has(k))continue;seen.add(k);kept.push(t);if(kept.length===top)break;}
  return kept;
}
// What a trend says to bet: the team (or its opponent) on SU or ATS, the over or under on totals.
export function pick(t,row){
  if(t.market==='ou')return t.back?'Over':'Under';
  return t.back?row.team:row.opp;
}
export function grade(t,row){
  const res=t.market==='su'?(row.won==null?null:row.won?1:-1):t.market==='ats'?row.cover:row.over;
  if(res==null)return null;
  return res===0?0:(res>0)===t.back?1:-1;
}
export const describe=ids=>ids.map(id=>atomById.get(id)?.label||id).join(' + ');
