// GOING LONG Trends: situational betting trends mined from every NFL game since 1999 (nflverse games.csv).
// Shared by the publisher (scripts/nfl-trends.mjs) and the browser page (site/nfl-trends.mjs).
//
// A trend is a set of pre-game conditions ("atoms") about one team, such as "home", "night game" and
// "won its last game by 10+ as an underdog". Every historical team-game that met all of them is counted for
// straight-up wins, wins against the spread and overs. Only facts known before kickoff are used: the closing line,
// rest days, the season record so far and the previous game of the same season.

// Bump when the conditions or the mining rules change, so the publisher re-grades past weeks.
export const TRENDS_VERSION=3;
// Compact game columns, written by the publisher and read by the page.
export const COLS=['season','week','type','date','time','away','home','as','hs','neutral','spread','total','aml','hml','arest','hrest','div','roof'];
// Relocated franchises keep one history.
const FRANCHISE={OAK:'LV',SD:'LAC',STL:'LA'};
export const franchise=t=>FRANCHISE[t]||t;
const num=v=>v===''||v==null||!Number.isFinite(+v)?null:+v;

// ---------- CSV ----------
export function parseCsv(text){
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
    else if(c==='"')q=true;
    else if(c===','){row.push(f);f='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.length>1||row[0]!=='')rows.push(row);row=[];}
    else f+=c;
  }
  if(f!==''||row.length){row.push(f);rows.push(row);}
  const [head,...body]=rows;
  return body.map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]??''])));
}
// nflverse games.csv rows to compact arrays, oldest first.
export function compactGames(csvRows){
  return csvRows.filter(r=>r.season&&r.away_team&&r.home_team&&r.gameday).map(r=>[
    +r.season,+r.week,r.game_type,r.gameday,r.gametime||'',r.away_team,r.home_team,num(r.away_score),num(r.home_score),
    r.location==='Neutral'?1:0,num(r.spread_line),num(r.total_line),num(r.away_moneyline),num(r.home_moneyline),
    num(r.away_rest),num(r.home_rest),r.div_game==='1'?1:0,r.roof||''
  ]).sort((a,b)=>a[3].localeCompare(b[3])||a[4].localeCompare(b[4])||a[6].localeCompare(b[6]));
}
export const gameObject=g=>Object.fromEntries(COLS.map((k,i)=>[k,g[i]]));
export const gameId=g=>`${g.season}_${String(g.week).padStart(2,'0')}_${g.away}_${g.home}`;
export const played=g=>g.as!=null&&g.hs!=null;

// ---------- Team-game rows ----------
const sign=x=>x>0?1:x<0?-1:0;
// Win chance from the moneylines without the vig, or from the spread when a moneyline is missing.
const implied=ml=>ml==null?null:ml<0?-ml/(-ml+100):100/(ml+100);
const erf=x=>{const t=1/(1+.3275911*Math.abs(x)),y=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*Math.exp(-x*x);return x<0?-y:y;};
const spreadChance=line=>.5*(1+erf((-line/13.5)/Math.SQRT2));
export const payout=ml=>ml==null?null:ml>0?ml/100:100/-ml;

