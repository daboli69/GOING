// Book Lag alerts for the NBA and NFL: compare Fanatics and DraftKings with Kalshi around the clock and send new plays to the owner's
// Discord (and, optionally, phone). Run by .github/workflows/book-lag-alerts.yml, separate from the site deploy: waiting for a deploy
// added about 15 minutes to every alert.
//   node scripts/book-lag-alerts.mjs            the loop: ends when no game is an hour or more away, or after LOOP_MINUTES
//   node scripts/book-lag-alerts.mjs --test     send one sample card per sport and stop
//   node scripts/book-lag-alerts.mjs --dry      one pass, printed instead of sent
// Repository variables: NFL_ALERTS=off sends NBA plays only; PROPLINE_RECORD_HANDLE also posts plays to a public verified record.
// Secrets (GitHub Actions secrets, never in the repo): PROPLINE_API_KEY, DISCORD_WEBHOOK_URL and/or NTFY_TOPIC (an ntfy.sh topic).
//
// A play is a quote that passes every gate in site/quote-core.mjs, 2 to 10 points below Kalshi, 60+ minutes before tip (the rule
// Book Lag was tested on; NFL games up to three days ahead). One alert covers one idea: a player, stat and side in one game. The
// best price leads and the other open lines are listed under it, and the same idea is not sent again for that game.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
import {ESPN,scoreboard,sportPath,compactInjuries} from '../site/feeds.mjs';
import {createHash} from 'node:crypto';
import {normName} from '../site/quote-core.mjs';
import {dataKey} from '../site/data-check.mjs';
import {alertsPerHour,needUntil,gameOf,proplineReader,readBoard,sportKey} from './propline.mjs';
import {joinNba} from './nba-book-lines.mjs';
import {bookQuotes,booksRead,marketsOf,providerBet,stats} from './propline-quotes.mjs';
import {betName,GRADES,more} from '../site/book-lag-names.mjs';
import {bookLetter,slipLink} from '../site/bet-links.mjs';
import {slipSender} from './bet-slips.mjs';
import {fileState,isJackpotDay,jackpotSamples,jackpotUntilMin,jackpotWatcher} from './jackpot-alert.mjs';
import {evSender,sharpBooks} from './plus-ev.mjs';
import {collegeEv} from './college-ev.mjs';
import {priceSender} from './price-record.mjs';
import {teamCode} from '../site/market-watch-data.mjs';
export {GRADES};

