import {readFileSync,writeFileSync} from 'node:fs';
const A=process.env.AUDIT_DIR||'audit/';
const ser={nba:{Points:'KXNBAPTS',Rebounds:'KXNBAREB',Assists:'KXNBAAST',Threes:'KXNBA3PT'},nhl:{'Anytime Goals':'KXNHLGOAL',Points:'KXNHLPTS',Saves:'KXNHLSAVE'}};
const norm=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z]/g,'').replace(/(jr|sr|ii|iii|iv)$/,'');
const mon={JAN:'01',FEB:'02',MAR:'03',APR:'04',MAY:'05',JUN:'06',JUL:'07',AUG:'08',SEP:'09',OCT:'10',NOV:'11',DEC:'12'};
const idx=new Map();
for(const s of Object.values(ser).flatMap(o=>Object.values(o))){
  for(const m of JSON.parse(readFileSync('raw/markets-'+s+'.json'))){
    const d=m.e.split('-')[1];const date='20'+d.slice(0,2)+'-'+mon[d.slice(2,5)]+'-'+d.slice(5,7);
    const name=norm(m.sub.split(':')[0]);
    idx.set([s,date,name,m.strike].join('|'),{...m,series:s,date});
  }
}
const picks=[];for(const f of ['picks-2026-11.json','picks-2026-12.json']){const j=JSON.parse(readFileSync(A+f));picks.push(...(j.picks||j));}
const K=picks.filter(p=>p.provider==='Kalshi'&&ser[p.sport]?.[p.market]&&p.kind==='prop');
let hit=0;const out=[];
for(const p of K){
  const s=ser[p.sport][p.market];
  // Kalshi "N+" markets: Over line L means strike L. Under = No side of the same market.
  const m=idx.get([s,p.date,norm(p.player),p.line].join('|'));
  if(m){hit++;out.push({k:p.k,sport:p.sport,market:p.market,series:s,ticker:m.t,event:m.e,side:p.side,line:p.line,odds:p.odds,at:p.at,start:p.start,date:p.date,game:p.game,player:p.player,id:p.id,team:p.team,result:p.result,value:p.value,first:p.first||null,proj:p.proj??null,avg:p.avg??null,prob:Object.values(p.tools||{}).map(t=>t?.prob).find(x=>x>0&&x<1)??null,res:m.res,mopen:m.open,vol:m.vol});}
}
console.log('kalshi prop picks',K.length,'matched',hit);
const by={};for(const o of out)by[o.sport+' '+o.market]=(by[o.sport+' '+o.market]||0)+1;console.log(by,'distinct tickers',new Set(out.map(o=>o.ticker)).size);
writeFileSync('raw/picks-mapped.json',JSON.stringify(out));
