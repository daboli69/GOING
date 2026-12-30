// Bet Calculators: what a promo, a hedge or a half point is worth. The math is in the pure functions; the page below only shows it.
import {american,implied} from './math.mjs';
import {americanNumber,kalshiOrderFee} from './track-core.mjs';
import {box,current as S,empty,esc,grid,metric,select,table,toggles,tools} from './ui.mjs';

// American odds as typed: -110, +150, 150. Null for anything that is not a price.
export function readOdds(text){
  const n=americanNumber(text);
  return Number.isInteger(n)&&Math.abs(n)<1e6?n:null;
}
export const readNumber=(text,{min=0,max=1e7}={})=>{
  const t=String(text??'').replace(/[$,%\s]/g,''), n=t===''?NaN:Number(t);
  return Number.isFinite(n)&&n>=min&&n<=max?n:null;
};
const dec=a=>1/implied(a);
// The fair chance of the first side from both prices, margin removed evenly.
export const fairOf=(a,b)=>implied(a)/(implied(a)+implied(b));
export const marginOf=(a,b)=>implied(a)+implied(b)-1;

// A profit boost raises the winnings, not the stake. cap: the most extra winnings the promo pays.
export function profitBoost({price,boost,stake,fair=null,cap=null}){
  const winnings=stake*(dec(price)-1), extra=Math.min(winnings*boost/100,cap??Infinity), pays=1+(winnings+extra)/stake;
  return {winnings:winnings+extra,extra,odds:1/pays,need:1/pays,plainNeed:implied(price),value:fair==null?null:stake*(fair*pays-1),plain:fair==null?null:stake*(fair*dec(price)-1)};
}
// A bonus bet (or FanCash) pays the winnings without the stake. Cash on the other side makes both results pay the same.
export function bonusBet({amount,price,other}){
  const wins=amount*(dec(price)-1), hedge=wins/dec(other), keeps=wins-hedge;
  return {wins,hedge,keeps,share:keeps/amount,value:fairOf(price,other)*wins};
}
// A ticket that pays `pays` if its last leg wins. price: the other side of that leg now.
export function hedgeBet({pays,stake,price,own=null}){
  const d=dec(price), even=pays/d, cover=stake/(d-1), fair=own==null?null:fairOf(own,price);
  return {even,evenProfit:pays-even-stake,cover,coverWin:pays-cover-stake,fair,ride:fair==null?null:fair*pays-stake};
}
// Half points. margins: how often the favorite won by exactly that many when the closing line was within 1.5 points of it (3,258 games,
// 2015 to December 26, 2026). totals: how often a game lands on one exact total near its line.
export const nflMargins={1:.017,2:.028,3:.097,4:.030,5:.030,6:.044,7:.066,8:.037,9:.008,10:.034}, nflTotal=.030;
// The price at which the better line is worth the same as the old one. kind 'win': a push becomes a win (-3 to -2.5, +3 to +3.5).
// kind 'push': a loss becomes a push (-3.5 to -3, +2.5 to +3).
export function halfPoint({price,lands,kind}){
  const d=dec(price), better=kind==='win'?1/((1-lands)/d+lands):(1-lands)*d;
  return better>1?{odds:1/better,better}:null;
}
export function parlayOdds(prices,margin=0){
  const pays=prices.reduce((a,p)=>a*dec(p),1), chance=prices.reduce((a,p)=>a*implied(p)/(1+margin/100),1);
  return {pays,need:1/pays,chance,returns:pays*chance};
}
// A bonus that has to be bet several times before it can be withdrawn.
export const depositBonus=({bonus,times,cost})=>({bet:bonus*times,lost:bonus*times*cost/100,value:bonus-bonus*times*cost/100});
// One side at each of two books, split so both results pay the same.
export function twoBooks({a,b,stake}){
  const sum=implied(a)+implied(b), first=stake*implied(a)/sum;
  return {sum,first,second:stake-first,pays:stake/sum,profit:stake/sum-stake,share:1/sum-1};
}
// Kalshi: what a contract costs with the standard taker fee, on the same 100-contract order the records use.
export function contract(cents){
  const p=cents/100, fee=kalshiOrderFee(p);
  return {fee,cost:p+fee,odds:p,oddsWithFee:p+fee};
}

