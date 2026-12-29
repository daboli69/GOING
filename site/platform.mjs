import {connectCharts} from './visuals.mjs';
import {bindPins,personalize} from './pins.mjs';
import {routes,sections,href,tabsFor,relatedTo} from './config.mjs';
import {directoryLinks} from './directory.mjs';
import {dialog,esc,gameNames,local,readableDate,store} from './ui.mjs';

const pixel=matchMedia('(prefers-reduced-motion: reduce)');
const root=document.documentElement;
const drawing=document.createElement('canvas');
drawing.className='game-art';
drawing.setAttribute('aria-hidden','true');
let surface,requested;
const motion=()=>!pixel.matches&&local('designMotion',true);
function applySettings(){
  root.dataset.motion=motion()?'on':'off';
  root.dataset.lighting=local('designLight',false)?'on':'off';
  const banner=document.querySelector('main [data-art]');
  if(banner)showArt(banner);
}
window.addEventListener('going:palette',()=>surface?.paint());
pixel.addEventListener('change',applySettings);
applySettings();

// Keep native editing shortcuts and modal focus traps intact.
document.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='k')return;
  if(document.querySelector('dialog[open]')||e.target.closest('input,textarea,select,[contenteditable]'))return;
  const trigger=document.querySelector('.explore');
  if(trigger){e.preventDefault();trigger.focus();trigger.click();}
});

// Compact, labeled shortcuts for the most frequently crossed sections.
export function mobileNav(route){
  const items=[
    ['Home','','M3 10L12 3l9 7v11h-6v-7H9v7H3Z'],
    ['NBA',sections.nba.home,'M12 2a10 10 0 1 0 .01 0M2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14'],
    ['NFL',sections.nfl.home,'M3 21Q1 1 21 3Q23 23 3 21ZM8 16l8-8M9 11l4 4M12 8l4 4'],
    ['Tonight','tonight.html','M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z'],
    ['My Plays','plays.html','M6 3h12v18l-6-4-6 4Z']
  ];
  return items.map(([label,path,d])=>{
    const active=route.path===path?'page':route.sport===label.toLowerCase()?'location':null;
    return `<a href="${href(path)}"${active?' aria-current="'+active+'"':''}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${d}"/></svg>${label}</a>`;
  }).join('');
}

export function directory(query='',sport=''){
  const lists=directoryLinks(sport);
  dialog('Explore GOING',`<div class="find-bar"><input type="search" aria-label="Find a tool or league" placeholder="Search tools, sports or a player…" autocomplete="off">
    <details><summary>Display</summary><div class="tools"><label><input type="checkbox" data-pref="designMotion" ${motion()?'checked':''} ${pixel.matches?'disabled':''}> Motion${pixel.matches?' (off in system settings)':''}</label>
    <label><input type="checkbox" data-pref="designLight" ${local('designLight',false)?'checked':''}> Illustrated headers</label></div></details></div>
    <p class="tiny" role="status" id="find-count"></p><div class="tools" id="find-player"></div><div class="directory">${lists}</div>`,true);
  const d=document.querySelector('#dialog'),input=d.querySelector('input[type=search]');
  d.scrollTop=0;
  for(const box of d.querySelectorAll('[data-pref]'))box.onchange=()=>{
    store(box.dataset.pref,box.checked);applySettings();
  };
  input.oninput=()=>{
    const words=input.value.toLowerCase().trim().split(/\s+/);
    let n=0;
    for(const a of d.querySelectorAll('[data-find]')){
      a.hidden=!words.every(w=>(' '+a.dataset.find).includes(' '+w)||w.length>3&&a.dataset.find.includes(w));
      if(!a.hidden)n++;
    }
    for(const group of d.querySelectorAll('.directory section'))group.hidden=!group.querySelector('a:not([hidden])');
    d.querySelector('#find-count').textContent=n?n+(n===1?' destination':' destinations'):'No page matches.';
    d.querySelector('#find-player').innerHTML=input.value.trim().length>2?['NBA','NFL'].map(s=>`<a class="pill" href="${href(s==='NBA'?'up/all-props.html':'long/player-props.html')}?find=${encodeURIComponent(input.value.trim())}">Find “${esc(input.value.trim())}” in ${s} player props</a>`).join(''):'';
  };
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();d.querySelector('[data-find]:not([hidden]),#find-player a')?.click();}
  };
  input.value=query;input.oninput();input.focus();
}