// One row per team per game: the team's view of the game plus what it and its opponent did before it.
export function teamRows(compact){
  const games=compact.map(gameObject);
  const rows=[],state=new Map();
  const st=t=>{const k=franchise(t);if(!state.has(k))state.set(k,{season:0,w:0,l:0,t:0,prev:null,su:0,ats:0});return state.get(k);};
  games.forEach((g,gi)=>{
    const sides=[[g.home,g.away,1],[g.away,g.home,0]];
    const before=sides.map(([t])=>{const s=st(t);if(s.season!==g.season)Object.assign(s,{season:g.season,w:0,l:0,t:0,prev:null,su:0,ats:0});return {...s};});
    const out=sides.map(([t,o,home],k)=>{
      const s=before[k],os=before[1-k];
      const line=g.spread==null?null:home?-g.spread:g.spread;
      const ml=home?g.hml:g.aml, oml=home?g.aml:g.hml;
      let p=null;
      const a=implied(ml),b=implied(oml);
      if(a!=null&&b!=null)p=a/(a+b);else if(line!=null)p=spreadChance(line);
      const pts=home?g.hs:g.as, opp=home?g.as:g.hs;
      const done=played(g);
      const margin=done?pts-opp:null;
      return {
        gi,k:home,season:g.season,week:g.week,post:g.type!=='REG',date:g.date,time:g.time,t,o,
        site:g.neutral?'N':home?'H':'A',line,total:g.total,ml,p,div:!!g.div,roof:g.roof,
        rest:home?g.hrest:g.arest,orest:home?g.arest:g.hrest,
        w:s.w,l:s.l,tie:s.t,ow:os.w,ol:os.l,prev:s.prev,oprev:os.prev,su:s.su,ats:s.ats,osu:os.su,oats:os.ats,
        done,pts,opp,margin,
        win:done?sign(margin):null,
        cover:done&&line!=null?sign(margin+line):null,
        over:done&&g.total!=null?sign(pts+opp-g.total):null
      };
    });
    rows.push(...out);
    if(!played(g))return;
    out.forEach((r,k)=>{
      const s=st(r.t);
      if(g.type==='REG'){if(r.win>0)s.w++;else if(r.win<0)s.l++;else s.t++;}
      s.su=r.win>0?Math.max(0,s.su)+1:r.win<0?Math.min(0,s.su)-1:0;
      s.ats=r.cover>0?Math.max(0,s.ats)+1:r.cover<0?Math.min(0,s.ats)-1:r.cover===0?0:s.ats;
      s.prev={site:r.site,line:r.line,margin:r.margin,pts:r.pts,opp:r.opp,cover:r.cover,over:r.over,week:r.week};
    });
  });
  return rows;
}