export const CALCS=['Profit Boost','Bonus Bet','Hedge','NFL Half Points','Fair Odds','Parlay','Deposit Bonus','Two Books','Kalshi Price'];
const money=x=>(x<0?'−':'')+'$'+Math.abs(x).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const signedMoney=x=>(x>=0?'+':'')+money(x), pct=(x,n=1)=>(100*x).toFixed(n)+'%';
const field=(label,k,hint='')=>`<label class="field calc-field"><span>${esc(label)}</span><input type="text" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" data-field="${k}" value="${esc(S.f[k]??'')}" placeholder="${esc(hint)}"></label>`;
const inputs=(...list)=>`<div class="calc-fields">${list.join('')}</div>`;
const typed=p=>(p<0?'−':'+')+Math.abs(p);
const wrong=text=>`<p role="status" class="subtle">${esc(text)}</p>`;
const oddsHint='Enter odds like -110 or +150, and the other boxes as plain numbers.';
const note=t=>`<p class="tiny">${esc(t)}</p>`;

const pages={
  'Profit Boost'(f){
    const price=readOdds(f.pbPrice), other=readOdds(f.pbOther), boost=readNumber(f.pbBoost,{min:1,max:1000}), stake=readNumber(f.pbStake,{min:.01}), cap=readNumber(f.pbCap,{min:.01});
    const form=inputs(field('Odds','pbPrice','+300'),field('Other side’s odds (optional)','pbOther','-400'),field('Boost %','pbBoost','50'),field('Stake $','pbStake','25'),field('Most extra winnings $ (optional)','pbCap','from the promo’s rules'));
    if(price==null||boost==null||stake==null)return form+wrong(oddsHint);
    const fair=other==null?null:fairOf(price,other), r=profitBoost({price,boost,stake,fair,cap});
    const rows=[-200,-110,100,200,300,500,1000].map(p=>[typed(p),american(profitBoost({price:p,boost,stake,cap}).odds),money(profitBoost({price:p,boost,stake,cap}).extra)]);
    return form+grid(3,[metric('Boosted Odds',american(r.odds),'pays '+money(r.winnings)+' on top of your '+money(stake)),
      metric('Has to Win',pct(r.need),'without the boost: '+pct(r.plainNeed)),
      metric('Worth on Average',r.value==null?'—':signedMoney(r.value),r.value==null?'add the other side’s odds':'fair chance '+pct(fair)+' · without the boost '+signedMoney(r.plain))])+
      `<h3>The Same Boost at Other Odds</h3>`+table(['Odds','Boosted','Extra Winnings'],rows,{cls:'compact'})+
      note('A boost adds more on longer odds, but a longer bet also carries more of the sportsbook’s margin. Pick a bet you would call fair first, then use the boost on the longest one the rules allow. Boosts that only work on same-game parlays start from a worse price.');
  },
  'Bonus Bet'(f){
    const amount=readNumber(f.bbAmount,{min:.01}), price=readOdds(f.bbPrice), other=readOdds(f.bbOther);
    const form=inputs(field('Bonus bet or FanCash $','bbAmount','50'),field('Odds you bet it on','bbPrice','+400'),field('Other side at another book','bbOther','-500'));
    if(amount==null||price==null||other==null)return form+wrong(oddsHint);
    const r=bonusBet({amount,price,other});
    const rows=[-200,-110,100,200,300,500,1000].map(p=>{const q=implied(p)/1.025, o=1.05-implied(p), k=o>0&&o<1?(1/implied(p)-1)*(1-o):null;return [typed(p),k==null?'—':pct(k,0),pct(q*(1/implied(p)-1),0)];});
    return form+grid(3,[metric('Cash on the Other Side',money(r.hedge),'at '+american(implied(other))),metric('You Keep',money(r.keeps),pct(r.share,0)+' of the bonus, whichever side wins'),
      metric('Without a Hedge',money(r.value),'worth on average: it pays '+money(r.wins)+' or nothing')])+
      `<h3>How Much of a Bonus Bet You Keep</h3>`+table(['Odds','With a Hedge','On Average Without One'],rows,{cls:'compact'})+
      note('The table assumes a normal 5% margin between the two sides. The stake is not returned on a bonus bet, so short odds waste most of it. From about +200 to +500 is a good range with a hedge. Longer odds are worth more on average without one, but they rarely hit. Check the offer’s rules for shortest odds and for bets on both sides.');
  },
  Hedge(f){
    const pays=readNumber(f.hgPays,{min:.01}), stake=readNumber(f.hgStake), price=readOdds(f.hgOther), own=readOdds(f.hgOwn);
    const form=inputs(field('Ticket pays in total $','hgPays','260'),field('You staked $ (0 for a bonus bet)','hgStake','20'),field('Odds against your last leg','hgOther','-110'),field('Odds on your last leg now (optional)','hgOwn','-110'));
    if(pays==null||stake==null||price==null)return form+wrong(oddsHint);
    const r=hedgeBet({pays,stake,price,own});
    if(pays<=stake)return form+wrong('The ticket has to pay more than you staked.');
    return form+table(['Choice','Bet the Other Way','Your Leg Wins','Your Leg Loses'],[
      ['Lock in the same result',money(r.even),signedMoney(r.evenProfit),signedMoney(r.evenProfit)],
      ...(stake?[['Only protect your stake',money(r.cover),signedMoney(r.coverWin),signedMoney(0)]]:[]),
      ['No hedge','$0.00',signedMoney(pays-stake),signedMoney(-stake)]],{cls:'compact'})+
      (r.evenProfit<0?wrong('At these odds an even hedge loses money either way.'):'')+
      (r.ride==null?note('Add the odds on your last leg now to see what hedging costs on average.'):`<p class="subtle">${esc(`Your last leg has about a ${pct(r.fair,0)} fair chance. Letting it ride is worth ${signedMoney(r.ride)} on average and an even hedge locks in ${signedMoney(r.evenProfit)}, so the hedge costs about ${money(Math.max(0,r.ride-r.evenProfit))}.`)}</p>`)+
      note('Hedging gives up a little on average for a sure result. It makes sense when the payout matters to you, or when news has hurt your last leg. All results include what you staked.');
  },
  'NFL Half Points'(f){
    const price=readOdds(f.hpPrice), offer=readOdds(f.hpOffer), n=f.hpNumber, lands=n==='Total'?nflTotal:nflMargins[n], kind=/^Push/.test(f.hpKind)?'win':'push';
    const form=inputs(select('Number','hpNumber',[...Object.keys(nflMargins),'Total'].map(k=>[k,k==='Total'?'Any total':k])),select('What the half point does','hpKind',['Push to win','Loss to push']),
      field('Odds at the old line','hpPrice','-110'),field('Odds at the better line','hpOffer','-130'));
    if(price==null)return form+wrong(oddsHint);
    const r=halfPoint({price,lands,kind}), k=Number(n);
    const example=n==='Total'?(kind==='win'?'Over 45 to Over 44.5':'Over 45.5 to Over 45'):kind==='win'?`−${k} to −${k-.5}, or +${k} to +${k+.5}`:`−${k+.5} to −${k}, or +${k-.5} to +${k}`;
    const need=r?1/r.better:null, ok=offer!=null&&r&&implied(offer)<=need+1e-9;
    const cents=x=>{const v=halfPoint({price,lands:x,kind});return v?american(v.odds):'—';};
    return form+grid(3,[metric('The Move',example,'at '+american(implied(price))),metric('Fair Price',r?american(r.odds):'—','pay this or better for the half point'),
      metric('Worth It?',offer==null||!r?'—':ok?'Yes':'No',offer==null?'add the odds at the better line':'the book asks '+american(implied(offer)))])+
      `<h3>What Each Number Is Worth</h3>`+table(['Number','Games That Land on It','Fair Price'],[...Object.entries(nflMargins).map(([m,p])=>[m,pct(p),cents(p)]),['Any total',pct(nflTotal),cents(nflTotal)]],{cls:'compact'})+
      note('How often the favorite won by exactly that many points when the line was close to it: 3,258 games from 2015 to December 26, 2026. Three is worth the most and seven is next. At -110, most other half points are worth 2 to 10 cents, and books usually charge more.');
  },
  'Fair Odds'(f){
    const a=readOdds(f.foA), b=readOdds(f.foB), offer=readOdds(f.foOffer);
    const form=inputs(field('Side A','foA','-120'),field('Side B','foB','+100'),field('Your price on side A (optional)','foOffer','-105'));
    if(a==null||b==null)return form+wrong(oddsHint);
    const p=fairOf(a,b), m=marginOf(a,b);
    return form+table(['Side','Odds','Pays per $1','Has to Win','Fair Chance','Fair Odds'],[['A',a,p],['B',b,1-p]].map(([s,o,q])=>[s,american(implied(o)),'$'+dec(o).toFixed(2),pct(implied(o)),pct(q),american(q)]),{cls:'compact'})+
      grid(2,[metric('Sportsbook’s Margin',pct(m),m<0?'below zero: check that both prices are for the same line':'the closer to zero, the better'),
        metric('Your Price on Side A',offer==null?'—':signedMoney(100*(p*dec(offer)-1)),offer==null?'add a price from another book':'worth on average, for every $100 bet')])+
      note('Main lines usually have a margin near 4.5%, player props 6% to 10%. The fair chance is only as good as the book it comes from.');
  },
  Parlay(f){
    const list=String(f.plLegs??'').split(/[\s,;]+/).filter(Boolean), prices=list.map(readOdds), stake=readNumber(f.plStake,{min:.01}), margin=readNumber(f.plMargin,{min:0,max:30});
    const form=inputs(field('Odds of each leg','plLegs','-110, -110, +150'),field('Stake $','plStake','10'),field('Margin on each leg %','plMargin','5'));
    if(!prices.length||prices.length>15||prices.some(p=>p==null)||stake==null||margin==null)return form+wrong('Enter 1 to 15 odds with a space or comma between them, like -110, -110, +150.');
    const r=parlayOdds(prices,margin);
    return form+grid(4,[metric('Parlay Odds',american(r.need),prices.length+(prices.length===1?' leg':' legs')),metric('Pays',money(stake*r.pays),'stake included'),
      metric('Chance It Hits',pct(r.chance),'about 1 in '+Math.round(1/r.chance)),metric('Average Return',money(stake*r.returns),'the margin takes '+money(stake*(1-r.returns)))])+
      note('For legs from different games. Same-game parlays are priced as one bet and usually carry a larger margin. Each leg adds its own margin, so fewer legs at longer odds keep more than many short ones for the same payout.');
  },
  'Deposit Bonus'(f){
    const bonus=readNumber(f.dbBonus,{min:.01}), times=readNumber(f.dbTimes,{max:100}), cost=readNumber(f.dbCost,{max:50});
    const form=inputs(field('Bonus $','dbBonus','100'),field('Times you must bet it','dbTimes','5'),field('Average cost of a bet %','dbCost','4.5'));
    if(bonus==null||times==null||cost==null)return form+wrong('Enter plain numbers.');
    const r=depositBonus({bonus,times,cost});
    return form+grid(3,[metric('You Must Bet',money(r.bet),'before you can withdraw it'),metric('That Costs',money(r.lost),'on average'),metric('Bonus Is Worth',money(r.value),pct(r.value/bonus,0)+' of its size')])+
      note('A straight bet at -110 costs about 4.5%, player props more, parlays the most. If the rules make you bet the deposit too, count the bonus and the deposit together: a $100 bonus on a $100 deposit, bet 5 times, is 10 times the bonus.');
  },
  'Two Books'(f){
    const a=readOdds(f.tbA), b=readOdds(f.tbB), stake=readNumber(f.tbStake,{min:.01});
    const form=inputs(field('Side A at one book','tbA','+120'),field('Side B at another book','tbB','-110'),field('Total to bet $','tbStake','100'));
    if(a==null||b==null||stake==null)return form+wrong(oddsHint);
    const r=twoBooks({a,b,stake});
    return form+grid(3,[metric('Bet on Side A',money(r.first)),metric('Bet on Side B',money(r.second)),metric('Either Way',signedMoney(r.profit),pct(r.share,2)+' of what you bet')])+
      `<p class="subtle">${r.profit>0?'These two prices leave a gap: both bets together return more than they cost.':'No gap: betting both sides at these prices loses a little.'}</p>`+
      note('It only works if both books take both bets at these prices, on the same line and with the same rules. Prices move between the two bets, a book can cut your stake or void one side, and then you hold a normal bet. Place the harder one first.');
  },
  'Kalshi Price'(f){
    const cents=readNumber(f.kpCents,{min:1,max:99});
    const form=inputs(field('Price in cents','kpCents','55'));
    if(cents==null)return form+wrong('Enter a price from 1 to 99 cents.');
    const r=contract(cents);
    return form+grid(3,[metric('As Sportsbook Odds',american(r.odds),pct(r.odds)+' chance'),metric('With the Fee',american(r.oddsWithFee),'fee about '+(100*r.fee).toFixed(1)+' cents a contract'),
      metric('Has to Win',pct(r.oddsWithFee),'to break even')])+note('Uses Kalshi’s standard fee for taking a posted price, for an order of 100 contracts. Some markets charge less. Rounding costs more per contract on very small orders.');
  }
};
const about={'Profit Boost':'What a boost adds, and whether the boosted bet is worth making.','Bonus Bet':'How much real money a bonus bet or FanCash turns into.',Hedge:'One leg left on a parlay? See how much to bet the other way.',
  'NFL Half Points':'Whether a better line is worth the price the book asks.','Fair Odds':'Take the sportsbook’s margin out of two prices.',Parlay:'What a parlay pays and how often it hits.',
  'Deposit Bonus':'What a bonus is worth after you bet it through.','Two Books':'How to split one bet over two books.','Kalshi Price':'Turn cents into sportsbook odds, fee included.'};
export const loadCalculators=async()=>true;   // no data: everything is worked out on the page
export function calculatorsPage(){
  const name=CALCS.includes(S.f.calc)?S.f.calc:CALCS[0];
  return '<h1>Bet Calculators</h1><p class="subtle">Type your numbers and tap Done. Nothing you enter leaves this device.</p>'+tools(toggles(CALCS,'calc'))+
    box(name,`<p class="subtle">${esc(about[name])}</p>`+pages[name](S.f));
}