// Give only scrollable tables an extra tab stop. The native arrow keys scroll
// the focused region without changing the table's sort order or controls.
const tables=typeof ResizeObserver==='function'?new ResizeObserver(entries=>{
  for(const entry of entries){
    const wrap=entry.target.closest('.tablewrap');
    if(!wrap)continue;
    const wide=wrap.scrollWidth>wrap.clientWidth+1;
    if(wide||wrap.scrollHeight>wrap.clientHeight+1)wrap.tabIndex=0;
    else wrap.removeAttribute('tabindex');
    wrap.classList.toggle('wide-board',wide);
  }
}):null;

// Reuse one canvas across SPA route changes, including refreshes of an open page.
let stopSectionNav,drawer,priorScore,lastEvent;
const compact=matchMedia('(max-width:700px)');
const mainNode=document.querySelector('#main');
bindPins(mainNode);
connectCharts(mainNode);
mainNode.addEventListener('click',event=>{
  const action=event.target.closest('[data-act]')?.dataset.act;
  lastEvent=action;
  if(motion()&&/^(nbaJackpotBlock(Player|Leg)|tdJackpotBlock)$/.test(action)){
    const card=event.target.closest('li');
    if(!card){lastEvent=null;return;}
    const bounds=card.getBoundingClientRect();
    const ghost=document.createElement('div');
    ghost.className='leaving-card';ghost.inert=true;
    ghost.textContent=card.querySelector('strong')?.textContent||'';
    Object.assign(ghost.style,{top:bounds.top+'px',left:bounds.left+'px',width:bounds.width+'px',height:bounds.height+'px'});
    document.body.append(ghost);
    const anim=ghost.animate([{opacity:.9},{opacity:0,translate:'30px 0'}],{duration:210,easing:'ease-out'});
    anim.onfinish=anim.oncancel=()=>ghost.remove();
  }
  queueMicrotask(()=>{lastEvent=null;});
},true);

function openFilters(panel,trigger,scroll=0){
  const sheet=document.createElement('dialog');
  sheet.className='filter-sheet';
  sheet.setAttribute('aria-label','Filters');
  const done=document.createElement('button');
  done.type='button';done.className='pill primary';done.textContent='Done';
  const anchor=document.createComment('Filters');
  panel.before(anchor);
  sheet.append(panel,done);
  anchor.parentNode.append(sheet);
  const close=()=>{
    compact.removeEventListener('change',resize);
    if(drawer?.sheet===sheet)drawer=null;
    if(!sheet.isConnected)return;
    anchor.replaceWith(panel);sheet.remove();trigger.focus({preventScroll:true});
  };
  const resize=()=>{if(!compact.matches)sheet.close();};
  compact.addEventListener('change',resize);
  drawer={sheet,dispose:close};
  sheet.onclose=close;
  sheet.onclick=e=>{if(e.target===sheet||e.target.closest('[data-act=parlayGenerate]'))sheet.close();};
  done.onclick=()=>sheet.close();
  sheet.showModal();sheet.scrollTop=scroll;
}
function updateMotion(main,changed){
  const score=main.querySelector('[data-score]');
  const value=score?.parentElement.textContent;
  if(!changed&&priorScore&&value&&value!==priorScore&&motion()){
    score.parentElement.animate([{backgroundColor:'var(--accent-bg)',transform:'scale(1.05)'},{backgroundColor:'transparent',transform:'none'}],{duration:650});
  }
  priorScore=value;
  if(!motion())return;
  if(changed)document.querySelector('.brand-glyph')?.animate([
    {opacity:.35,translate:'-8px 4px'},{opacity:1,translate:'0 0'}
  ],{duration:410,easing:'ease-out'});
  const reveal=/^parlay(Generate|Regenerate|Swap)$/.test(lastEvent)?'.ticket-lines tbody tr':
    /Block(Player|Leg)?$/.test(lastEvent)?'.parlay-pool li,.jackpot-legs li':null;
  if(reveal)Array.from(main.querySelectorAll(reveal)).slice(0,10).forEach((row,i)=>{
    row.animate([{opacity:.4,translate:'-9px 0'},{opacity:1,translate:'0 0'}],{duration:270,delay:40*i,fill:'backwards',easing:'ease-out'});
  });
}

