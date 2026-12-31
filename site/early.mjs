// Starts a page's biggest downloads while its code is still loading. The build lists them in #early-files; readJson picks each one up once.
const list=JSON.parse(document.getElementById('early-files')?.textContent||'[]'), base=document.querySelector('base')?.getAttribute('href')||'/';
if(!globalThis.goingEarly)globalThis.goingEarly=new Map(list.map(file=>{
  const url=base+'data/'+file, answer=fetch(url,{cache:'no-cache'});
  answer.catch(()=>{});   // a failed one is asked for again in the usual way
  return [url,{answer,at:Date.now()}];
}));
