export const quoteTargetMinutes=35;
export const quoteExpiryMinutes=120;

export function newestQuote(rows,now=Date.now(),match=()=>true){
  let newest=0;
  for(const row of rows||[]){
    const stamp=Date.parse(row.capturedAt);
    if(stamp>newest&&stamp<=now&&match(row))newest=stamp;
  }
  return newest?new Date(newest).toISOString():null;
}
