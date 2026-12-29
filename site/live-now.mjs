// The red LIVE banner: on the homepage and, as one line, on every NBA page but NBA Live itself, while NBA games are being played. Scores come
// straight from ESPN when a page opens and every minute after, or from GOING's own live file when ESPN does not answer. It shows within a minute
// of tip and goes away after the last game.
// A failed check keeps the last answer for ten minutes.
import {ESPN,scoreboard,sportPath} from './feeds.mjs';
import {href} from './config.mjs';
import {teamCode} from './market-watch-data.mjs';
import {dateKey,esc} from './ui.mjs';

let known={games:[],at:0}, asked=0;
// The last answer is kept for this visit, so the banner is there at once on the next page and does not push it down.
try{const last=JSON.parse(globalThis.sessionStorage?.getItem('going:live')??'null');if(Array.isArray(last?.games)&&Date.now()-last.at<10*60000)known=last;}catch{}
const code=t=>teamCode('nba',t);
export function liveBanner(games,slim=false){
  const on=(games||[]).filter(g=>g.status==='LIVE');
  if(!on.length)return '';
  const scores=on.slice(0,3).map(g=>`<span class="score">${esc(g.a)} ${g.sa??0}–${g.sh??0} ${esc(g.h)}${on.length<3&&g.detail?' · '+esc(g.detail):''}</span>`).join(' · ')+(on.length>3?` · +${on.length-3} more`:'');
  return `<a class="live-now ${slim?'slim':''}" href="${href('up/live.html')}"><i class="rec" aria-hidden="true"></i><span><strong>LIVE: ${on.length} NBA game${on.length===1?'':'s'}</strong><span>${scores}</span></span><b>Open <span aria-hidden="true">→</span></b></a>`;
}
export const liveScore=(a,h)=>known.games.find(g=>g.status==='LIVE'&&code(g.a)===code(a)&&code(g.h)===code(h))??null;
export const showsLive=route=>route?.id==='home'||route?.sport==='nba'&&route.id!=='nba-live';
export function drawLiveNow(route,doc=globalThis.document){
  const place=doc?.querySelector('#live-strip'), html=showsLive(route)?liveBanner(known.games,route.id!=='home'):'';
  if(place&&place.innerHTML!==html)place.innerHTML=html;
  return html;
}
// "Updated 40 sec ago" on NBA Live counts up between checks.
export function tickLiveAge(text,doc=document){const x=doc.querySelector('[data-live-age]');if(x)x.textContent=text(Date.now()-Number(x.dataset.liveAge));}
// The file is asked for at most twice a minute, however many pages are opened. True when the answer changed.
export async function refreshLiveNow(route,read=fetch,now=Date.now()){
  if(!showsLive(route)||now-asked<30000)return false;
  asked=now;
  const before=JSON.stringify(known.games), day=dateKey(new Date(now-6*36e5)).replaceAll('-','');   // after midnight, still last night's games
  try{
    const r=await read(`${ESPN}/${sportPath.nba}/scoreboard?dates=${day}`,{signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw 0;
    const j=await r.json(), detail=new Map((j.events||[]).map(e=>[e.id,e.status?.type?.shortDetail]));
    known={games:scoreboard(j,'nba').map(g=>({...g,detail:detail.get(g.id)??null})),at:now};
    globalThis.sessionStorage?.setItem('going:live',JSON.stringify(known));
  }catch{
    const own=await read('https://live.goingplaybook.com/nba',{signal:AbortSignal.timeout(8000)}).then(r=>r.ok?r.json():null).catch(()=>null);
    if(now-Date.parse(own?.updated)<3*60000)known={games:own.games.map(({id,a,h,iso,status,sa,sh,detail})=>({id,a,h,iso,status,sa,sh,detail})),at:now};
    else if(now-known.at>10*60000)known={games:[],at:0};
  }
  return JSON.stringify(known.games)!==before;
}