function sectionNav(main,sport,changed){
  const bar=main.querySelector('.draft-jumps');
  if(!bar)return;
  const targets=bar.classList.contains('tracker-nav')?null:{
    filters:main.querySelector('.draft-layout>.panel'),
    ticket:main.querySelector('.draft-layout>.panel:nth-child(2)'),
    main:main.querySelector('#'+sport+'-main-legs'),
    builder:main.querySelector('#'+sport+'-builder-legs'),
    history:main.querySelector(':scope>.panel:last-child')
  };
  const items=[];
  let preferred;
  for(const button of bar.querySelectorAll('button')){
    const key=button.dataset.v,target=targets?targets[key]:main.querySelector('#tracker-'+key);
    if(!target){button.hidden=true;continue;}
    target.tabIndex=-1;
    target.classList.add('draft-target');
    target.id||='draft-'+key;
    button.setAttribute('aria-controls',target.id);
    button.onclick=event=>{
      event.stopPropagation();
      if(key==='filters'&&compact.matches&&typeof HTMLDialogElement!=='undefined'&&HTMLDialogElement.prototype.showModal){
        openFilters(target,button);
        return;
      }
      preferred=target;
      if(key==='checks')target.querySelector('details').open=true;
      schedule();
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    };
    items.push({button,target});
    if(!targets||key!=='main'&&key!=='builder')continue;
    const pool=target.querySelector('.parlay-pool');
    const rows=Array.from(pool?.children||[]);
    button.dataset.count=String(rows.length);
    button.setAttribute('aria-label',button.textContent+', '+rows.length+' legs');
    if(!rows.length)continue;
    const find=document.createElement('div');
    find.className='leg-search';
    find.innerHTML=`<input type="search" data-pool="${key}" aria-label="Search ${button.textContent} legs" placeholder="Search legs" title="Player, team, stat or book" autocomplete="off"><span role="status"></span>`;
    pool.before(find);
    const input=find.firstChild;
    const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
    const index=rows.map((row,i)=>{
      row.value=i+1;
      return normalize(row.querySelector('.parlay-pool-row>div').textContent);
    });
    const params=new URLSearchParams(location.search);
    const follow=params.get('follow');
    const attr=params.get('kind')==='team'?'club':'athlete';
    input.oninput=()=>{
      const words=normalize(input.value).split(/\s+/);
      let count=0;
      rows.forEach((row,i)=>{
        row.hidden=follow&&input.value===follow
          ?row.querySelector('.parlay-pool-row').dataset[attr]!==follow
          :!words.every(w=>index[i].includes(w));
        if(!row.hidden)count++;
      });
      find.lastChild.textContent=count?count+' of '+rows.length:'No matches';
    };
    if(follow&&changed)input.value=follow;
    input.oninput();
  }
  let frame;
  const mark=()=>{
    frame=0;
    const line=bar.getBoundingClientRect().bottom+30;
    let active=items[0];
    for(const item of items){
      const top=item.target.getBoundingClientRect().top;
      if(top<=line&&(active.target!==preferred||active.target.getBoundingClientRect().top!==top))active=item;
    }
    if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2)active=items.at(-1);
    if(active){
      bar.style.setProperty('--left',active.button.offsetLeft+'px');
      bar.style.setProperty('--span',active.button.offsetWidth+'px');
    }
    for(const item of items){
      if(item===active)item.button.setAttribute('aria-current','location');
      else item.button.removeAttribute('aria-current');
    }
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(mark);};
  schedule();
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  return ()=>{
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll',schedule);
    window.removeEventListener('resize',schedule);
  };
}

