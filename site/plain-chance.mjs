// One plain unit for every difference between two chances, in the app and in Discord: extra wins per 100 bets. "Points" is kept for
// points scored, spreads and totals. A price that needs 52% and a bet with a 56% chance is 4 extra wins per 100 bets.
export const per100=(x,digits=1)=>x==null||!Number.isFinite(x)?'—':(x>=0?'+':'−')+Math.abs(100*x).toFixed(digits)+' per 100';
// Follows "won" or "should win": "3.1 more times per 100 bets" or "0.7 fewer times per 100 bets".
export const moreTimes=x=>Math.abs(100*x).toFixed(1)+(x>=0?' more':' fewer')+' times per 100 bets';
// What a t-score means. 3 is the bar GOING uses before it calls anything proven.
export const luckNote=t=>t==null||!Number.isFinite(t)?'too early to tell':Math.abs(t)>=3?'very unlikely to be luck':Math.abs(t)>=2?'may be more than luck, not proven':'could still be luck';
// The same, as the end of a sentence: "which could still be luck".
export const luck=t=>(t==null||!Number.isFinite(t)||Math.abs(t)>=3?'is ':'')+luckNote(t);
export const howToRead='<p class="tiny"><strong>Extra wins per 100:</strong> every price needs a certain share of wins to break even. At -110 that is about 52 wins in 100 bets. If the real chance is 56%, you would expect about 4 extra wins in every 100 bets. It has nothing to do with points scored or the spread, and it is an average, not a promise.</p>';
