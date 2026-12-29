// "Save image": draws a part of the page as the browser laid it out, so the picture looks like the site. It works on a full-width copy
// kept out of view, so a chart that scrolls sideways on a phone is saved whole. Loaded when the button is used.
import {current as S,dateLabel} from './ui.mjs';
import {fillBets} from './bet-slip.mjs';
import {sections} from './config.mjs';

const leaveOut='.tools,button.info,.bet-add,.bet-ticket,.game-bets p,[data-act=rowMore],details:not([open]),input,select,script,canvas,dialog,.sr-only';
const num=x=>parseFloat(x)||0, clear=c=>!c||c==='transparent'||/^rgba\(.*, 0\)$|\/ 0\)$/.test(c);
// What a button saves: the box it is in, or else the first chart after it with the boxes marked `in-picture`.
export function pictureOf(button,main){
  const box=button.closest('.panel');if(box)return [box];
  for(let row=button.closest('.tools');row&&row!==main;row=row.parentElement)
    for(let x=row.nextElementSibling;x;x=x.nextElementSibling)if(x.matches('.tablewrap,table')||x.querySelector('table'))return [x,...main.querySelectorAll('.panel.in-picture')];
  return [main];
}
// "linear-gradient(<angle>, <color> <stop>, …)" in the form browsers report it. Anything else is left to the plain background color.
export function gradientParts(css){
  const inside=/^linear-gradient\((.*)\)$/s.exec(css)?.[1];if(!inside)return null;
  const parts=[];let depth=0,from=0;
  for(let i=0;i<=inside.length;i++){const c=inside[i];if(c==='(')depth++;else if(c===')'){if(--depth<0)return null;}else if(i===inside.length||c===','&&!depth){parts.push(inside.slice(from,i).trim());from=i+1;}}
  if(depth)return null;
  const to={'to right':90,'to left':270,'to top':0,'to bottom':180}, first=/^-?[\d.]+deg$/.test(parts[0])?parseFloat(parts[0]):to[parts[0]], stops=first==null?parts:parts.slice(1);
  if(stops.length<2||stops.some(s=>/^to /.test(s)))return null;
  const read=stops.map(s=>{const m=/^(.*?)(?:\s+(-?[\d.]+)%)?$/s.exec(s);return {color:m[1],at:m[2]==null?null:Number(m[2])/100};});
  if(read.some(s=>/\s-?[\d.]+px$/.test(s.color)))return null;
  read[0].at??=0;read.at(-1).at??=1;
  for(let i=1;i<read.length;i++)if(read[i].at==null){let j=i;while(read[j].at==null)j++;const a=read[i-1].at;for(let k=i;k<j;k++)read[k].at=a+(read[j].at-a)*(k-i+1)/(j-i+1);}
  return {angle:first??180,stops:read.map(s=>({...s,at:Math.min(1,Math.max(0,s.at))}))};
}
function boxPath(ctx,x,y,w,h,radii){
  ctx.beginPath();
  if(ctx.roundRect)ctx.roundRect(x,y,w,h,radii.map(r=>Math.max(0,Math.min(r,w/2,h/2))));else ctx.rect(x,y,w,h);
}
function painter(ctx,origin,pictures){
  const at=r=>[r.left-origin.left,r.top-origin.top,r.width,r.height];
  function letters(node,style){
    const text=node.data;if(!text.trim())return;
    const range=document.createRange();
    ctx.font=`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;ctx.fillStyle=style.color;ctx.textBaseline='alphabetic';
    if('letterSpacing'in ctx)ctx.letterSpacing=style.letterSpacing==='normal'?'0px':style.letterSpacing;
    const up=ctx.measureText('Hg'), ascent=up.fontBoundingBoxAscent??up.actualBoundingBoxAscent, full=ascent+(up.fontBoundingBoxDescent??up.actualBoundingBoxDescent);
    const put=(from,to)=>{
      range.setStart(node,from);range.setEnd(node,to);
      const rects=range.getClientRects();if(!rects.length)return;
      if(rects.length>1&&to-from>1){for(let i=from;i<to;i++)put(i,i+1);return;}
      let word=text.slice(from,to);
      if(style.textTransform==='uppercase')word=word.toUpperCase();else if(style.textTransform==='lowercase')word=word.toLowerCase();else if(style.textTransform==='capitalize')word=word[0].toUpperCase()+word.slice(1);
      const [x,y,w,h]=at(rects[0]), own=ctx.measureText(word).width;
      ctx.fillText(word,x+(w-own)/2,y+(h-full)/2+ascent);
    };
    for(const m of text.matchAll(/\S+/g))put(m.index,m.index+m[0].length);
  }
  return function paint(el){
    const style=getComputedStyle(el), rect=el.getBoundingClientRect(), [x,y,w,h]=at(rect);
    if(style.display==='none'||style.visibility!=='visible'||num(style.opacity)===0)return;
    ctx.save();ctx.globalAlpha*=num(style.opacity);
    const radii=['TopLeft','TopRight','BottomRight','BottomLeft'].map(k=>{const r=style['border'+k+'Radius'];return r.includes('%')?num(r)/100*Math.min(w,h):num(r);});
    if(w&&h&&style.display!=='contents'){
      if(!clear(style.backgroundColor)){ctx.fillStyle=style.backgroundColor;boxPath(ctx,x,y,w,h,radii);ctx.fill();}
      const g=gradientParts(style.backgroundImage);
      if(g&&style.webkitBackgroundClip!=='text'){
        const a=g.angle*Math.PI/180, len=(Math.abs(w*Math.sin(a))+Math.abs(h*Math.cos(a)))/2, cx=x+w/2, cy=y+h/2;
        try{const fill=ctx.createLinearGradient(cx-Math.sin(a)*len,cy+Math.cos(a)*len,cx+Math.sin(a)*len,cy-Math.cos(a)*len);
          for(const s of g.stops)fill.addColorStop(s.at,s.color);ctx.fillStyle=fill;boxPath(ctx,x,y,w,h,radii);ctx.fill();}catch{/* a color this browser cannot draw */}
      }
      const sides=['Top','Right','Bottom','Left'].map(k=>({w:style['border'+k+'Style']==='none'?0:num(style['border'+k+'Width']),c:style['border'+k+'Color'],s:style['border'+k+'Style']}));
      if(sides.every(s=>s.w&&s.w===sides[0].w&&s.c===sides[0].c)){
        const b=sides[0].w;
        if(!clear(sides[0].c)){ctx.strokeStyle=sides[0].c;ctx.lineWidth=b;ctx.setLineDash(sides[0].s==='dashed'?[4,3]:[]);boxPath(ctx,x+b/2,y+b/2,w-b,h-b,radii.map(r=>r-b/2));ctx.stroke();}
      }else sides.forEach((s,i)=>{if(!s.w||clear(s.c))return;ctx.fillStyle=s.c;ctx.fillRect(...[[x,y,w,s.w],[x+w-s.w,y,s.w,h],[x,y+h-s.w,w,s.w],[x,y,s.w,h]][i]);});
      const pic=pictures.get(el);
      if(pic){
        const l=num(style.paddingLeft)+num(style.borderLeftWidth), t=num(style.paddingTop)+num(style.borderTopWidth), iw=w-l-num(style.paddingRight)-num(style.borderRightWidth), ih=h-t-num(style.paddingBottom)-num(style.borderBottomWidth);
        const nw=pic.naturalWidth||iw, nh=pic.naturalHeight||ih, fit=style.objectFit, k=fit==='contain'||fit==='scale-down'?Math.min(iw/nw,ih/nh):fit==='cover'?Math.max(iw/nw,ih/nh):null, dw=k?nw*k:iw, dh=k?nh*k:ih;
        ctx.save();boxPath(ctx,x+l,y+t,iw,ih,radii);ctx.clip();ctx.drawImage(pic,x+l+(iw-dw)/2,y+t+(ih-dh)/2,dw,dh);ctx.restore();
      }
      if(/hidden|clip/.test(style.overflowX+style.overflowY)){boxPath(ctx,x,y,w,h,radii);ctx.clip();}
    }
    if(!/^(IMG|svg)$/.test(el.tagName))for(const child of el.childNodes)if(child.nodeType===3)letters(child,style);else if(child.nodeType===1)paint(child);
    ctx.restore();
  };
}
const soon=(job,ms)=>Promise.race([job,new Promise(done=>setTimeout(done,ms))]);
const once=src=>new Promise(done=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>done(i);i.onerror=()=>done(null);i.src=src;});
// A browser can refuse the copy it already holds for this use; a fresh one works.
// The NHL does not let other sites draw its logos, so ESPN's copy of the same logo is used.
const espnNhl={TBL:'tb',SJS:'sj',NJD:'nj',LAK:'la',UTA:'utah'};
export const drawable=src=>{const t=/nhle\.com\/logos\/nhl\/svg\/([A-Z]{3})_/.exec(src)?.[1];return t?'https://a.espncdn.com/combiner/i?img=/i/teamlogos/nhl/500/'+(espnNhl[t]??t.toLowerCase())+'.png&w=96&h=96':src;};
const load=async src=>await once(src)??(/^https?:/.test(src)?once(src+(src.includes('?')?'&':'?')+'picture=1'):null);
export async function drawImage(title,[el,...below]){
  await Promise.all([el,...below].map(x=>fillBets(x).catch(()=>{})));
  const copy=document.createElement('div'), first=el.cloneNode(true), holder=document.createElement('div'), pad=22, top=getComputedStyle(document.documentElement), v=k=>top.getPropertyValue('--'+k).trim();
  copy.append(first);first.style.margin='0';
  if(below.length){
    const row=document.createElement('div');row.style.cssText=`display:grid;grid-template-columns:repeat(${below.length},minmax(0,1fr));gap:16px;margin-top:20px;align-items:start`;
    for(const x of below){const c=x.cloneNode(true);c.style.margin='0';row.append(c);}
    copy.append(row);
  }
  copy.querySelectorAll(leaveOut).forEach(x=>x.remove());
  for(const x of copy.querySelectorAll('[data-bet],[data-lines]')){delete x.dataset.bet;delete x.dataset.lines;}   // so the page does not refill the copy
  // Wide enough for the widest chart inside.
  const wide=[el,...el.querySelectorAll('.tablewrap')].map(w=>w.scrollWidth+(w===el?0:el.offsetWidth-w.clientWidth));
  holder.style.cssText='position:absolute;left:-30000px;top:0;width:'+Math.ceil(Math.max(el.offsetWidth,...wide))+'px';holder.setAttribute('aria-hidden','true');holder.inert=true;
  for(const x of [first,...copy.querySelectorAll('.panel.in-picture,.tablewrap')]){x.style.maxWidth='none';x.style.overflow='visible';x.style.contentVisibility='visible';}
  // A very long chart would be too small to read as one picture.
  let cut='';
  for(const body of copy.querySelectorAll('tbody')){const rows=[...body.rows];if(rows.length>32){rows.slice(25).forEach(r=>r.remove());cut=' · Top 25 of '+rows.length;}}
  const images=[...copy.querySelectorAll('img')];
  for(const i of images)i.loading='eager';
  // Phones stack some tables into cards, which would make a very long, thin picture. The picture shows the table itself.
  const stacked=[...copy.querySelectorAll('table.cards')];for(const t of stacked)t.classList.remove('cards');
  holder.append(copy);el.parentElement.append(holder);
  if(stacked.length)holder.style.width=Math.ceil(Math.max(holder.offsetWidth,...stacked.map(t=>t.scrollWidth+holder.offsetWidth-t.parentElement.clientWidth)))+'px';
  if(below.length){const over=Math.max(0,...[...copy.lastChild.querySelectorAll('.tablewrap')].map(w=>w.scrollWidth-w.clientWidth));if(over)holder.style.width=holder.offsetWidth+below.length*over+'px';}
  try{
    // A column pinned while the chart scrolls belongs back in its own place.
    for(const x of copy.querySelectorAll('*'))if(getComputedStyle(x).position==='sticky')x.style.cssText+=';position:relative;left:auto;right:auto;top:auto;bottom:auto';
    const pictures=new Map(), svgs=[...copy.querySelectorAll('svg')].filter(s=>!s.parentElement.closest('svg'));
    await soon(Promise.all([document.fonts?.ready,
      ...images.map(async i=>{const pic=await load(drawable(i.currentSrc||i.src));if(pic)pictures.set(i,pic);}),
      ...svgs.map(async s=>{const r=s.getBoundingClientRect();if(!r.width)return;const c=s.cloneNode(true);c.setAttribute('width',r.width);c.setAttribute('height',r.height);c.setAttribute('xmlns','http://www.w3.org/2000/svg');c.style.color=getComputedStyle(s).color;
        for(const k of ['fill','stroke','strokeWidth'])c.style[k]=getComputedStyle(s)[k];
        const pic=await load('data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(c)));if(pic)pictures.set(s,pic);})]),8000);
    const box=copy.getBoundingClientRect(), named=[...copy.querySelectorAll('h1,h2,h3')].some(h=>h.textContent.trim().toLowerCase().startsWith(title.toLowerCase())), head=named?40:78;
    const width=Math.ceil(box.width)+2*pad, height=Math.ceil(box.height)+head+2*pad;
    // Phones refuse very large drawings, so a long page is saved less sharp.
    const scale=Math.min(2,Math.sqrt(16e6/(width*height)),8000/Math.max(width,height)), canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);ctx.scale(scale,scale);
    ctx.fillStyle=v('bg');ctx.fillRect(0,0,width,height);
    if(!named){ctx.fillStyle=v('fg');ctx.font='italic 800 38px '+v('headline');ctx.fillText(title,pad,pad+30,width-2*pad);}
    ctx.fillStyle=v('sub');ctx.font='600 14px '+v('body');ctx.fillText((sections[S.route.sport]?.name||'GOING')+' · '+dateLabel(S.day,true)+cut,pad,pad+(named?16:56));
    ctx.textAlign='right';ctx.fillText('goingplaybook.com',width-pad,pad+(named?16:56));ctx.textAlign='left';
    painter(ctx,{left:box.left-pad,top:box.top-pad-head},pictures)(copy);
    return canvas;
  }finally{holder.remove();}
}
export async function saveImage(title,el){
  const canvas=await drawImage(title,el), file=await new Promise(done=>canvas.toBlob(done,'image/png'));
  if(!file)throw new Error('no picture');
  const url=URL.createObjectURL(file), a=document.createElement('a');
  a.href=url;a.download=title.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),6e4);
}
