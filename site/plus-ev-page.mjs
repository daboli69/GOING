// +EV Bets, a section of its own with the NBA, the NFL and college football together: Fanatics and DraftKings prices that pay more than the fair chance at the sharp markets. The list is made by
// the Book Lag loop (scripts/plus-ev.mjs) and read from GOING's live Worker, so it follows the prices by the minute.
import {bet,bookPrice,slipPrice} from './bet-slip.mjs';
import {betName} from './book-lag-names.mjs';
import {american,heat,implied} from './math.mjs';
import {luckNote,per100} from './plain-chance.mjs';
import {badge,box,btn,cell,current as S,dataURL,empty,esc,gameName,get,grid,metric,select,table,toggles,tools} from './ui.mjs';

export const evURL='https://live.goingplaybook.com/ev/', oldAfter=15*60000;
const SPORTS=['nba','nfl','fbs'];
export async function loadPlusEv(){
  const [record,...list]=await Promise.all([get(dataURL('ev-record.json'),null).catch(()=>null),...(SPORTS.map(async sport=>{
    const d=await fetch(evURL+sport,{cache:'no-store',signal:AbortSignal.timeout(10000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    return Array.isArray(d?.rows)?{...d,sport,late:!d.updated||Date.now()-Date.parse(d.updated)>oldAfter}:null;
  }))]), feeds=list.filter(Boolean);
  if(!feeds.length)throw new Error('+EV feed unavailable');
  return {feeds,record};
}
const sharp={kalshi:'Kalshi',novig:'Novig',pinnacle:'Pinnacle'}, pct=(x,n=1)=>(100*x).toFixed(n)+'%';
const when=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'});
const clock=iso=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit'});
// How much the sharp markets back a bet, best first. "Strong" is the rule we tested. Pinnacle alone did worst in that test.
export function support(r){
  const by=Object.entries(r.by), need=implied(r.american);
  if(r.agree)return ['Strong','g',0];
  if(by.some(([,p])=>p<need))return ['Split','r',4];
  if(by.length>1)return ['Good','',1];
  return by[0][0]==='pinnacle'?['Pinnacle Only','',3]:['One Market','',2];
}
const gameLines=/^(Moneyline|Spread|Total|Team total|1st (half|quarter) .+)$/;
// A sport whose prices are old is left out, never shown as if it were live.
export function evRows(d,f={},now=Date.now()){
  return d.feeds.filter(x=>!x.late&&(!f.evSport||f.evSport==='All'||f.evSport===x.sport.toUpperCase())).flatMap(x=>x.rows.map(r=>({...r,sport:x.sport})))
    .filter(r=>Date.parse(r.tip)>now&&(!f.evBook||f.evBook==='Both'||r.book===f.evBook)&&(!f.evType||f.evType==='All'||(f.evType==='Game lines')===gameLines.test(r.stat))&&
      (!f.evSupport||f.evSupport==='All'||(f.evSupport==='Strong'?r.agree:support(r)[2]<2)))
    .map(r=>({...r,back:support(r)})).sort((a,b)=>a.back[2]-b.back[2]||b.ev-a.ev);
}
const nameOf=r=>r.milestone!=null?r.player+' '+r.milestone+'+ '+r.stat:r.stat==='Anytime TD'?r.player+(r.side==='Over'?' anytime TD':' no TD'):
  betName({player:r.player,market:r.stat,side:r.side,line:r.line,matchup:r.game});
// Every Strong bet, from the first one on. The Worker has the newest bets at once; results come with the site's own files.
export function trackedBets(d,now=Date.now()){
  const results=new Map((d.record?.recent??[]).map(r=>[r.ref,r])), graded=new Set(d.record?.graded);
  for(const x of d.feeds)for(const t of x.tracked??[])if(!t.refused&&!results.has(t.ref)&&!graded.has(t.ref))results.set(t.ref,{...t,sport:x.sport});
  const all=[...results.values()], waiting=all.filter(r=>!r.result).sort((a,b)=>a.tip.localeCompare(b.tip));
  return {waiting,done:all.filter(r=>r.result).sort((a,b)=>b.tip.localeCompare(a.tip)).slice(0,30)};
}
export function recordBox(d,now=Date.now()){
  const r=d.record, {waiting,done}=trackedBets(d,now), all=r?.all, n=all?all.won+all.lost:0, word={won:badge('Hit','g'),lost:badge('Miss','r'),push:'Push',void:'No Action'};
  const signed=x=>(x>=0?'+':'−')+Math.abs(x).toFixed(1), part=(name,t)=>{const k=t.won+t.lost;return [name,k?t.won+'-'+t.lost:'—',k?t.needed.toFixed(1):'—',k?per100(t.extra):'—',k?signed(t.units):'—'];};
  const list=rows=>table(['Bet','Result','Price','Start'],rows.map(x=>[esc(nameOf(x))+` <span class="tiny subtle">${esc(x.sport.toUpperCase()+' · '+gameName(x.game,x.sport))}</span>`,
    word[x.result]??(Date.parse(x.tip)>now?'Waiting':now-Date.parse(x.tip)<4*36e5?'Playing':'Not Graded Yet'),bookPrice(x.book,x.american),esc(when(x.tip))]),{cls:'compact',cards:'TSPs'});
  return box('Strong Bet Record',grid(3,[metric('Record',n?all.won+'-'+all.lost:'0-0',n?'the prices needed '+all.needed.toFixed(1)+' wins':'waiting for the first results'),
      metric('Extra Wins',n?per100(all.extra):'—',n?luckNote(all.games<20?null:all.t):'against what the prices needed'),metric('Units',n?signed(all.units):'—','one unit on each bet')])+
    (n?table(['Group','Record','Wins Needed','Extra Wins','Units'],[part('NBA',r.nba),part('NFL',r.nfl),part('Fanatics',r.fanatics),part('DraftKings',r.draftkings),...(r.fbs?.tracked?[part('College Football, Apart',r.fbs)]:[])],{cls:'compact'}):'')+
    (waiting.length?`<h3>Waiting for a Result: ${waiting.length}</h3>`+list(waiting):'')+(done.length?'<h3>Latest Results</h3>'+list(done):'')+(waiting.length||done.length?'':empty('No Strong bet has been tracked yet. Each one is added here by itself.'))+
    '<p class="tiny">Tracked since December 29. A Strong bet is added once, when it is still there at the next check, at the price of that check. It stays here after the price is gone. Results come from the official stats, usually by the next morning. It takes several hundred results to tell skill from luck.</p>');
}
export function plusEvPage(d,now=Date.now()){
  const f=S.f||{}, rows=evRows(d,f,now), any=evRows(d,{},now).length, strong=rows.filter(r=>r.agree).length;
  const tile=(p,need)=>p==null?'—':cell(pct(p),heat(p-need,0,.0199));
  const head='<h1>+EV Bets</h1><p class="subtle">Fanatics and DraftKings prices that pay more than the fair chance at the sharp markets: Kalshi, Novig and Pinnacle. EV is what a bet returns on average for each dollar, if that fair chance is right.</p>'+
    '<p class="evidence-badge" data-level="1"><span class="badge">Evidence: promising, not proven</span> <span class="tiny subtle">In one month of past prices, Strong bets at Fanatics won 6.5 more times per 100 than the price needed (802 bets). At DraftKings it was 2.9 (1,260 bets), which could still be luck.</span></p>';
  const fresh=d.feeds.filter(x=>!x.late), stale=SPORTS.filter(k=>!fresh.some(x=>x.sport===k)&&(k!=='fbs'||now-Date.parse(d.feeds.find(x=>x.sport==='fbs')?.updated)<864e5));   // college is quiet when no game is near
  const status=(fresh.length?`<p class="live-status"><span class="badge g">Live</span> Checked at ${esc(clock(fresh.map(x=>x.updated).sort()[0]))} ET · ${any} bet${any===1?'':'s'} above fair, ${evRows(d,{evSupport:'Strong'},now).length} strong</p>`:'')+
    stale.map(k=>`<div class="callout" role="status"><strong>No fresh ${k.toUpperCase()} prices right now</strong>, so its bets are hidden until the next check.</div>`).join('');
  const limit=f.evAll==='yes'?Infinity:12, all=d.record?.all, n=all?all.won+all.lost:0, waiting=trackedBets(d,now).waiting.length;
  const score=`<p><strong>Strong bets so far:</strong> ${n?`${all.won}-${all.lost}, ${per100(all.extra)}`:'no results yet'}${waiting?`, ${waiting} waiting`:''}. Full record below the list.</p>`;
  const filters=tools(toggles(['All','NBA','NFL','FBS'],'evSport'))+tools(select('Book','evBook',['Both','Fanatics','DraftKings'])+select('Bets','evType',['All','Player props','Game lines'])+select('Support','evSupport',['All',['Two','Strong and Good'],'Strong']));
  const list=rows.length?table(['Bet','EV','Price','Support','Fair Odds',...Object.values(sharp),'Start'],rows.slice(0,limit).map(r=>{const need=implied(r.american);return [
    esc(nameOf(r))+` <span class="tiny subtle">${esc(r.sport.toUpperCase()+' · '+gameName(r.game,r.sport))}</span>`+(r.questionable?' '+badge('Questionable'):''),
    cell('+'+pct(r.ev),heat(r.ev,0,.03)),
    r.sport==='fbs'?slipPrice(r.book,r.american,r.ids):bet({sport:r.sport,player:r.player,market:r.stat,side:r.side,line:r.line,milestone:r.milestone,tip:r.tip,game:r.game,book:r.book,price:r.american,fair:r.fair}),
    badge(r.back[0],r.back[1]),esc(american(r.fair)),...Object.keys(sharp).map(b=>tile(r.by[b],need)),esc(when(r.tip))];}),{cls:'compact',cards:'TSPmmmmms'})+(rows.length>limit?tools(btn(`Show all ${rows.length}`,'set','evAll:yes')):''):
    empty(!fresh.length?'The list fills in by itself after the next check.':any?'No bet matches these filters right now.':'No Fanatics or DraftKings price beats the sharp markets by 1% right now. This page fills in by itself.');
  const guide=`<p><strong>College football (FBS)</strong> has moneylines, spreads and totals only, checked every five minutes. Our test of past prices had no college games, so its Strong bets are counted apart from the record above.</p><ul><li><strong>Strong</strong>: two or three sharp markets, and each one gives the bet at least 2 more wins per 100 than the price needs. This is the group that did best in our test.</li>
    <li><strong>Good</strong>: two or three sharp markets, all above the price, at least one by less than 2.</li><li><strong>One Market</strong>: only Kalshi or only Novig has this bet.</li>
    <li><strong>Pinnacle Only</strong>: Pinnacle is the only sharp market. In our test, betting Fanatics on Pinnacle’s word alone won 3.4 fewer times per 100 than the price needed.</li>
    <li><strong>Split</strong>: the average is above the price, but one sharp market is below it.</li></ul>
    <p>Each sharp market column shows its fair chance. Green is at least 2 more wins per 100 than the price needs, yellow is close, red is below.</p>
    <p class="tiny">Kalshi and Novig: the middle of the buy and sell price, only when the two are within 4 cents. Pinnacle: its price with the margin removed. Prices older than 10 minutes, players listed out, and gaps above 10 wins per 100 (nearly always an old price or news) are left out. One line per player and stat is shown. Prices are checked every minute from 9 AM ET, every two from 6 AM and every five overnight. Check the price on your slip before you bet.</p>`;
  return head+box(strong||f.evSupport!=='Strong'?'Best Bets Now':'Strong Bets Now',status+score+filters+list)+recordBox(d,now)+box('How to Read This',guide);
}