// ---------- Conditions ----------
// kind decides where the phrase sits in the sentence; group lets a trend hold at most one atom of each dimension.
const night=r=>r.time>='19:00';
const winning=(w,l)=>w>l, losing=(w,l)=>l>w;
const P=r=>r.prev, O=r=>r.oprev;
export const ATOMS=[
  // Who
  {id:'home',kind:'site',group:'site',text:'Home',test:r=>r.site==='H'},
  {id:'road',kind:'site',group:'site',text:'Road',test:r=>r.site==='A'},
  {id:'fav',kind:'role',group:'role',text:'favorites',test:r=>r.line!=null&&r.line<0},
  {id:'dog',kind:'role',group:'role',text:'underdogs',test:r=>r.line!=null&&r.line>0},
  {id:'fav7',kind:'role',group:'role',text:'favorites of 7+',test:r=>r.line!=null&&r.line<=-7},
  {id:'dog7',kind:'role',group:'role',text:'underdogs of 7+',test:r=>r.line!=null&&r.line>=7},
  {id:'fav3',kind:'role',group:'role',text:'favorites of 3 or less',test:r=>r.line!=null&&r.line<0&&r.line>=-3},
  {id:'dog3',kind:'role',group:'role',text:'underdogs of 3 or less',test:r=>r.line!=null&&r.line>0&&r.line<=3},
  {id:'div',kind:'div',group:'div',text:'Division',test:r=>r.div},
  {id:'nondiv',kind:'div',group:'div',text:'Non-division',test:r=>!r.div},
  // When and where
  {id:'night',kind:'in',group:'time',text:'in a night game',test:night},
  {id:'snf',kind:'in',group:'time',text:'on Sunday night',test:r=>night(r)&&new Date(r.date+'T12:00:00Z').getUTCDay()===0},
  {id:'mnf',kind:'in',group:'time',text:'on Monday',test:r=>new Date(r.date+'T12:00:00Z').getUTCDay()===1},
  {id:'tnf',kind:'in',group:'time',text:'on Thursday',test:r=>new Date(r.date+'T12:00:00Z').getUTCDay()===4},
  {id:'early',kind:'in',group:'time',text:'in a 1 p.m. ET game',test:r=>r.time==='13:00'&&new Date(r.date+'T12:00:00Z').getUTCDay()===0},
  {id:'post',kind:'in',group:'phase',text:'in the playoffs',test:r=>r.post},
  {id:'late',kind:'in',group:'phase',text:'in Week 13 or later of the regular season',test:r=>!r.post&&r.week>=13},
  {id:'opening',kind:'in',group:'phase',text:'in Weeks 2–4',test:r=>!r.post&&r.week>=2&&r.week<=4},
  {id:'dome',kind:'in',group:'roof',text:'indoors',test:r=>r.roof==='dome'||r.roof==='closed'},
  {id:'outdoors',kind:'in',group:'roof',text:'outdoors',test:r=>r.roof==='outdoors'},
  {id:'hitotal',kind:'with',group:'total',text:'with a total of 47 or more',test:r=>r.total!=null&&r.total>=47},
  {id:'lototal',kind:'with',group:'total',text:'with a total of 40 or less',test:r=>r.total!=null&&r.total<=40},
  // Their last game
  {id:'wonlast',kind:'that',group:'last',text:'won their last game',test:r=>P(r)?.margin>0},
  {id:'lostlast',kind:'that',group:'last',text:'lost their last game',test:r=>P(r)?.margin<0},
  {id:'won10',kind:'that',group:'last',text:'won their last game by 10+',test:r=>P(r)?.margin>=10},
  {id:'lost10',kind:'that',group:'last',text:'lost their last game by 10+',test:r=>P(r)?.margin<=-10},
  {id:'upset',kind:'that',group:'last',text:'won their last game as an underdog',test:r=>P(r)?.margin>0&&P(r).line>0},
  {id:'upset10',kind:'that',group:'last',text:'won their last game by 10+ as an underdog',test:r=>P(r)?.margin>=10&&P(r).line>0},
  {id:'favloss',kind:'that',group:'last',text:'lost their last game as a favorite',test:r=>P(r)?.margin<0&&P(r).line<0},
  {id:'close',kind:'that',group:'last',text:'lost their last game by 3 or less',test:r=>P(r)?.margin<0&&P(r).margin>=-3},
  {id:'covlast',kind:'that',group:'lastats',text:'covered last game',test:r=>P(r)?.cover>0},
  {id:'nocovlast',kind:'that',group:'lastats',text:'failed to cover last game',test:r=>P(r)?.cover<0},
  {id:'nocovhome',kind:'that',group:'lastats',text:'failed to cover at home last game',test:r=>P(r)?.cover<0&&P(r).site==='H'},
  {id:'covroad',kind:'that',group:'lastats',text:'covered on the road last game',test:r=>P(r)?.cover>0&&P(r).site==='A'},
  {id:'overlast',kind:'that',group:'lastou',text:'went over the total last game',test:r=>P(r)?.over>0},
  {id:'underlast',kind:'that',group:'lastou',text:'stayed under the total last game',test:r=>P(r)?.over<0},
  {id:'scored30',kind:'that',group:'lastoff',text:'scored 30+ last game',test:r=>P(r)?.pts>=30},
  {id:'scored14',kind:'that',group:'lastoff',text:'scored 14 or fewer last game',test:r=>P(r)&&P(r).pts<=14},
  {id:'allowed30',kind:'that',group:'lastdef',text:'allowed 30+ last game',test:r=>P(r)?.opp>=30},
  {id:'road2',kind:'that',group:'lastsite',text:'are on their second straight road game',test:r=>r.site==='A'&&P(r)?.site==='A'},
  {id:'home2',kind:'that',group:'lastsite',text:'are on their second straight home game',test:r=>r.site==='H'&&P(r)?.site==='H'},
  {id:'streakw',kind:'that',group:'streak',text:'have won 3+ straight',test:r=>r.su>=3},
  {id:'streakl',kind:'that',group:'streak',text:'have lost 3+ straight',test:r=>r.su<=-3},
  {id:'atsw',kind:'that',group:'atsstreak',text:'have covered 3+ straight',test:r=>r.ats>=3},
  {id:'atsl',kind:'that',group:'atsstreak',text:'have failed to cover 3+ straight',test:r=>r.ats<=-3},
  // Season and schedule
  {id:'winrec',kind:'with',group:'record',text:'with a winning record',test:r=>winning(r.w,r.l)},
  {id:'loserec',kind:'with',group:'record',text:'with a losing record',test:r=>losing(r.w,r.l)},
  {id:'better',kind:'with',group:'recdiff',text:'with a better record than their opponent',test:r=>r.w-r.l>r.ow-r.ol},
  {id:'worse',kind:'with',group:'recdiff',text:'with a worse record than their opponent',test:r=>r.w-r.l<r.ow-r.ol},
  {id:'restedge',kind:'with',group:'rest',text:'with the rest edge',test:r=>r.rest!=null&&r.orest!=null&&r.rest>r.orest},
  {id:'restless',kind:'with',group:'rest',text:'with less rest than their opponent',test:r=>r.rest!=null&&r.orest!=null&&r.rest<r.orest},
  {id:'bye',kind:'with',group:'rest',text:'coming off a bye',test:r=>r.rest>=13&&!r.post&&r.week>1},
  {id:'short',kind:'with',group:'rest',text:'on a short week',test:r=>r.rest!=null&&r.rest<=5},
  // The opponent
  {id:'owin',kind:'opp',group:'orecord',text:'with a winning record',test:r=>winning(r.ow,r.ol)},
  {id:'olose',kind:'opp',group:'orecord',text:'with a losing record',test:r=>losing(r.ow,r.ol)},
  {id:'owonlast',kind:'opp',group:'olast',text:'that won its last game',test:r=>O(r)?.margin>0},
  {id:'olostlast',kind:'opp',group:'olast',text:'that lost its last game',test:r=>O(r)?.margin<0},
  {id:'owon10',kind:'opp',group:'olast',text:'that won its last game by 10+',test:r=>O(r)?.margin>=10},
  {id:'olost10',kind:'opp',group:'olast',text:'that lost its last game by 10+',test:r=>O(r)?.margin<=-10},
  {id:'oupset',kind:'opp',group:'olast',text:'that won its last game as an underdog',test:r=>O(r)?.margin>0&&O(r).line>0},
  {id:'ofavloss',kind:'opp',group:'olast',text:'that lost its last game as a favorite',test:r=>O(r)?.margin<0&&O(r).line<0},
  {id:'ocov',kind:'opp',group:'olastats',text:'that covered last game',test:r=>O(r)?.cover>0},
  {id:'onocov',kind:'opp',group:'olastats',text:'that failed to cover last game',test:r=>O(r)?.cover<0},
  {id:'onocovhome',kind:'opp',group:'olastats',text:'that failed to cover at home last game',test:r=>O(r)?.cover<0&&O(r).site==='H'},
  {id:'ostreakw',kind:'opp',group:'ostreak',text:'on a 3+ game winning streak',test:r=>r.osu>=3},
  {id:'ostreakl',kind:'opp',group:'ostreak',text:'on a 3+ game losing streak',test:r=>r.osu<=-3},
  {id:'oatsw',kind:'opp',group:'oatsstreak',text:'that has covered 3+ straight',test:r=>r.oats>=3},
  {id:'oatsl',kind:'opp',group:'oatsstreak',text:'that has failed to cover 3+ straight',test:r=>r.oats<=-3},
  {id:'obye',kind:'opp',group:'orest',text:'coming off a bye',test:r=>r.orest>=13&&!r.post&&r.week>1},
];
export const atomById=Object.fromEntries(ATOMS.map(a=>[a.id,a]));
export const ATOM_SECTIONS=[
  ['Team and line',['site','role','div']],['Game',['in']],['Totals and rest',['with']],['Last game and streaks',['that']],['Opponent',['opp']]
];

