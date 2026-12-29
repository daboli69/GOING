// "Your slip": bets picked with the + beside a price, kept in this browser, opened together at Fanatics or DraftKings, and saved to My Plays.
import {$,btn,dialog,esc,gameName,local,store,toast,tools} from './ui.mjs';
import {setPicked,ticketOf} from './bet-slip.mjs';

const KEY='slip', most=12;
const key=x=>JSON.stringify(x.q);
const DAY=864e5, dead=(x,now=Date.now())=>x.start?Date.parse(x.start)<now:x.q.d&&Date.parse(x.q.d+'T12:00:00Z')<now-DAY;
export const slipLegs=(now=Date.now())=>local(KEY,[]).filter(x=>x?.q&&!dead(x,now));
export const onSlip=q=>{const k=JSON.stringify(q);return slipLegs().some(x=>key(x)===k);};
setPicked(onSlip);
export function toggleLeg(leg){
  const list=slipLegs(), i=list.findIndex(x=>key(x)===key(leg));
  if(i>=0)list.splice(i,1);
  else if(list.length>=most){toast('Your slip holds up to '+most+' bets.');return false;}
  else list.push(leg);
  store(KEY,list);drawBar();mark();return i<0;
}
// A saved play in the shape My Plays keeps. `slip` holds the question to the live prices, and the player and game My Plays grades it by.
const shown={'Passing yards':'Passing','Rushing yards':'Rushing','Receiving yards':'Receiving','Rush attempts':'Rush Attempts','Pass attempts':'Pass Attempts'};
export function playOf(x,price=null,book=null,date=null){
  const {m,s,d,g}=x.q, market=shown[m]??m;
  return {id:'slip:'+x.player,title:x.player+' · '+market,market,sport:s,date:d??date,game:g??null,team:x.team??null,side:x.side,line:x.line,odds:price,provider:book,slip:{q:x.q,player:x.player,a:x.a??null,h:x.h??null}};
}
function mark(){for(const b of document.querySelectorAll('[data-add]')){const on=onSlip(JSON.parse(b.dataset.add).q);b.classList.toggle('on',on);b.textContent=on?'✓':'+';b.setAttribute('aria-pressed',on);}}
export function drawBar(){
  const n=slipLegs().length;let bar=$('#slip-bar');
  document.documentElement.toggleAttribute('data-slip',n>0);
  if(!n){bar?.remove();return;}
  if(!bar){bar=document.createElement('button');bar.id='slip-bar';bar.type='button';bar.dataset.act='slipOpen';document.body.append(bar);}
  bar.innerHTML=`<b>${n}</b> bet${n===1?'':'s'} on your slip <span aria-hidden="true">Open ↑</span>`;
}
export function openSlip(){
  const list=slipLegs();
  if(!list.length){$('#dialog').close();return;}
  dialog('Your slip',`<ol class="slip-legs">${list.map(x=>`<li><span>${esc(x.label)}${x.q.g?` <small class="muted">${esc(gameName(x.q.g,x.q.s))}</small>`:''}</span>${btn('Remove','slipRemove',key(x),'outline')}</li>`).join('')}</ol>`+
    ticketOf(list.map(x=>({q:x.q,label:x.label})),{name:list.length===1?'bet':'parlay'})+
    (new Set(list.map(x=>x.q.g||x.q.d)).size<list.length?'<p class="tiny">Two or more of these may be in one game. The book sets its own price for those.</p>':'')+
    '<p class="tiny">Each added leg multiplies the sportsbook’s margin, so a parlay costs more on average than the same bets one at a time.</p>'+
    tools(btn('I placed these: save to My Plays','slipSave','','primary')+btn('Clear slip','slipClear','','outline')));
}
export function slipAction(act,v,save){
  if(act==='slipOpen')openSlip();
  else if(act==='slipRemove'){const x=slipLegs().find(y=>key(y)===v);if(x)toggleLeg(x);openSlip();}
  else if(act==='slipClear'){store(KEY,[]);drawBar();mark();$('#dialog').close();}
  else if(act==='slipSave'){const n=save(slipLegs());store(KEY,[]);drawBar();mark();$('#dialog').close();toast(n?n+(n===1?' bet':' bets')+' saved to My Plays':'These are already in My Plays');}
  else return false;
  return true;
}
// Once someone comes back from the sportsbook, offer to save the bet they opened.
export function watchPlaced(save){
  let opened=null;
  document.addEventListener('click',e=>{
    const a=e.target.closest?.('a.bet-chip'), add=a?.parentElement?.querySelector?.('[data-add]');
    if(add)opened={leg:JSON.parse(add.dataset.add),price:Number(a.dataset.price)||null,book:a.dataset.book,left:false};
  });
  document.addEventListener('visibilitychange',()=>{
    if(!opened)return;
    if(document.hidden){opened.left=true;return;}
    if(!opened.left)return;
    const x=opened;opened=null;
    toast('Did you place '+x.leg.label+'?',{label:'Save to My Plays',run:()=>toast(save([x.leg],x.price,x.book)?'Saved to My Plays':'Already in My Plays')});
  });
}
