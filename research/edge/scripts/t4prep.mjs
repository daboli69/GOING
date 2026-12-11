import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const A=process.env.AUDIT_DIR||'audit/';
const ser={Points:'KXNBAPTS',Rebounds:'KXNBAREB',Assists:'KXNBAAST',Threes:'KXNBA3PT'};
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'').replace(/(jr|sr|ii|iii|iv)$/,'');
const mon={NOV:'11',DEC:'12',OCT:'10'};
const idx=new Map();
for(const s of Object.values(ser))for(const m of JSON.parse(readFileSync('raw/markets-'+s+'.json'))){
  const d=m.e.split('-')[1];idx.set([s,'20'+d.slice(0,2)+'-'+mon[d.slice(2,5)]+'-'+d.slice(5,7),norm(m.sub.split(':')[0]),m.strike].join('|'),m);
}
const L=[];for(const f of readdirSync(A).filter(f=>/^parlay-legs-2026/.test(f)))for(const l of Object.values(JSON.parse(readFileSync(A+f))))if(l.provider==='DraftKings'&&ser[l.stat])L.push(l);
const pairs=new Map();
for(const l of L){const k=[l.date,l.player,l.stat,l.line].join('|');const p=pairs.get(k)||{};p[l.side]=l;pairs.set(k,p);}
const out=[];
for(const [k,p] of pairs){
  if(!p.Over||!p.Under)continue;
  const dt=Math.abs(Date.parse(p.Over.capturedAt)-Date.parse(p.Under.capturedAt));
  if(dt>5*60e3)continue;
  const m=idx.get([ser[p.Over.stat],p.Over.date,norm(p.Over.name),p.Over.line].join('|'));
  if(!m)continue;
  out.push({ticker:m.t,res:m.result??m.res,start:p.Over.tip.replace('Z',':00Z'),game:p.Over.game,stat:p.Over.stat,line:p.Over.line,
    over:p.Over.price,under:p.Under.price,at:p.Over.capturedAt,
    firstOver:p.Over.firstOdds,firstUnder:p.Under.firstOdds,firstAt:p.Over.firstSeen,firstAtU:p.Under.firstSeen});
}
console.log('dk two-sided pairs',[...pairs.values()].filter(p=>p.Over&&p.Under).length,'with kalshi market',out.length);
writeFileSync('raw/t4-pairs.json',JSON.stringify(out));
const have=JSON.parse(readFileSync('raw/candles-picks.json'));
const need=[...new Map(out.filter(o=>!have[o.ticker]).map(o=>[o.ticker,o.start])).entries()].map(([ticker,start])=>({ticker,start}));
writeFileSync('raw/list-t4.json',JSON.stringify(need));console.log('candles needed',need.length);