// On narrow screens reuse the existing sort actions while the headers become field labels.
function recordSort(table,labels){
  const headings=[...table.querySelectorAll('thead .sort-heading')];
  if(!headings.length)return;
  const select=document.createElement('select');
  select.setAttribute('aria-label','Sort records');
  select.add(new Option('Sort by…',''));
  const active=headings.findIndex(button=>button.closest('th').hasAttribute('aria-sort'));
  for(const [i,button] of headings.entries()){
    select.add(new Option(labels[button.closest('th').cellIndex],String(i)));
  }
  if(active!==-1)select.value=String(active);
  const toggle=document.createElement('button');
  toggle.type='button';toggle.className='pill';toggle.disabled=active===-1;
  toggle.textContent=active===-1?'Order':headings[active].closest('th').ariaSort==='ascending'?'↑ Ascending':'↓ Descending';
  const controls=document.createElement('div');
  controls.className='record-sort';controls.append(select,toggle);
  table.closest('.tablewrap').before(controls);
  const sort=i=>{
    if(i==='')return;
    const index=[...document.querySelectorAll('.record-sort')].indexOf(controls);
    headings[i].click();
    document.querySelectorAll('.record-sort')[index]?.querySelector('select')?.focus({preventScroll:true});
  };
  select.options[0].disabled=true;
  select.onchange=()=>sort(select.value);
  toggle.onclick=()=>sort(select.value);
}

// Tabs for pages that share one menu entry (tabGroups in config.mjs).
function pageTabs(main,route){
  const group=tabsFor(route.path), title=main.querySelector(':scope>.masthead'), rows=[];
  const row=(cls,label,html)=>{const nav=document.createElement('nav');nav.className=cls;nav.setAttribute('aria-label',label);nav.innerHTML=html;rows.push(nav);};
  if(group&&!group.ownTabs)row('subnav page-tabs',group.label,group.paths.map(p=>{
    const r=routes.find(x=>x.path===p),on=p===route.path;
    return `<a href="${href(p)}" class="${on?'on':''}"${on?' aria-current="page"':''}>${r.title}</a>`;
  }).join(''));
  const near=relatedTo(route.path);
  if(near.length)row('related','Related pages','<span>See also</span>'+near.map(([t,p])=>`<a href="${href(p)}">${t}</a>`).join(''));
  if(title)title.after(...rows);else main.prepend(...rows);
}
// On phones a filter panel marked data-sheet opens as the same bottom sheet the parlay pages use.
function filterSheet(main){
  const panel=main.querySelector('[data-sheet]');
  if(!panel)return null;
  const n=Number(panel.dataset.sheet)||0,button=document.createElement('button');
  button.type='button';button.className='pill sheet-open';
  button.textContent='Filters'+(n?' ('+n+' changed)':'');
  button.onclick=()=>openFilters(panel,button);
  panel.before(button);
  return {panel,button};
}