// "Home teams in a night game that won their last game by 10+ as an underdog, with a winning record"
export function describe(ids){
  const atoms=ids.map(id=>atomById[id]).filter(Boolean);
  const of=k=>atoms.filter(a=>a.kind===k).map(a=>a.text);
  const and=list=>list.length<2?list.join(''):list.slice(0,-1).join(', ')+' and '+list.at(-1);
  const div=of('div')[0], site=of('site')[0], role=of('role')[0];
  let subject=[div,site?(div?site.toLowerCase():site):''].filter(Boolean).join(' ');
  const noun=role||'teams';
  subject=subject?subject+' '+noun:noun[0].toUpperCase()+noun.slice(1);
  const parts=[subject];
  const inn=of('in');if(inn.length)parts.push(inn.join(' '));
  const that=of('that');if(that.length)parts.push('that '+and(that));
  let text=parts.join(' ');
  const tail=[];
  const withs=of('with').map((x,i)=>i?x.replace(/^with /,''):x);if(withs.length)tail.push(and(withs));
  const opp=of('opp');if(opp.length)tail.push('facing an opponent '+and(opp));
  if(tail.length)text+=(that.length?', ':' ')+tail.join(', ');
  return text;
}

// ---------- Bitsets ----------
const words=n=>new Uint32Array(Math.ceil(n/32));
const bitsOf=(n,test)=>{const b=words(n);for(let i=0;i<n;i++)if(test(i))b[i>>>5]|=1<<(i&31);return b;};
const pop=x=>{x-=(x>>>1)&0x55555555;x=(x&0x33333333)+((x>>>2)&0x33333333);return (((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;};
const and=(a,b)=>{const o=new Uint32Array(a.length);for(let i=0;i<a.length;i++)o[i]=a[i]&b[i];return o;};
const count=b=>{let n=0;for(let i=0;i<b.length;i++)if(b[i])n+=pop(b[i]);return n;};
const countAnd=(a,b)=>{let n=0;for(let i=0;i<a.length;i++){const x=a[i]&b[i];if(x)n+=pop(x);}return n;};
const each=(b,fn)=>{for(let w=0;w<b.length;w++){let x=b[w];while(x){const t=x&-x;fn((w<<5)+31-Math.clz32(t));x^=t;}}};

// Index of the finished rows (the history every trend is counted against).
export function buildIndex(compact){
  const all=teamRows(compact);
  const rows=all.filter(r=>r.done);
  const n=rows.length;
  const atoms=Object.fromEntries(ATOMS.map(a=>[a.id,bitsOf(n,i=>!!a.test(rows[i]))]));
  const out={
    suW:bitsOf(n,i=>rows[i].win>0),suL:bitsOf(n,i=>rows[i].win<0),
    atsW:bitsOf(n,i=>rows[i].cover>0),atsL:bitsOf(n,i=>rows[i].cover<0),
    ovW:bitsOf(n,i=>rows[i].over>0),ovL:bitsOf(n,i=>rows[i].over<0)
  };
  return {all,rows,n,atoms,out,compact,games:compact.map(gameObject)};
}
// Rows played strictly before a date, so a backtest never sees the result it grades.
export function before(index,date){return bitsOf(index.n,i=>index.rows[i].date<date);}
export const satisfied=row=>ATOMS.filter(a=>a.test(row)).map(a=>a.id);

export const MARKETS={
  su:{label:'Straight up',short:'SU',w:'suW',l:'suL'},
  ats:{label:'Against the spread',short:'ATS',w:'atsW',l:'atsL'},
  ou:{label:'Over/under',short:'O/U',w:'ovW',l:'ovL'}
};
const RECENT=5;
// Full record for one set of conditions within a mask of eligible rows.
export function record(index,ids,mask,{season}={}){
  let b=mask;
  for(const id of ids)b=and(b,index.atoms[id]);
  const res={n:count(b)};
  const recentFrom=(season??Math.max(...index.rows.map(r=>r.season)))-RECENT+1;
  for(const [k,m] of Object.entries(MARKETS)){
    const w=countAnd(b,index.out[m.w]),l=countAnd(b,index.out[m.l]);
    res[k]={w,l,p:w+l?w/(w+l):null,recent:{w:0,l:0}};
  }
  let exp=0,expN=0,units=0,mlN=0,ats=0;
  const recentRows=[];
  each(b,i=>{
    const r=index.rows[i];
    if(r.win!==0&&r.p!=null){exp+=r.p;expN++;}
    if(r.ml!=null){mlN++;units+=r.win>0?payout(r.ml):r.win<0?-1:0;}
    if(r.season>=recentFrom){
      if(r.win)res.su.recent[r.win>0?'w':'l']++;
      if(r.cover)res.ats.recent[r.cover>0?'w':'l']++;
      if(r.over)res.ou.recent[r.over>0?'w':'l']++;
    }
    recentRows.push(i);
  });
  res.su.expected=expN?exp/expN:null;
  res.su.units=mlN?units:null;res.su.mlGames=mlN;
  res.games=recentRows.slice(-12).reverse().map(i=>sample(index.rows[i]));
  res.first=index.rows[recentRows[0]]?.season??null;
  res.recentFrom=recentFrom;
  return res;
}
const sample=r=>({date:r.date,t:r.t,o:r.o,site:r.site,pts:r.pts,opp:r.opp,line:r.line,total:r.total,ml:r.ml,win:r.win,cover:r.cover,over:r.over});

// z-score of a record against a coin flip, or against the market's average win chance for straight-up records.
const zOf=(w,l,p0=.5)=>{const n=w+l;return n?(w-n*p0)/Math.sqrt(n*p0*(1-p0)):0;};

// ---------- Mining ----------
export const MINE={minSU:25,minATS:30,minOU:30,maxDepth:4,edgeATS:.6,edgeSU:.1,perGame:6};
// Every combination of a team's conditions (one per group, up to maxDepth), scored against history before the game.
export function mine(index,row,mask,opts={}){
  const o={...MINE,...opts};
  const ids=satisfied(row).filter(id=>index.atoms[id]);
  const minN=Math.min(o.minSU,o.minATS,o.minOU);
  const found=[];
  const walk=(start,chosen,groups,bits)=>{
    for(let k=start;k<ids.length;k++){
      const a=atomById[ids[k]];
      if(groups.has(a.group))continue;
      const b=and(bits,index.atoms[a.id]);
      const n=count(b);
      if(n<minN)continue;
      const next=[...chosen,a.id];
      found.push(...score(index,next,b,n,o));
      if(next.length<o.maxDepth)walk(k+1,next,new Set([...groups,a.group]),b);
    }
  };
  walk(0,[],new Set(),mask);
  return {candidates:found,conditions:ids.length};
}
function score(index,ids,b,n,o){
  const list=[];
  for(const key of ['ats','ou','su']){
    const m=MARKETS[key];
    const w=countAnd(b,index.out[m.w]),l=countAnd(b,index.out[m.l]);
    if(key==='su'){
      if(w+l<o.minSU)continue;
      const p=w/(w+l);
      if(p<.66&&p>.34)continue;
      let exp=0,cnt=0;
      each(b,i=>{const r=index.rows[i];if(r.win!==0&&r.p!=null){exp+=r.p;cnt++;}});
      if(!cnt)continue;
      const e=exp/cnt;
      if(Math.abs(p-e)<o.edgeSU)continue;
      list.push({ids,market:key,w,l,n,expected:e,z:zOf(w,l,e),bits:b});
    }else{
      if(w+l<(key==='ats'?o.minATS:o.minOU))continue;
      const p=w/(w+l);
      if(p<o.edgeATS&&p>1-o.edgeATS)continue;
      list.push({ids,market:key,w,l,n,z:zOf(w,l),bits:b});
    }
  }
  return list;
}
// Keep the strongest, least overlapping trends: longer lists pay a small price, and a trend that covers mostly the
// same games as a stronger one already chosen is skipped.
export function pick(candidates,limit=MINE.perGame){
  const ranked=candidates.map(c=>({...c,score:Math.abs(c.z)-.35*(c.ids.length-1)})).sort((a,b)=>b.score-a.score);
  const chosen=[];
  for(const c of ranked){
    if(chosen.length>=limit)break;
    if(c.score<2)break;
    const dup=chosen.some(x=>{
      if(x.market!==c.market)return false;
      const inter=countAnd(x.bits,c.bits);
      return inter/(x.n+c.n-inter)>.5;
    });
    if(!dup)chosen.push(c);
  }
  return chosen;
}

// Does the trend favor its own team (or the Over)? Spreads and totals: a winning record. Moneylines: winning more often
// than the prices implied, so underdogs that won 32% when priced at 20% are a reason to back the underdog.
export const backs=c=>c.market==='su'&&c.expected!=null?c.w/(c.w+c.l)>=c.expected:c.w>=c.l;
// What a trend says to bet in this game.
export function verdict(c,row){
  const back=backs(c);
  const side=back?row.t:row.o;
  if(c.market==='ou')return {bet:back?'Over':'Under',text:(back?'Over':'Under')+(row.total!=null?' '+row.total:''),side:null};
  if(c.market==='ats'){
    const line=row.line==null?null:back?row.line:-row.line;
    return {bet:side+' ATS',text:side+(line==null?' ATS':' '+(line>0?'+':'')+(line===0?'PK':line)),side};
  }
  return {bet:side+' ML',text:side+' ML',side};
}
// Did a trend's bet win? 1 win, 0 push, -1 loss, null not graded yet.
export function grade(c,row){
  if(!row.done)return null;
  const back=backs(c);
  const v=c.market==='su'?row.win:c.market==='ats'?row.cover:row.over;
  if(v==null)return null;
  return back?v:-v;
}

const gameSet=(index,b)=>{const s=new Set();each(b,i=>s.add(index.rows[i].gi));return s;};
const jaccard=(a,b)=>{let x=0;for(const v of a)if(b.has(v))x++;return x/(a.size+b.size-x||1);};
// Trends for every side of the given games, each counted only against games played before it.
export function gameTrends(index,games,opts={}){
  const out=[];
  const masks=new Map();
  for(const g of games){
    const sides=index.all.filter(r=>r.gi===g.gi);
    if(!masks.has(g.date))masks.set(g.date,before(index,g.date));
    const mask=masks.get(g.date);
    const season=g.season;
    const picks=[];
    let screened=0;
    for(const row of sides){
      const {candidates}=mine(index,row,mask,opts);
      screened+=candidates.length;
      for(const c of pick(candidates,opts.perSide??4))picks.push({c,row});
    }
    picks.sort((a,b)=>b.c.score-a.c.score||backs(b.c)-backs(a.c));
    // The two sides of a game often describe the same games from opposite ends (a home team's trend mirrors its
    // opponent's). Keep one, and drop a trend that bets against a stronger one in the same market.
    const kept=[];
    for(const p of picks){
      const v=verdict(p.c,p.row);p.v=v;p.games=gameSet(index,p.c.bits);
      const same=kept.find(q=>q.c.market===p.c.market&&(q.v.bet!==v.bet||jaccard(q.games,p.games)>.5));
      // At most two trends behind any one bet, so a game shows a spread of angles.
      if(!same&&kept.filter(q=>q.v.bet===v.bet).length<2)kept.push(p);
    }
    const trends=kept.slice(0,opts.perGame??MINE.perGame).map(({c,row,v})=>{
      const full=record(index,c.ids,mask,{season});
      return {team:row.t,opp:row.o,ids:c.ids,text:describe(c.ids),market:c.market,w:c.w,l:c.l,n:c.n,
        expected:c.expected??null,z:+c.z.toFixed(2),score:+c.score.toFixed(2),bet:v.bet,pick:v.text,side:v.side,
        units:c.market==='su'?full.su.units:null,mlGames:full.su.mlGames,recent:full[c.market].recent,recentFrom:full.recentFrom,
        first:full.first,games:full.games,result:grade(c,row)};
    });
    out.push({id:gameId(g),season:g.season,week:g.week,type:g.type,date:g.date,time:g.time,away:g.away,home:g.home,
      as:g.as,hs:g.hs,spread:g.spread,total:g.total,aml:g.aml,hml:g.hml,screened,trends});
  }
  return out;
}

// The week to preview: the earliest week that still has unplayed games. The week before it is graded.
export function slateWeeks(index,now=new Date().toISOString().slice(0,10)){
  const games=index.games.map((g,gi)=>({...g,gi}));
  const open=games.filter(g=>!played(g)&&g.spread!=null&&g.date>=now);
  const first=open[0];
  if(!first)return {upcoming:[],recent:games.filter(played).slice(-16)};
  const key=g=>g.season+':'+g.type+':'+g.week;
  const upcoming=games.filter(g=>key(g)===key(first)&&g.spread!=null);
  const done=games.filter(g=>played(g)&&key(g)!==key(first)&&g.date<=first.date);
  const last=done.at(-1);
  const recent=last?done.filter(g=>key(g)===key(last)):[];
  return {upcoming,recent};
}

// ---------- Home field and weather, for GOING LONG Suggested Parlays ----------
// Home-field edge by stadium owner since `from`: how home teams did against the spread and by how many points they
// beat the closing line on average. Weather buckets use outdoor games with a recorded temperature and wind.
export function fieldContext(csvRows,from=2015){
  const rows=csvRows.filter(r=>r.home_score!==''&&r.away_score!==''&&r.spread_line!==''&&+r.season>=from);
  const blank=()=>({n:0,su:[0,0],ats:[0,0,0],beat:0,ou:[0,0],pts:0});
  const add=(s,r)=>{
    const m=r.home_score-r.away_score, line=+r.spread_line, total=+r.home_score+ +r.away_score;
    s.n++;if(m>0)s.su[0]++;else if(m<0)s.su[1]++;
    s.ats[m>line?0:m<line?1:2]++;s.beat+=m-line;
    if(r.total_line!==''){const d=total-r.total_line;if(d>0)s.ou[0]++;else if(d<0)s.ou[1]++;s.pts+=d;}
  };
  const venues={},league=blank();
  for(const r of rows){
    if(r.location!=='Home'||r.game_type!=='REG')continue;
    const t=franchise(r.home_team);
    add(venues[t]??=blank(),r);add(league,r);
  }
  const done=s=>({n:s.n,su:s.su,ats:s.ats,beat:+(s.beat/(s.n||1)).toFixed(2),ou:s.ou,pts:+(s.pts/(s.n||1)).toFixed(2)});
  const buckets={wind15:'15+ mph wind',wind10:'10–14 mph wind',calm:'Under 10 mph wind',freezing:'32°F or colder',cold:'33–45°F'};
  const weather=Object.fromEntries(Object.keys(buckets).map(k=>[k,blank()]));
  for(const r of rows){
    if(r.roof!=='outdoors'||r.wind===''||r.temp==='')continue;
    const w=+r.wind,t=+r.temp;
    add(weather[w>=15?'wind15':w>=10?'wind10':'calm'],r);
    if(t<=32)add(weather.freezing,r);else if(t<=45)add(weather.cold,r);
  }
  return {from,league:done(league),venues:Object.fromEntries(Object.entries(venues).map(([k,v])=>[k,done(v)])),
    weather:Object.fromEntries(Object.entries(weather).map(([k,v])=>[k,{label:buckets[k],...done(v)}]))};
}
