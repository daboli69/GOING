// Prop leans: which way each player leans tonight, stat by stat, and why (research/stat-leans). scripts/stat-leans/tonight.py writes the file.
// Used by the Prop Leans page and, as a short note, by Player Props, Suggested Parlays and the Fanatics Jackpot.
import {bet} from './bet-slip.mjs';
import {current as S,action,badge,esc,dialog} from './ui.mjs';
import {legEvidenceButton} from './nba-evidence-view.mjs';
import {nbaName} from './nba-names.mjs';

// id: [name, short name, name on Fanatics' board, ordinary rungs]
export const leanStats={pts:['Points','PTS','points',[5,10,15,20,25,30,35,40]],reb:['Rebounds','REB','rebounds',[2,4,6,8,10,12,14,16]],ast:['Assists','AST','assists',[2,4,6,8,10,12,14]],tpm:['Threes','3PM','threes',[1,2,3,4,5,6,7]],
  stl:['Steals','STL','steals',[1,2,3,4]],blk:['Blocks','BLK','blocks',[1,2,3,4]],pra:['Pts+Reb+Ast','PRA','points_rebounds_assists',[10,15,20,25,30,35,40,45,50,55,60]],
  pr:['Pts+Reb','P+R',null,[10,15,20,25,30,35,40,45]],pa:['Pts+Ast','P+A',null,[10,15,20,25,30,35,40,45]],ra:['Reb+Ast','R+A',null,[4,6,8,10,12,14,16,18,20]]};
const byName=Object.fromEntries(Object.entries(leanStats).map(([k,v])=>[v[0],k]));
export const pct=(x,n=0)=>(100*x).toFixed(n)+'%', signedPct=x=>{const n=Math.round(100*(Math.exp(x)-1));return (n<0?'−':'+')+Math.abs(n)+'%';};
export const leanWord={2:'Strong Over',1:'Over','-1':'Under','-2':'Strong Under'};
// A row of the file: [projection, lean size, lean -2..2, middle line, reasons].
export const read=row=>row&&{base:row[0],boost:row[1],lean:row[2],line:row[3],why:row[4]??[],mean:row[0]*Math.exp(row[1])};
export const leanDay=(file,date)=>file?.days?.[date]?.players?file.days[date]:null;
// Chance of more than `line`, from the spread of results around a projection in past seasons.
export function chanceOver(file,stat,mean,line){
  const c=file?.curve?.[stat];if(!c||!(mean>0))return null;
  const r=Math.exp(c[0]+c[1]*Math.log(mean)), q=mean/(r+mean);let p=Math.exp(-r*Math.log1p(mean/r)), sum=0;
  for(let k=0;k<=Math.floor(line);k++){sum+=p;p*=(k+r)/(k+1)*q;}
  return Math.min(1,Math.max(0,1-sum));
}
export function findLean(id,statName,file=S.propLeans,date=S.day){
  const p=leanDay(file,date)?.players.find(p=>p.id===String(id)), k=byName[statName];
  return p&&k&&p.s[k]?{player:p,stat:k,...read(p.s[k])}:null;
}
// "Leans Over: Regulars Out" beside a prop on another page. `side`: the side of the leg it stands beside, if any.
export function leanNote(id,statName,side){
  const x=findLean(id,statName);if(!x?.lean)return '';
  const over=x.lean>0, against=side&&over!==(side==='Over');
  return `<button type="button" class="lean-note ${over?'up':'down'}" ${action('leanOpen',x.player.id+':'+x.stat)}>${against?'Leans the other way, ':'Leans '}${leanWord[x.lean]}${x.why.length?': '+esc(x.why[0]):''}</button>`;
}
export const boardRows=(board,name,stat)=>{const m=leanStats[stat][2], n=nbaName(name);return m?(board?.props??[]).filter(q=>q.market===m&&nbaName(q.player)===n):[];};
export const mainLine=(board,name,stat)=>boardRows(board,name,stat).find(q=>q.kind==='over_under')??null;
export const gameOf=(p,games)=>games.find(g=>String(g.id)===p.game);
export function leanBet(p,stat,games,x){
  const g=gameOf(p,games);
  return bet({sport:'nba',player:p.name,market:leanStats[stat][0],...x,...(g?{tip:g.iso,game:g.a+'@'+g.h}:{day:S.day})});
}
export const whyTags=x=>x.why.map(w=>badge(w,x.boost>0?'g':'r')).join(' ');
const list=l=>l.length>1?l.slice(0,-1).join(', ')+' and '+l.at(-1):l[0];
// Who is newly out or back on each side of the game.
export function newsLine(day,p){
  const say=t=>{const n=day.news?.[t];return n?[n.out?.length?`${t} is missing ${list(n.out)}`:'',n.back?.length?`${t} has ${list(n.back)} back`:''].filter(Boolean):[];};
  return [...say(p.team),...say(p.opp)].map(esc).join('. ');
}
export function openLean(value,{file=S.propLeans,board=S.f.nbaLeanBoard,games=S.games,date=S.day}={}){
  const [id,k]=String(value).split(':'), day=leanDay(file,date), p=day?.players.find(p=>p.id===id);if(!p||!p.s[k])return;
  const x=read(p.s[k]), [name,,,rungs]=leanStats[k], main=mainLine(board,p.name,k), line=main?.line??x.line, over=chanceOver(file,k,x.mean,line), news=newsLine(day,p);
  const row=(label,chance,b)=>`<tr><td>${esc(label)}</td><td><b>${chance>.995?'99%+':chance<.005?'under 1%':pct(chance)}</b></td><td>${b}</td></tr>`;
  const steps=rungs.map(n=>[n,chanceOver(file,k,x.mean,n-.5)]).filter(([,c])=>c>=.04&&c<=.985);
  dialog(p.name+' · '+name,`<p class="lean-head"><b class="${x.lean>0?'up':x.lean<0?'down':''}">${x.lean?'Leans '+leanWord[x.lean]:'No lean'}</b> Expected ${x.mean.toFixed(1)}, against ${x.base.toFixed(1)} before the leans (${signedPct(x.boost)}).</p>
    ${x.why.length?`<p>${whyTags(x)}</p>`:''}${news?`<p class="tiny">${news}.</p>`:''}
    <table class="lean-steps"><thead><tr><th>Bet</th><th>Chance</th><th>Price and slip</th></tr></thead><tbody>
      ${row('Over '+line,over,leanBet(p,k,games,{side:'Over',line}))}${row('Under '+line,1-over,leanBet(p,k,games,{side:'Under',line}))}
      <tr class="lean-split"><th colspan="3">Alternates</th></tr>${steps.map(([n,c])=>row(n+'+',c,leanBet(p,k,games,{side:'Over',milestone:n}))).join('')}</tbody></table>
    <p class="tiny">${main?'Fanatics’ main line.':'The middle line of his projection; Fanatics has no main line saved for this stat.'} Tap a price to open it at the book, or + to add it to your slip. The chance is GOING’s own and does not look at the price.</p>
    ${['pts','reb','ast','tpm'].includes(k)?`<p>${legEvidenceButton({player:p.id,stat:name,side:x.lean<0?'Under':'Over',line})}</p>`:''}`);
}