const site='https://goingplaybook.com', minute=60000;
export const RULES={minGap:.02,moreGap:.03,maxGap:.10,minChance:.10,minLeadMin:60,maxPerPass:10,keepDays:5,logDays:10,everyMin:1,earlyEveryMin:2,nightEveryMin:5,earlyHourET:6,dayHourET:9,nightHourET:21,nflDays:3,slateEveryMin:10,failuresBeforeWarning:10};
export const alertPrefix='going-';
const SHORT={Points:'points',Rebounds:'rebounds',Assists:'assists',Threes:'threes','Passing yards':'passing yards','Rushing yards':'rushing yards','Receiving yards':'receiving yards',Receptions:'catches','Passing TDs':'passing TDs'};
const prop=q=>q.more?betName(q):q.market==='Anytime TD'?q.player+(q.side==='Over'?' to score a TD':' not to score a TD'):`${q.player} ${q.side} ${q.line} ${SHORT[q.market]||q.market}`;
const odds=n=>(Number(n)>0?'+':'')+Number(n);
const et=iso=>new Date(iso).toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',minute:'2-digit'})+' ET';
const dayET=t=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(t);
const hourET=t=>Number(new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',hour:'numeric',hourCycle:'h23'}).format(t));
export const playKey=q=>[normName(q.player),q.market,Number(q.line),q.side,q.book].join('|');
const playId=q=>[dayET(Date.parse(q.tip)),playKey(q)].join('|');

// Every quote that is a Book Lag play right now, biggest gap first. The bet types added on December 28 (`more`) need a 3-point gap: in the
// replay of 140 games, smaller ones barely beat the closing price (research/book-lag-more). "20+" and "Over 19.5" at one book are the same play.
export const openPlays=(quotes,now,rules=RULES)=>onePerPlay(quotes.filter(q=>q.status==='ok'&&q.tip&&q.gap>=(q.more?rules.moreGap:rules.minGap)-1e-9&&q.gap<=rules.maxGap&&
  // A longshot needs a price of 10% or more and a gap wider than Kalshi's own bid-ask spread, or the gap may only be the spread.
  needs(q)>=rules.minChance&&q.gap>=(q.spread??0)&&(Date.parse(q.tip)-now)/minute>=rules.minLeadMin).sort((a,b)=>b.gap-a.gap));
const onePerPlay=list=>[...new Map(list.toReversed().map(q=>[playId(q),q])).values()].toReversed();
// An idea is a play without its line and book: day|player|market|side.
const ideaOf=id=>{const [day,player,market,,side]=id.split('|');return [day,player,market,side].join('|');};
const flip=idea=>idea.replace(/(Over|Under)$/,side=>side==='Over'?'Under':'Over');
// The open plays whose idea was not announced yet, one per idea, with the idea's other lines in `also` and `opposite` set when the
// other side of the same prop was announced. `state` maps an announced play to when it was sent.
export function newPlays(open,state,now,rules=RULES){
  const told=new Set(Object.keys(state).map(ideaOf)), groups=new Map();
  for(const q of open){const idea=ideaOf(playId(q));if(!told.has(idea))(groups.get(idea)??groups.set(idea,[]).get(idea)).push(q);}
  return [...groups].slice(0,rules.maxPerPass).map(([idea,[best,...also]])=>({...best,also,opposite:told.has(flip(idea))||groups.has(flip(idea))}));
}
export function remember(state,open,sent,now,rules=RULES){
  const stamp=new Date(now).toISOString(), next=Object.fromEntries(Object.entries(state).filter(([,t])=>now-Date.parse(t)<rules.keepDays*864e5));
  for(const q of sent)next[playId(q)]=stamp;
  return next;
}
export const active=(games,now,rules=RULES)=>games.some(g=>(Date.parse(g.iso)-now)/minute>=rules.minLeadMin);

// Minutes to the next check. Every minute from 9 AM until an hour before the night's last start, every two from 6 AM, every five overnight,
// when books post the next day's lines. The provider allows 5,000 requests a day and every check costs one per sport.
export function checkEvery(games,now,rules=RULES){
  const hour=hourET(now), tonight=games.some(g=>dayET(Date.parse(g.iso))===dayET(now)&&(Date.parse(g.iso)-now)/minute>=rules.minLeadMin);
  return hour<rules.earlyHourET?rules.nightEveryMin:hour<rules.dayHourET?rules.earlyEveryMin:hour<rules.nightHourET||tonight?rules.everyMin:rules.nightEveryMin;
}
// A day that is short on requests spreads the checks out instead of stopping before the reset. It never waits longer than ten minutes.
export function stretch(every,usage,now){
  if(!usage||!(usage.reset>now))return every;
  const need=needUntil(now,usage.reset,alertsPerHour), left=usage.remaining-20;
  return left>=need?every:Math.min(10,Math.max(every,every*need/Math.max(1,left)));
}
// Between midnight and 6 AM a message arrives without a sound.
export const asleep=(now,rules=RULES)=>hourET(now)<rules.earlyHourET;

// Every play says whether tonight's matchup leans its way, then what the season says. The matchup is what this opponent allows to the
// player's position in the play's own stat (rank 1 allows the least): the easiest third for that side leans for it, the hardest third
// against it. It leads the label: no play is a good or perfect match unless the matchup leans its way. The season is compared
// with the chance the price needs to break even, not a flat hit rate: a +300 line that hits in 30% of games beats its price, and a -300
// line that hits in 60% does not. It agrees at or above that chance and disagrees 10 points or more below it, about the noise in 25 games. None of this has shown a better chance to win than the price.
export const lean=(q,c)=>!c?.rank||!c.of?'unknown':c.rank>c.of*2/3?(q.side==='Over'?'for':'against'):c.rank<=c.of/3?(q.side==='Over'?'against':'for'):'even';
export const needs=q=>Number(q.american)>0?100/(Number(q.american)+100):-Number(q.american)/(100-Number(q.american));
export function record(q,c){
  if(!c?.season)return 'unknown';
  const over=c.season[0]/c.season[1]-needs(q);
  return over>=0?'agrees':over<=-.10?'disagrees':'close';
}
export function grade(q,c){
  if(q.more)return 'more';
  const way=lean(q,c), says=record(q,c);
  if(says==='unknown')return 'none';
  if(way==='for'&&says!=='disagrees')return says==='agrees'&&c.recent!=null&&c.recent>=needs(q)&&!q.flags?.includes('questionable')?'perfect':'good';
  return way==='against'&&says!=='agrees'||way!=='for'&&says==='disagrees'?'conflict':'mixed';
}
const ordinal=n=>n+(n%100>10&&n%100<14?'th':['th','st','nd','rd'][n%10]||'th');
const place=n=>n===1?'the':'the '+ordinal(n);
export function matchup(q,c){
  const way=lean(q,c);
  if(way==='unknown')return '⚪ Matchup: no rank for this opponent';
  const side=q.market==='Anytime TD'?(q.side==='Over'?'a touchdown':'no touchdown'):'the '+q.side, stat=q.market==='Anytime TD'?'touchdowns':q.market.toLowerCase();
  return `${{for:`🟢 Matchup leans TOWARD ${side}`,against:`🔴 Matchup leans AGAINST ${side}`,even:'⚪ Matchup is even'}[way]}: ${c.opp||'the opponent'} allows ${
    c.rank>c.of/2?place(c.of+1-c.rank)+' most':place(c.rank)+' fewest'} ${stat}${c.position?' to '+c.position:''} (of ${c.of} teams)`;
}
const pc=x=>Math.round(x*100)+'%';
export const season=(q,c)=>!c?.season?'Season: no record at this line yet':`${{agrees:'🟢 Season beats the price',close:'⚪ Season is close to the price',disagrees:'🔴 Season falls short of the price'}[record(q,c)]}: hit in ${c.season[0]} of ${c.season[1]} (${pc(c.season[0]/c.season[1])}), the price needs ${pc(needs(q))}${c.recent==null?'':`. Last ${c.recentN}: ${pc(c.recent)}`}`;

// One Discord card per sport, so football and basketball never share a block: green for the NFL, orange for the NBA, the colors
// the site uses. `content` is the line a phone shows in its notification. `text` is the plain version for ntfy.
// Returns [{text, content, embeds, tag, plays}] so only the plays in a delivered message are remembered.
export const CARDS={NBA:{icon:'🏀',color:0xff8a2a,tag:'basketball',page:'up/book-lag.html'},NFL:{icon:'🏈',color:0x2fbf71,tag:'football',page:'long/book-lag.html'}};
const footer='Extra wins: how many more of 100 bets like this should win than the price needs, if Kalshi’s chance is right. A match means the matchup and season agree with the play, not a better chance to win. Check the line and price on your slip before betting.';
const checkKey=q=>(q.sport==='NFL'?'nfl':'nba')+'|'+dataKey(q.player,q.market,q.line,q.side);
const matchupKey=q=>[q.sport==='NFL'?'nfl':'nba',normName(q.player),q.market].join('|');
// The season data of one play. A line the tracker followed has its own record. Any other line (a longshot, an alternate, a combined stat)
// is counted from the player's games, newest first, with the same opponent rank.
export function said(q,checks){
  const next=q.sport==='NFL'?null:checks.get('nba:next');
  if(next&&dayET(Date.parse(q.tip))!==next.day)return saidNext(q,checks,next);
  const line=checks.get(checkKey(q)), any=checks.get(matchupKey(q)), nfl=q.sport==='NFL', games=any?.games, recentN=nfl?8:10;
  if(line)return line;
  const {games:_,...rest}=any??{}, rank=any&&Object.keys(rest).length?rest:undefined;
  if(!games||games.length<(nfl?8:q.more?10:15))return rank;
  const hit=list=>list.filter(v=>(v>q.line)===(q.side==='Over')).length, last=games.slice(0,recentN);
  return {...rank,season:[hit(games),games.length],recent:hit(last)/last.length,recentN:last.length};
}
// The same for a game on another day than the published data: the opponent comes from the game, its rank from the last recorded ones.
function saidNext(q,checks,{ranks,who}){
  const [team,position]=who[normName(q.player)]??[], sides=String(q.matchup??'').split('@').map(t=>teamCode('nba',t)), at=sides.indexOf(teamCode('nba',team??''));
  const opp=team&&at>=0&&sides.length===2?sides[1-at]:null, rank=opp&&ranks[[opp,position,q.market].join('|')];
  const games=checks.get(matchupKey(q))?.games, own=new Map(games?[[matchupKey(q),{games}]]:[]), c=said(q,own);
  return rank||c?{...c,...(rank?{opp,position,rank:rank[0],of:rank[1]}:{})}:undefined;
}
// The published season data as one map: tracked lines, and for each player and stat the opponent rank and every game value.
export function checksOf(published,sport){
  const by=new Map();
  for(const [k,c] of Object.entries(published?.[sport+'Matchups']||{}))by.set(sport+'|'+k,c);
  for(const [k,games] of Object.entries({...published?.[sport+'Season'],...published?.[sport+'Games']}))by.set(sport+'|'+k,{...by.get(sport+'|'+k),games});
  for(const [k,c] of Object.entries(published?.[sport]||{}))by.set(sport+'|'+k,c);
  const next=published?.[sport+'Next'];
  if(next)by.set(sport+':next',{day:published.day,who:next.who,ranks:Object.fromEntries(Object.entries(next.ranks).map(([k,r])=>{const [opp,...rest]=k.split('|');return [[teamCode(sport,opp),...rest].join('|'),r];}))});
  return by;
}
const tenth=x=>(100*x).toFixed(1)+'%', extraWins=gap=>{const n=Math.round(gap*100);return n+' extra win'+(n===1?'':'s');};
const plain=s=>String(s).replace(/([*_~`|\\>])/g,'\\$1');
// A tap opens the bet in the book's app, filled in. Discord allows 6,000 characters a card and these links are long, so a card with links holds fewer plays.
const slipOf=q=>q.slip?slipLink(bookLetter(q.book),[q.slip]):null;
function cards(all,perCard,room=5000){
  const out=[];let size=Infinity;
  for(const h of all){
    const n=430+45*Math.min(4,h.q.also?.length??0)+(slipOf(h.q)?.length??0);
    if(size+n>room&&size!==0||out.at(-1)?.length>=perCard){out.push([]);size=0;}
    out.at(-1).push(h);size+=n;
  }
  return out;
}
// Discord refuses a whole message when one field is over 1,024 characters, so the extra lines go first.
const fit=(r,text)=>{const all=text(r.also);return all.length<=1024?all:text('').slice(0,1024);};
export function messages(plays,checks=new Map(),perCard=10){
  const out=[], names=Object.keys(GRADES), graded=plays.map(q=>{const c=said(q,checks);return {q,c,grade:grade(q,c)};})
    .sort((a,b)=>names.indexOf(a.grade)-names.indexOf(b.grade));
  for(const [sport,card] of Object.entries(CARDS)){
    const all=graded.filter(({q})=>(q.sport==='NFL'?'NFL':'NBA')===sport);
    for(const held of cards(all,perCard)){
      const title=`${sport} Book Lag: ${held.length} new play${held.length===1?'':'s'}`;
      const tally=names.map(k=>[k,held.filter(h=>h.grade===k).length]).filter(([,n])=>n).map(([k,n])=>`${GRADES[k].icon} ${n} ${GRADES[k].label.toLowerCase()}`).join(' · ');
      const rows=held.map(({q,c,grade:g})=>{
        return {bet:prop(q),book:q.book,slip:slipOf(q),mark:GRADES[g].icon+' '+GRADES[g].label,matchup:q.more?'New bet type: in our test these got better prices than the final line, but have not shown a profit yet':matchup(q,c),season:q.more&&!c?.season?'':season(q,c),price:`${q.book} ${odds(q.american)}`,extra:extraWins(q.gap),fair:tenth(q.fair),need:tenth(needs(q)),
          also:q.also?.length?'Also open: '+q.also.slice(0,4).map(o=>`${o.side} ${o.line} ${o.book} ${odds(o.american)} (${extraWins(o.gap)} per 100)`).join(', '):'',
          more:[q.matchup,et(q.tip),Number.isFinite(q.ageMin)&&(q.ageMin<1?'price under a minute old':`price ${q.ageMin} min old`),q.fairAgeMin>=3&&`Kalshi price ${q.fairAgeMin} min old`,q.opposite&&'⚠️ The other side of this prop also qualified: the market is moving, so check both prices',q.flags?.includes('questionable')&&'Listed questionable'].filter(Boolean).join(' · ')};});
      out.push({plays:held.map(h=>({...h.q,grade:h.grade})),tag:card.tag,
        content:held.length===1?`${card.icon} ${rows[0].mark} · ${plain(rows[0].bet)} · ${rows[0].price}`:`${card.icon} ${held.length} new ${sport} plays: ${tally}`,
        embeds:[{title:`${card.icon} ${title}`,url:site+'/'+card.page,color:card.color,footer:{text:footer},
          fields:rows.map(r=>({name:`${r.mark} · ${plain(r.bet)}`.slice(0,256),value:fit(r,also=>`**${r.price}** · ➕ about **${r.extra} per 100 bets**\nKalshi’s chance ${r.fair} · price needs ${r.need}\n**${plain(r.matchup)}**\n${r.season?plain(r.season)+'\n':''}${also?plain(also)+'\n':''}${plain(r.more)}${r.slip?`\n🎟️ [Open this bet at ${r.book}](${r.slip})`:''}`)}))}],
        text:`${title}\n${rows.map(r=>`${r.mark}: ${r.bet}, ${r.price}. About ${r.extra} per 100 bets: Kalshi’s chance is ${r.fair}, the price needs ${r.need}. ${r.matchup}. ${r.season?r.season+'. ':''}${r.also?r.also+'. ':''}${r.more}`).join('\n')}\n${footer}`});
    }
  }
  return out;
}

export function sender(env=process.env,post=fetch){
  const webhook=env.DISCORD_WEBHOOK_URL?.trim(), topic=env.NTFY_TOPIC?.trim();
  const to=async(name,url,init)=>{
    for(let i=0;i<2;i++){
      const r=await post(url,{method:'POST',signal:AbortSignal.timeout(10000),...init}).catch(()=>null);
      if(r?.ok)return true;
      if(r?.status!==429){console.log(`::warning::${name} did not accept the message (${r?'HTTP '+r.status:'no answer'}).`);return r?.status===400?null:false;}
      await wait(Math.min(10,Number(r.headers?.get('retry-after'))||2)*1000);
    }
    console.log(`::warning::${name} is rate limiting.`);return false;
  };
  if(!webhook&&!topic)return null;
  // Discord refuses a whole card over one bad play, so a refused card (null) is sent again play by play. The good ones still arrive.
  const deliver=async message=>{
    const {text,content=text,embeds,tag,silent,username,ping}=typeof message==='string'?{text:message}:message;
    const done=await Promise.all([
      webhook&&to('Discord',webhook,{headers:{'content-type':'application/json'},body:JSON.stringify({content:ping&&!silent?'@everyone '+content:content,...(username?{username}:{}),...(embeds?{embeds}:{}),...(silent?{flags:4096}:{}),allowed_mentions:{parse:ping&&!silent?['everyone']:[]}})}),
      topic&&to('ntfy','https://ntfy.sh/'+encodeURIComponent(topic),{headers:{Title:username??'GOING Book Lag',...(tag?{Tags:tag}:{}),...(silent?{Priority:'low'}:{})},body:text})]);
    return webhook?done[0]:done[1];
  };
  return async message=>{
    const ok=await deliver(message), fields=message.embeds?.[0]?.fields;
    if(ok!==null||message.whole||!(fields?.length>1))return !!ok;
    let sent=0;
    for(const [i,f] of fields.entries())if(await deliver({...message,text:message.plays?.[i]?prop(message.plays[i]):message.text,content:f.name,embeds:[{...message.embeds[0],title:'Book Lag: 1 new play',fields:[f]}]}))sent++;
    return sent>0;
  };
}

const json=async(url,ms=10000)=>{const r=await fetch(url,{signal:AbortSignal.timeout(ms)});if(!r.ok)throw new Error(new URL(url).host+' HTTP '+r.status);return r.json();};

// Live prices of one sport. The schedule, injuries and the site's data checks change slowly and are re-read every ten minutes.
export function sportSource(sport,read,{rules=RULES,get=json,slips=null,ev=null,jackpot=null}={}){
  let slow=null;
  const refresh=async now=>{
    const date=dayET(now), [board,injuries,published]=await Promise.all([
      sport==='nba'?Promise.all([date,dayET(now+864e5)].map(d=>get(`${ESPN}/${sportPath.nba}/scoreboard?dates=${d.replaceAll('-','')}`))).then(l=>({events:l.every(j=>Array.isArray(j?.events))?[...new Map(l.flatMap(j=>j.events).map(e=>[e.id,e])).values()]:null})):read('sports/'+sportKey.nfl+'/events'),
      get(`${ESPN}/${sportPath[sport]}/injuries`),get(site+'/data/alert-checks.json',20000).catch(()=>null)]);
    if(!Array.isArray(sport==='nba'?board?.events:board))throw new Error('schedule format was unexpected');
    if(!Array.isArray(injuries?.injuries))throw new Error('Injury report format was unexpected');
    slow={at:now,date,slate:sport==='nba'?scoreboard(board,'nba').map(g=>({...g,date:dayET(Date.parse(g.iso))})):board.map(e=>gameOf('nfl',e)).filter(Boolean).map(g=>({...g,status:'FUT'})),
      injuries:compactInjuries(injuries),
      // Yesterday's file describes yesterday's opponents. The NBA part also covers other days (saidNext), the NFL part does not.
      checks:published?.day===date||sport==='nba'&&published?.nbaNext&&now-Date.parse(published.updated)<36*36e5?checksOf(published,sport):new Map()};
  };
  return {
    sport,
    async slate(now){if(!slow||slow.date!==dayET(now)||now-slow.at>=rules.slateEveryMin*minute)await refresh(now);
      return slow.slate.filter(g=>['FUT','PRE'].includes(g.status)&&Date.parse(g.iso)>now&&Date.parse(g.iso)-now<=rules.nflDays*864e5);},
    // Book Lag stops an hour before the last start. On a Jackpot night the NBA is read until the last tickets can be sent.
    open:(games,now)=>active(games,now,rules)||!!jackpot&&isJackpotDay(now)&&games.some(g=>dayET(Date.parse(g.iso))===dayET(now)&&(Date.parse(g.iso)-now)/minute>=jackpotUntilMin),
    checks:()=>slow?.checks??new Map(),
    async quotes(games,now){
      const wanted=games.filter(g=>(Date.parse(g.iso)-now)/minute>=rules.minLeadMin);
      // One request covers every bet type. If the large answer fails, the original stats are read alone.
      const table={...stats[sport],...more[sport]};
      let asked={markets:marketsOf(table),period:'all'};
      const all=await readBoard(read,sport,asked.markets,[booksRead,...sharpBooks.slice(1)],'all',true).catch(()=>{asked={markets:Object.keys(stats[sport])};return readBoard(read,sport,asked.markets,booksRead,undefined,true);});
      void ev?.(sport,all,slow.injuries);
      // Novig and Pinnacle are for the +EV list only. The alerts keep the books they were tested with.
      const own=new Set(booksRead.split(',')), events=all.map(e=>({...e,bookmakers:(e.bookmakers||[]).filter(b=>own.has(b.key))}));
      slips?.(sport,events,asked);   // not waited for: the bet slip links never hold back an alert
      const matched=sport==='nba'?joinNba(wanted,events,now):new Map(wanted.map(g=>[g.id,g]));
      // Jackpot nights only; not waited for. It gets every game that has not started, also those too close for a Book Lag alert: its last
      // ticket is sent half an hour before the later games.
      if(sport==='nba'&&jackpot){const open=joinNba(games,events,now);if(open.size)void jackpot(events,open,slow.injuries,slow.slate);}
      // Overnight the next day's lines may not be up yet. That is not a failure while every game is half a day away.
      const today=wanted.some(g=>Date.parse(g.iso)-now<12*36e5);
      if(!matched.size&&!today)return {quotes:[],unread:[]};
      if(!matched.size)throw new Error('the odds provider matched none of '+wanted.length+' '+sport.toUpperCase()+' games');
      const checked=bookQuotes(sport,events,{now:Date.now(),injuries:slow.injuries,games:matched,table});
      // Kalshi opens some NFL stats days after the books do, so a missing one is not a failure. On game day, none at all is.
      const none=sport==='nfl'&&checked.quotes.length>0&&!checked.quotes.some(q=>q.fairSrc)&&checked.unread.length>=new Set(checked.quotes.map(q=>q.market)).size;
      return {...checked,unread:!today?[]:sport!=='nfl'?checked.unread:none?['any NFL stat at Kalshi']:[]};
    }
  };
}
// Several sports behind one source. One sport failing does not hold back the other's plays.
export function combine(sources,rules=RULES){
  const slates=new Map();
  const each=async run=>{
    const done=await Promise.allSettled(sources.map(run)), bad=done.map((r,i)=>r.status==='rejected'?sources[i].sport.toUpperCase()+': '+r.reason.message:null).filter(Boolean);
    if(bad.length===sources.length)throw new Error(bad.join('; '));
    return {values:done.map(r=>r.status==='fulfilled'?r.value:null),bad};
  };
  let failed=[];const isOpen=(s,games,now)=>s.open?s.open(games,now):active(games,now,rules);
  return {
    open:(_,now)=>sources.some(s=>isOpen(s,slates.get(s)??[],now)),
    async slate(now){const {values,bad}=await each(s=>s.slate(now));failed=bad;sources.forEach((s,i)=>slates.set(s,values[i]??[]));return values.flatMap(x=>x??[]);},
    async quotes(_,now){
      const {values,bad}=await each(async s=>isOpen(s,slates.get(s),now)?s.quotes(slates.get(s),now):{quotes:[],unread:[]});
      return {quotes:values.flatMap(x=>x?.quotes??[]),unread:[...failed,...bad,...values.flatMap(x=>x?.unread??[])]};
    },
    checks:()=>new Map(sources.flatMap(s=>[...s.checks()]))
  };
}

// Every alert that was sent is registered with the provider as a one-unit bet. It settles them, so the page can show how the
// alerts did (scripts/alert-record.mjs). With a record handle set, they also go to the public verified record.
export function tracker(read,{handle=process.env.PROPLINE_RECORD_HANDLE?.trim(),log=console.log}={}){
  return async plays=>{
    const bets=plays.filter(q=>q.source).map(q=>providerBet(q,alertRef(q)));
    if(!bets.length)return;
    for(const path of ['bets',...(handle?['record/picks']:[])])try{
      const answer=await read(path,{},bets), rejected=(answer.bets||answer.picks||[]).filter(b=>b.status==='rejected');
      if(rejected.length)log(`${rejected.length} of ${bets.length} alerts could not be tracked (${path}): `+[...new Set(rejected.map(b=>b.reason))].join(', '));
    }catch(e){log('Alerts were sent but not tracked ('+path+'): '+e.message);}
  };
}

// What each alert said when it was sent, and the last Kalshi chance seen for it, so the record can compare the two and the labels can be
// checked against results. Kept with the state; scripts/alert-record.mjs copies it to the tracker.
// The two letters at the end are the book and the label, which the provider does not keep with a bet.
export const alertBooks={f:'Fanatics',d:'DraftKings'};
export const gradeLetters={p:'perfect',g:'good',m:'mixed',c:'conflict',n:'none',t:'more'};
const letter=(names,name)=>Object.entries(names).find(([,x])=>x===name)?.[0];
export const alertRef=q=>alertPrefix+createHash('sha256').update(playId(q)).digest('hex').slice(0,20)+'-'+(letter(alertBooks,q.book)??'x')+(letter(gradeLetters,q.grade)??'');
const sameLine=q=>[normName(q.player),q.market,Number(q.line),q.side,q.tip].join('|');
export function logAlerts(entries,sent,quotes,checks,now,rules=RULES){
  const at=new Date(now).toISOString(), fair=new Map(quotes.filter(q=>q.fair!=null).map(q=>[sameLine(q),q.fair]));
  const kept=entries.filter(e=>now-Date.parse(e.at)<rules.logDays*864e5).map(e=>{
    const last=Date.parse(e.tip)>now?fair.get(sameLine(e)):null;
    return last==null?e:{...e,last:+last.toFixed(4),lastAt:at};
  });
  return [...kept,...sent.map(q=>{const c=said(q,checks);
    return {ref:alertRef(q),at,sport:q.sport,matchup:q.matchup,tip:q.tip,player:q.player,market:q.market,line:Number(q.line),side:q.side,book:q.book,american:Number(q.american),
      fair:+q.fair.toFixed(4),gap:+q.gap.toFixed(4),ageMin:q.ageMin??null,fairAgeMin:q.fairAgeMin??null,grade:grade(q,c),matchupLean:lean(q,c),season:record(q,c),also:q.also?.length??0,opposite:!!q.opposite};})];
}

// The loop, with everything outside it passed in so the tests can drive it.
export async function watch({source,send,load,save,minutes,track=async()=>{},usage=()=>null,rules=RULES,now=()=>Date.now(),sleep=wait,log=console.log}){
  const say=m=>send(asleep(now(),rules)?{...(typeof m==='string'?{text:m}:m),silent:true}:m);
  const end=now()+minutes*minute;let {_health,_log:entries=[],...state}=await load(), failures=_health?.failures||0, warned=!!_health?.warned, before=new Set();
  log('Restored '+Object.keys(state).length+' remembered plays');
  while(now()<end){
    const started=now();let every=rules.everyMin;
    try{
      const games=await source.slate(started);
      if(!(source.open?source.open(games,started):active(games,started,rules))){log('No game to watch right now.');return entries.length?{...state,_log:entries}:state;}
      every=checkEvery(games,started,rules);
      const {quotes,unread}=await source.quotes(games,started), open=openPlays(quotes,now(),rules), sent=[];
      // About a third of NFL plays are gone within a minute, and as many of the added bet types, so those are sent once two checks in a row
      // have seen them.
      const fresh=newPlays(open.filter(q=>q.sport!=='NFL'&&!q.more||before.has(playId(q))),state,now(),rules);
      // One that still needs its second look gets it a minute later, also at night.
      if(newPlays(open.filter(q=>!before.has(playId(q))&&(q.sport==='NFL'||q.more)),state,now(),rules).length)every=rules.everyMin;
      before=new Set(open.map(playId));
      // A message that fails is not remembered, so its plays are tried again on the next pass.
      let refused=0;
      for(const m of messages(fresh,source.checks()))if(await say(m))sent.push(...m.plays);else refused+=m.plays.length;
      state=remember(state,open,sent,now(),rules);
      entries=logAlerts(entries,sent,quotes,source.checks(),now(),rules);
      if(sent.length)await track(sent);
      const why={};for(const q of quotes)for(const w of q.why||[]){const k=(q.sport||'')+' '+w.replace(/\d+/g,'#');why[k]=(why[k]||0)+1;}
      const top=Object.entries(why).sort((a,b)=>b[1]-a[1]).slice(0,5);
      if(top.length&&Math.floor(started/minute)%30===0)log('Most common reasons a quote was dropped: '+top.map(([k,n])=>k+' '+n).join('; '));
      const ok=quotes.filter(q=>q.status==='ok'), per=[...new Set(ok.map(q=>q.sport||'NBA'))].map(s=>s+' '+ok.filter(q=>(q.sport||'NBA')===s).length).join(', ');
      log(`${new Date(started).toISOString()} · ${ok.length} verified quotes${per?` (${per})`:''} · ${open.length} open plays · ${sent.length} of ${fresh.length} new plays sent · ${Math.round((now()-started)/1000)}s`);
      // What could be read has been sent; a pass with a stat missing still counts toward the warning.
      if(unread.length)throw new Error('no prices for '+unread.join(', '));
      if(refused)throw new Error('Discord did not accept '+refused+' play'+(refused===1?'':'s'));
      if(warned)warned=!await say('Book Lag alerts are working again.');
      failures=0;
    }catch(e){
      failures++;log('::warning::Pass failed: '+e.message);
      if(failures>=rules.failuresBeforeWarning&&!warned)warned=await say(`Book Lag alerts are missing plays: ${failures} checks in a row failed (${e.message}). Still trying.`);
    }
    await save({...state,...(entries.length?{_log:entries}:{}),...(failures||warned?{_health:{failures,warned}}:{})});
    const wanted=every;every=stretch(every,usage(),now());
    if(every>wanted*1.2)log(`Requests are short today (${usage().remaining} left): the next check is in ${every.toFixed(1)} minutes.`);
    await sleep(Math.max(1000,started+every*minute-now()));
  }
  return state;
}

// One made-up play per grade, so the test run shows every label.
export const samples=now=>{
  const base={side:'Over',american:105,fair:.52,gap:.032,book:'Fanatics',matchup:'AAA@BBB',tip:new Date(now+3*36e5).toISOString()}, checks=new Map();
  const plays=[['NBA','Points',19.5],['NFL','Rushing yards',59.5]].flatMap(([sport,market,line])=>[
    ['perfect',{season:[20,30],recent:.7,rank:29}],['good',{season:[13,30],recent:.5,rank:27}],
    ['mixed',{season:[20,30],recent:.7,rank:4}],['conflict',{season:[9,30],recent:.3,rank:3}],['no data',{rank:28}],['new type',{games:[]}]].map(([name,c])=>{
      const isNew=name==='new type', q={...base,sport,market:isNew?'Total':market,line,...(isNew?{more:true}:{}),player:`SAMPLE, not a play (${name})`};
      checks.set(checkKey(q),{...c,recentN:10,opp:'BBB',position:sport==='NBA'?'SG':'RBs',of:30});
      return q;}));
  return messages(plays,checks);
};
async function sendSamples(send,jackpotSend){for(const [to,m] of [...samples(Date.now()).map(m=>[send,m]),...jackpotSamples(Date.now()).map(m=>[jackpotSend??send,m])])if(!await to(m))return false;return true;}

async function main(){
  const dry=process.argv.includes('--dry'), send=dry?async m=>{console.log(m.text??m);return true;}:sender();
  if(!send){console.log('Alerts are off: add the DISCORD_WEBHOOK_URL (or NTFY_TOPIC) repository secret. See docs/book-lag-alerts.md.');return;}
  // The Jackpot messages can have a channel of their own.
  const own=process.env.DISCORD_JACKPOT_WEBHOOK_URL?.trim(), jackpotSender=dry||!own?send:sender({...process.env,DISCORD_WEBHOOK_URL:own});
  if(process.argv.includes('--test')){
    if(!await sendSamples(send,jackpotSender))throw new Error('The test message was not accepted.');
    console.log('Test message sent.');return;
  }
  const read=proplineReader(process.env.PROPLINE_API_KEY,{reserve:0}), file=process.env.STATE_FILE||'.alerts/state.json';
  const slips=dry?null:slipSender(), ev=dry?null:evSender({read,prices:priceSender()}), jackpot=jackpotWatcher({send:jackpotSender,get:json,...(dry?{}:fileState())});
  const sports=['nba',...(process.env.NFL_ALERTS?.trim().toLowerCase()==='off'?[]:['nfl'])];
  // A run that ends with alerts failing and no warning delivered is marked failed, because Discord cannot report its own outage.
  let health=null;
  // On its own clock, so a slow or failed college read never holds back an alert.
  if(ev){const college=collegeEv(read,ev);void college();setInterval(college,minute).unref();}
  await watch({source:combine(sports.map(s=>sportSource(s,read,{slips,ev,jackpot}))),send,minutes:dry?Number(process.env.LOOP_MINUTES)||.01:Number(process.env.LOOP_MINUTES)||60,
    track:dry?undefined:tracker(read),usage:()=>read.usage,
    load:()=>readFile(file,'utf8').then(JSON.parse).catch(()=>({})),
    save:async state=>{health=state._health;if(dry)return;await mkdir(dirname(file),{recursive:true});await writeFile(file+'.tmp',JSON.stringify(state));await rename(file+'.tmp',file);}});
  if(health?.failures>=RULES.failuresBeforeWarning&&!health.warned){console.log('::error::Alerts were failing when this run ended, and the warning could not be delivered.');process.exitCode=1;}
  if(read.usage)console.log(`Odds provider: ${read.usage.used} of ${read.usage.limit} requests used today.`);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main();
