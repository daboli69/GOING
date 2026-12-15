// Source Tracker: grade outside picks (handicappers, model accounts) on results, on closing line value and, where the
// source states a probability, on calibration. Picks come from a Google Sheet published as CSV (scripts/source-tracker.mjs).
// NBA player props (Points, Rebounds, Assists, Threes) are graded automatically from the GOING UP leg tracker:
// the stat from ESPN finals and DraftKings' last pregame price on both sides of the same line as the close.
// Other markets use the result and closing prices typed into the sheet.
import {americanToProb,americanProfit,noVig} from './fair-price.mjs';

export const SHEET_COLUMNS=['date','posted','source','sport','market','event','player','side','line','price','book',
  'probability','units','result','close_price','close_opp_price','notes'];

// RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes.
export function parseCsv(text){
  const rows=[];let row=[],field='',q=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else q=false;}else field+=c;continue;}
    if(c==='"')q=true;else if(c===',')row.push(field),field='';
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}
    else field+=c;
  }
  if(field!==''||row.length){row.push(field);rows.push(row);}
  return rows.filter(r=>r.some(x=>x.trim()!==''));
}

const norm=s=>String(s??'').normalize('NFKD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+(jr|sr|ii|iii|iv)$/,'').trim();
const num=v=>{const s=String(v??'').trim().replace('%','');return s===''||!Number.isFinite(+s)?null:+s;};
const price=v=>{const s=String(v??'').trim().replace('−','-');return /^[+-]?\d{3,}$/.test(s)&&Math.abs(+s)>=100?(+s>0&&!s.startsWith('+')?'+'+s:s):null;};
const nbaProp={points:'Points',pts:'Points',rebounds:'Rebounds',reb:'Rebounds',assists:'Assists',ast:'Assists',threes:'Threes',
  '3pm':'Threes','3pt':'Threes','threes made':'Threes','three pointers':'Threes'};

// Sheet rows -> picks. Header names are matched case-insensitively; unknown columns are ignored.
export function picksFromCsv(text){
  const [head,...rows]=parseCsv(text);
  if(!head)return [];
  const ix=Object.fromEntries(head.map((h,i)=>[h.trim().toLowerCase().replace(/\s+/g,'_'),i]));
  const get=(r,k)=>ix[k]==null?'':String(r[ix[k]]??'').trim();
  return rows.map((r,i)=>{
    const sport=get(r,'sport').toUpperCase(), market=get(r,'market');
    const stat=sport==='NBA'?nbaProp[market.toLowerCase()]??null:null;
    const prob=num(get(r,'probability'));
    return {row:i+2,date:get(r,'date'),posted:get(r,'posted')||null,source:get(r,'source').replace(/^@/,'')||'Unknown',sport:sport||'Other',
      market:stat||market||'Other',event:get(r,'event'),player:get(r,'player'),side:get(r,'side'),line:num(get(r,'line')),
      price:price(get(r,'price')),book:get(r,'book'),probability:prob==null?null:prob>1?prob/100:prob,
      units:num(get(r,'units'))??1,result:get(r,'result').toUpperCase().slice(0,1)||null,
      close:{price:price(get(r,'close_price')),opp:price(get(r,'close_opp_price'))},notes:get(r,'notes'),nbaStat:stat};
  }).filter(p=>/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&p.price);
}

// Leg tracker records -> lookup for NBA props: final stat by (date, player, stat), closing price by line and side.
export function nbaLegIndex(records){
  const values=new Map(),close=new Map();
  for(const r of records||[]){
    if(!r?.date||!r.name||!r.stat)continue;
    const who=r.date+'|'+norm(r.name)+'|'+r.stat;
    if(Number.isFinite(r.value))values.set(who,r.value);
    if(r.provider!=='DraftKings'||r.alternate)continue;
    const tip=Date.parse(r.tip)/60000, last=(r.path||[]).filter(([t])=>!(t>tip)).at(-1)?.[1]??r.price;
    close.set(who+'|'+r.line+'|'+r.side,last);
  }
  return {values,close};
}

// One pick -> its grade. result: W, L or P (push) or null; clv: expected profit per unit at the taken price if the
// closing no-vig chance were the truth (the standard closing line value measure).
export function gradePick(p,legs){
  const profit=americanProfit(p.price), implied=americanToProb(p.price);
  let result=['W','L','P'].includes(p.result)?p.result:null, actual=null, closeFair=null, closeSource=null;
  const side=p.side.toLowerCase().startsWith('o')?'Over':p.side.toLowerCase().startsWith('u')?'Under':null;
  if(p.sport==='NBA'&&p.nbaStat&&legs&&side&&p.line!=null){
    const who=p.date+'|'+norm(p.player)+'|'+p.nbaStat;
    actual=legs.values.get(who)??null;
    if(!result&&actual!=null)result=actual===p.line?'P':(actual>p.line)===(side==='Over')?'W':'L';
    const mine=legs.close.get(who+'|'+p.line+'|'+side), other=legs.close.get(who+'|'+p.line+'|'+(side==='Over'?'Under':'Over'));
    const m=mine&&other?noVig(mine,other):null;
    if(m){closeFair=m.over;closeSource='DraftKings close, same line';}
  }
  if(closeFair==null&&p.close.price&&p.close.opp){const m=noVig(p.close.price,p.close.opp);closeFair=m.over;closeSource='Sheet close';}
  const pnl=result==='W'?profit*p.units:result==='L'?-p.units:result==='P'?0:null;
  return {...p,implied,result,actual,pnl,closeFair,closeSource,clv:closeFair==null?null:closeFair*(1+profit)-1};
}

const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
// Resample whole dates so picks on the same slate move together.
function dateBootstrap(rows,stat,draws=1000,seed=20261215){
  const dates=[...new Set(rows.map(r=>r.date))];
  if(dates.length<3)return null;
  const by=new Map(dates.map(d=>[d,rows.filter(r=>r.date===d)]));
  let s=seed>>>0;const rand=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
  const out=[];
  for(let b=0;b<draws;b++){const pick=[];for(let i=0;i<dates.length;i++)pick.push(...by.get(dates[Math.floor(rand()*dates.length)]));const v=stat(pick);if(v!=null)out.push(v);}
  out.sort((a,b)=>a-b);
  return out.length?[out[Math.floor(.025*out.length)],out[Math.floor(.975*out.length)]]:null;
}

// Summary for a group of graded picks.
export function summarize(rows){
  const settled=rows.filter(r=>r.result), decided=settled.filter(r=>r.result!=='P');
  const staked=settled.reduce((s,r)=>s+(r.result==='P'?0:r.units),0), pnl=settled.reduce((s,r)=>s+r.pnl,0);
  const withClv=rows.filter(r=>r.clv!=null), withProb=decided.filter(r=>r.probability!=null);
  const roi=xs=>{const st=xs.filter(r=>r.result&&r.result!=='P');const u=st.reduce((s,r)=>s+r.units,0);return u?st.reduce((s,r)=>s+r.pnl,0)/u:null;};
  return {picks:rows.length,settled:settled.length,
    record:{W:settled.filter(r=>r.result==='W').length,L:settled.filter(r=>r.result==='L').length,P:settled.filter(r=>r.result==='P').length},
    units:pnl,roi:staked?pnl/staked:null,roiInterval:dateBootstrap(settled,roi),
    winRate:decided.length?decided.filter(r=>r.result==='W').length/decided.length:null,
    expectedWinRate:decided.length?mean(decided.map(r=>r.implied)):null,
    clvPicks:withClv.length,clv:mean(withClv.map(r=>r.clv)),clvInterval:dateBootstrap(withClv,xs=>mean(xs.map(r=>r.clv))),
    beatClose:withClv.length?withClv.filter(r=>r.clv>0).length/withClv.length:null,
    brier:withProb.length?mean(withProb.map(r=>(r.probability-(r.result==='W'?1:0))**2)):null,
    brierAtPrice:withProb.length?mean(withProb.map(r=>(r.implied-(r.result==='W'?1:0))**2)):null,
    statedVsHit:withProb.length?{stated:mean(withProb.map(r=>r.probability)),hit:withProb.filter(r=>r.result==='W').length/withProb.length,n:withProb.length}:null};
}

const band=p=>{const a=americanToProb(p);return a==null?'—':a>=.6?'Favorite (60%+)':a>=.5?'Short (50 to 60%)':a>=.4?'Plus (40 to 50%)':'Long (under 40%)';};
export const splitBy={Sport:r=>r.sport,Market:r=>r.sport+' · '+r.market,Side:r=>/^o/i.test(r.side)?'Over':/^u/i.test(r.side)?'Under':'Other sides',Price:r=>band(r.price),Book:r=>r.book||'—'};

// A pattern is recorded before it is judged: it counts only picks dated after the day it was registered.
// patterns: [{id, registered:'YYYY-MM-DD', source, filter:{sport?, market?, side?}, claim:'follow'|'fade'}]
export function evaluatePattern(pattern,graded){
  const f=pattern.filter||{};
  const match=r=>(!pattern.source||r.source.toLowerCase()===pattern.source.toLowerCase())&&(!f.sport||r.sport===f.sport)&&
    (!f.market||r.market===f.market)&&(!f.side||(/^o/i.test(r.side)?'Over':/^u/i.test(r.side)?'Under':r.side)===f.side);
  const before=graded.filter(r=>match(r)&&r.date<=pattern.registered), after=graded.filter(r=>match(r)&&r.date>pattern.registered);
  const s=summarize(after), good=pattern.claim==='fade'?-1:1;
  const iv=s.clvInterval, confirmed=iv&&s.clvPicks>=100?(good>0?iv[0]>0:iv[1]<0):false;
  return {...pattern,evidenceBefore:summarize(before),after:s,
    status:s.clvPicks<100?'Collecting (needs 100 picks with a close after registration)':confirmed?'Confirmed on later picks':'Not confirmed'};
}

export function sourceReport(picks,legRecords,patterns=[]){
  const legs=nbaLegIndex(legRecords), graded=picks.map(p=>gradePick(p,legs));
  const sources=[...new Set(graded.map(r=>r.source))].sort();
  return {generated:new Date().toISOString(),picks:graded.length,
    sources:sources.map(name=>{const rows=graded.filter(r=>r.source===name);
      return {name,summary:summarize(rows),splits:Object.fromEntries(Object.entries(splitBy).map(([k,fn])=>{
        const groups=new Map();for(const r of rows){const g=fn(r);groups.set(g,[...(groups.get(g)||[]),r]);}
        return [k,[...groups].map(([g,xs])=>({group:g,...summarize(xs)})).sort((a,b)=>b.picks-a.picks)];}))};}),
    patterns:patterns.map(p=>evaluatePattern(p,graded)),
    recent:graded.slice().sort((a,b)=>b.date.localeCompare(a.date)||a.row-b.row).slice(0,200)};
}
