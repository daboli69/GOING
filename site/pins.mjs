import {routes,href} from './config.mjs';
import {esc,local,keep,toast} from './ui.mjs';

const paths=new Set(routes.map(r=>r.path));
function list(key){
  const saved=local(key,[]);
  return Array.isArray(saved)?saved.filter(p=>p&&typeof p.label==='string'&&paths.has(p.path)):[];
}
const id=p=>JSON.stringify([p.path,p.type,p.value]);
export function pin(path,label,type='tool',value=''){
  const item={path,label,type,value};
  const active=list('favorites').some(p=>id(p)===id(item));
  return `<button type="button" class="pin" aria-pressed="${active}" aria-label="Favorite ${esc(label)}" data-pin="${esc(JSON.stringify(item))}"><span aria-hidden="true">${active?'★':'☆'}</span></button>`;
}
function shelf(){
  const favorites=list('favorites');
  const frequent=list('visitedTools').filter(p=>!favorites.some(f=>id(f)===id(p))).sort((a,b)=>b.count-a.count).slice(0,4);
  const group=(title,items)=>items.length?`<div><h2>${title}</h2><div class="shortcuts">${items.map(p=>{
    const url=href(p.path)+(p.value?'?'+new URLSearchParams({follow:p.value,kind:p.type}):'');
    const section=routes.find(r=>r.path===p.path);
    return `<span><a href="${esc(url)}"><small>${esc(section.sport?.toUpperCase()||'GOING')} · ${esc(p.type==='tool'?'Tool':p.type+' props')}</small>${esc(p.label)}</a>${pin(p.path,p.label,p.type,p.value)}</span>`;
  }).join('')}</div></div>`:'';
  return group('Favorites',favorites)+group('Most visited',frequent);
}
export function personalize(main,route,changed){
  if(route.id==='home'){
    const section=document.createElement('section');
    section.className='personal';
    section.innerHTML=shelf();
    (main.querySelector('#tonight-picks')??main.querySelector('.going-intro'))?.after(section);
  }else{
    const bar=main.querySelector('.masthead .edition-label,.forecast-heading,.going-ladder-hero,.matchhero');
    if(bar)bar.insertAdjacentHTML('beforeend',pin(route.path,route.title));
    else main.querySelector('h1')?.insertAdjacentHTML('afterend',pin(route.path,route.title));
    if(changed){
      const visits=list('visitedTools'),item=visits.find(p=>p.path===route.path);
      if(item)item.count++;
      else visits.push({path:route.path,label:route.title,type:'tool',value:'',count:1});
      try{keep('visitedTools',visits);}catch{} // Private browsing may block storage.
    }
  }
}
export function bindPins(main){
  main.addEventListener('click',e=>{
    const button=e.target.closest('[data-pin]');
    if(!button)return;
    e.stopPropagation();
    const item=JSON.parse(button.dataset.pin),items=list('favorites');
    const next=items.filter(p=>id(p)!==id(item)),add=next.length===items.length;
    if(add)next.push(item);
    try{keep('favorites',next);}catch{toast('Favorites couldn’t be saved on this device.');return;}
    for(const el of main.querySelectorAll('[data-pin]'))if(el.dataset.pin===button.dataset.pin){
      el.setAttribute('aria-pressed',String(add));
      el.firstChild.textContent=add?'★':'☆';
    }
    const personal=main.querySelector('.personal');
    if(personal)personal.innerHTML=shelf();
    toast(add?'Added to home favorites':'Removed from favorites');
  });
}
