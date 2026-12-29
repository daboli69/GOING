// One way to write everywhere. Titles, headings, tabs, buttons, table headings and number labels are in Title Case; sentences and notes start with a
// capital and are left alone. Pages build their own text, so it is set as the text reaches the page, dialogs and live updates included.
import {gameNames,readableDate} from './ui.mjs';

const small=new Set(['a','an','the','and','or','but','nor','of','in','on','at','to','for','by','with','from','per','as','vs','vs.','than','into']);
const own=new Set(['nflverse','hoopR','sportsdataverse','xTD','xFIP']);   // names their owners write this way
const upper=new Map(['nba','nfl','nhl','mlb','ufc','cbb','cwb','fbs','espn','dk','td','tds','qb','rb','wr','te','pg','sg','sf','pf','pra','roi','ev','sgp','ml','et','id','ats','fg','ft','rz','atd']
  .map(x=>[x,x==='tds'?'TDs':x.toUpperCase()]));
const capital=w=>w.replace(/^([^\p{L}\d]*)(\p{Ll})/u,(_,a,b)=>a+b.toUpperCase());
const word=(w,first,last)=>{
  const bare=w.replace(/^[^\p{L}\d+]+|[^\p{L}\d.]+$/gu,''), low=bare.toLowerCase();
  if(!bare||/[\p{Lu}\d@_]/u.test(bare)||own.has(bare)||/\.\w/.test(bare))return w;   // capitals and numbers are already meant that way
  if(upper.has(low))return w.replace(bare,upper.get(low));
  return !first&&!last&&small.has(low)?w:capital(w);
};
// "Wins against what the price needed" → "Wins Against What the Price Needed". Longer text with a full stop is a sentence and only starts with a capital.
export function titleCase(text,{start=true,end=true}={}){
  if(/[.?!]\s+\S/.test(text)||/\w{2}[.?!]\s*$/.test(text)&&text.trim().split(/\s+/).length>3||text.length>90)return start?sentence(text):text;
  const parts=text.split(/(\s+|[-/](?=\p{L}))/u), words=parts.map((w,i)=>i%2?-1:i).filter(i=>i>=0&&/[\p{L}\d]/u.test(parts[i]));
  return parts.map((w,i)=>{
    if(i%2||!w)return w;
    const before=parts.slice(0,i).join(''), opens=/(^|[:·|(•–—→])\s*$/.test(before);
    return word(w,opens&&(start||before.trim()!==''),end&&i===words.at(-1));
  }).join('');
}
export function sentence(text){
  const first=text.trim().split(/\s+/)[0]??'';
  return own.has(first)||/[\p{Lu}\d@_]/u.test(first)||/\.\w/.test(first)||/^(vs\.?|at)$/.test(first)?text:capitalFirst(text);
}
const capitalFirst=t=>t.replace(/^(\s*[^\p{L}\d\s]*\s*)(\p{Ll})/u,(_,a,b)=>a+b.toUpperCase());

const titles='h1,h2,h3,h4,th,button,summary,dt,legend,option,.pill,.viewtab,.nav-label,.metric>small,.period-label,.print-label,.board th *,.subnav a,.navmenu a,.related a,.field>span,.badge,.film-label,.field';
const never='script,style,textarea,input,svg,code,pre,.bet-button,.slip-add,.info,[data-keep-case]';
// GOING YARD's board names an arm's form in capitals.
const yardWords=/\b(?:DEALING|STEADY|SLIPPING|SHELLABLE|HITTABLE|BOUNCING|IMPROVING|BACK|BAD|POWER|AVOID|TARGET|THIN|HOME|AWAY|WORN|GASSED|FRESH)\b/g;
export const emoji=/(?![\d#*©®™])\p{Emoji}[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]*\s?/gu;
const blockOf=n=>n.parentElement?.closest(titles);
// Pieces side by side in a row read as one line ("61.8% of 309 graded").
const inline=x=>{
  if(['inline','inline-block','contents'].includes(getComputedStyle(x).display))return true;
  const p=x.parentElement&&getComputedStyle(x.parentElement);
  return !!p&&/flex$/.test(p.display)&&p.flexDirection.startsWith('row')&&/^(SPAN|SMALL|B|STRONG|EM|I)$/.test(x.tagName);
};
// Text is first in its block when nothing but spaces and pictures comes before it on its line.
const leads=(n,block,lines)=>{for(let x=n;x!==block;x=x.parentNode)for(let p=x.previousSibling;p;p=p.previousSibling)if(p.nodeName==='BR'||p.nodeType===1&&lines&&!inline(p))return true;else if(p.nodeType!==8&&/[\p{L}\d]/u.test(p.textContent))return false;return true;};
const trails=(n,block)=>{for(let x=n;x!==block;x=x.parentNode)for(let p=x.nextSibling;p;p=p.nextSibling)if(p.nodeType!==8&&/[\p{L}\d]/u.test(p.textContent))return false;return true;};
function fix(n,sport){
  const old=n.data;if(!/[\p{L}\d]/u.test(old)&&old.search(emoji)<0)return;
  const at=n.parentElement;if(!at||at.closest(never)||at.tagName==='OPTION'&&!at.hasAttribute('value'))return;   // without a value, an option's text is its value
  let t=old.replace(emoji,'');   // no emoji anywhere on the site, whatever a data source sends
  if(t.includes('@'))t=gameNames(t,sport);
  if(t.includes('-'))t=readableDate(t).replace(/(^|[\s(:/$])-(?=[\d.$])/g,'$1−');
  if(sport==='mlb')t=t.replace(yardWords,w=>w[0]+w.slice(1).toLowerCase());
  if(/\p{Ll}/u.test(t)){
    const block=blockOf(n);
    if(block)t=block.textContent.length>90||/[.?!]\s+\S/.test(block.textContent)?leads(n,block)?sentence(t):t:titleCase(t,{start:leads(n,block),end:trails(n,block)});
    else if(/^\s*\p{Ll}/u.test(t)){
      let line=at;while(line.parentElement&&inline(line))line=line.parentElement;
      if(leads(n,line,true))t=sentence(t);
    }
  }
  if(t!==old)n.data=t;
}
export function tidyText(root,sport){
  if(root.nodeType===3)return fix(root,sport);
  if(root.nodeType!==1)return;
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let n;(n=walk.nextNode());)fix(n,sport);
}
export function watchText(){
  const sport=()=>document.documentElement.dataset.sport;
  tidyText(document.body,sport());
  new MutationObserver(list=>{const s=sport();for(const m of list)for(const n of m.addedNodes)if(n.isConnected)tidyText(n,s);}).observe(document.body,{childList:true,subtree:true});
}