// One minus sign, and one way to write a date and a game, everywhere. Many pages build their own text, so it is set here, once the page is drawn.
function minusSigns(main,sport){
  const walk=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
  for(let n;(n=walk.nextNode());){
    if(n.data.includes('@'))n.data=gameNames(n.data,sport);
    if(n.data.includes('-'))n.data=readableDate(n.data).replace(/(^|[\s(:/$])-(?=[\d.$])/g,'$1−');
  }
}
export function dressPage(main,route){
  minusSigns(main,route.sport);
  stopSectionNav?.();
  const changed=root.dataset.view!==route.id;
  const reopen=drawer&&!changed&&compact.matches&&lastEvent!=='parlayGenerate';
  const scroll=drawer?.sheet.scrollTop||0;
  drawer?.dispose();
  stopSectionNav=sectionNav(main,route.sport,changed);
  tables?.disconnect();
  if(tables)for(const wrap of main.querySelectorAll('.tablewrap:not([tabindex])')){
    tables.observe(wrap);
    if(wrap.firstElementChild)tables.observe(wrap.firstElementChild);
  }
  root.dataset.view=route.id;
  updateMotion(main,changed);
  for(const table of main.querySelectorAll('.ticket-lines,.record-list')){
    const labels=Array.from(table.tHead.rows[0].cells,c=>c.textContent.replace(/[▴▾]/g,'').trim());
    if(table.classList.contains('record-list'))recordSort(table,labels);
    for(const row of table.tBodies[0].rows){
      Array.from(row.cells).forEach((cell,i)=>{cell.dataset.label=labels[i];});
      if(table.matches('.hitter-records,.stat-records')&&row.cells.length>7){
        const action=row.insertCell();
        action.className='more-stats';
        const button=document.createElement('button');
        button.type='button';
        button.className='pill';
        const toggle=open=>{
          row.classList.toggle('stats-open',open);
          button.textContent=open?'Fewer stats':'All stats';
          button.setAttribute('aria-expanded',String(open));
        };
        button.onclick=e=>{e.stopPropagation();toggle(!row.classList.contains('stats-open'));};
        action.append(button);
        toggle(!!table.tHead.querySelector('th:nth-child(n+6)[aria-sort]'));
      }
    }
  }
  let h=main.querySelector(':scope > h1');
  let banner=main.querySelector('.going-intro,.going-ladder-hero,.christmas-hero,.matchhero');
  if(!h&&!banner&&!main.querySelector('h1')&&!main.querySelector('[data-act="retry"]')){
    h=document.createElement('h1');h.textContent=route.title;main.prepend(h);
  }
  if(h){
    banner=document.createElement('div');
    banner.className='masthead';
    const label=document.createElement('div');
    label.className='edition-label';
    label.textContent=[sections[route.sport]?.name||'GOING',route.group].filter(Boolean).join('   /   ');
    h.before(banner);
    banner.append(label,h);
  }
  pageTabs(main,route);
  const sheet=filterSheet(main);
  if(reopen&&sheet)openFilters(sheet.panel,sheet.button,scroll);
  const filter=main.querySelector('.draft-jumps [data-v=filters]');
  if(reopen&&filter&&filter.hasAttribute('aria-controls'))openFilters(document.getElementById(filter.getAttribute('aria-controls')),filter,scroll);
  personalize(main,route,changed);
  if(!banner)return;
  if(changed&&new URLSearchParams(location.search).has('follow')){
    const field=main.querySelector('.draft-target:has(.parlay-pool li:not([hidden])) .leg-search input')||main.querySelector('.leg-search input');
    if(field)requestAnimationFrame(()=>field.scrollIntoView({block:'center'}));
  }
  const sport=route.id.includes('ladder')?'ladder':route.sport;
  banner.dataset.art=sport;
  // Only on navigation. Silent refreshes and filter changes must stay still.
  if(changed&&motion()&&banner.animate){
    const ease='cubic-bezier(.18,.78,.22,1)';
    const title=banner.querySelector('h1');
    title?.animate([{opacity:.55,translate:'-10px 0'},{opacity:1,translate:'0 0'}],
      {duration:360,easing:ease});
    const cards=main.querySelectorAll('.match-print,.home-actions a,:scope > .panel,.draft-layout > .panel,.tracker-summary');
    for(const [i,card] of Array.from(cards).slice(0,5).entries()){
      card.animate([{opacity:.68,translate:'0 12px'},{opacity:1,translate:'0 0'}],
        {duration:380,delay:i*45,fill:'backwards',easing:ease});
    }
  }
  if(banner.classList.contains('desk'))drawing.remove();else showArt(banner);
}
function showArt(banner){
  if(root.dataset.lighting!=='on'){drawing.remove();return;}
  banner.append(drawing);
  if(surface)surface.mount(banner.dataset.art);
  else if(!requested){
    requested=import('./game-art.mjs').then(module=>{
      surface=module.createArt(drawing,root);
      if(drawing.isConnected)surface.mount(drawing.parentElement.dataset.art);
    }).catch(()=>{}); // CSS artwork remains available offline or without graphics support.
  }
}
