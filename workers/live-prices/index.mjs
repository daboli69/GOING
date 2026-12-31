// GOING live prices (Cloudflare Worker). scripts/nba-live.mjs sends one small file every ten seconds during NBA games; the NBA Live page
// reads it. A page keeps a socket open at /nba/live and is told the moment a new file is here, so it never has to ask in between.
// /targets keeps the record of the live targets (site/nba-live-core.mjs).
// It also keeps the sportsbooks' numbers for each bet (slips.mjs), so a page can open a bet in the book's app.
// /ev/nba, /ev/nfl and /ev/fbs keep the short +EV lists (scripts/plus-ev.mjs); /ev/nba/prices and /ev/nfl/prices the prices for the record.
// It holds no odds key and asks nobody for prices. GET /nba and POST /bets are public, PUT /nba and PUT /slips need the WRITE_KEY secret.
// Free plan: 100,000 requests a day. A page open for a whole evening makes about 400.
const limit=1_500_000, asked=20_000, origins=new Set(['https://goingplaybook.com','https://www.goingplaybook.com']);
const headersFor=request=>{
  const origin=request.headers.get('origin'), local=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin??'');
  return {'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',vary:'Origin',
    ...(origins.has(origin)||local?{'access-control-allow-origin':origin}:{})};
};
const digest=async text=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
export async function sameKey(given,wanted){
  if(!wanted||!given)return false;
  const [a,b]=await Promise.all([digest(given),digest(wanted)]);
  return a.reduce((d,x,i)=>d|x^b[i],0)===0;
}
// One visitor may ask for bets 90 times a minute; a page asks once a minute, and once for each stretch of a long table. The counts stay in memory only.
const asks=new Map();let minute=0;
export function tooMany(who,now=Date.now(),most=90){
  const m=Math.floor(now/60000);
  if(m!==minute){minute=m;asks.clear();}
  const n=(asks.get(who)??0)+1;asks.set(who,n);
  return n>most;
}
const mayWrite=(request,env)=>sameKey(request.headers.get('authorization')?.replace(/^Bearer /,''),env.WRITE_KEY);
async function slips(path,request,env,headers,say){
  const read=path==='/bets';
  if(request.method!==(read?'POST':'PUT'))return say(405,{error:'method not allowed'});
  if(!read&&!await mayWrite(request,env))return say(401,{error:'not allowed'});
  const who=request.headers.get('cf-connecting-ip');
  if(read&&who&&tooMany(who))return say(429,{error:'too many requests'});
  const body=await request.text(), board=env.BOARD.get(env.BOARD.idFromName('slips'));
  if(body.length>(read?asked:limit))return say(413,{error:'too large'});
  if(read){const found=await board.findSlips(body);return found==null?say(400,{error:'unexpected format'}):new Response(found,{headers});}
  const done=await board.saveSlips(body);
  return done.error?say(400,done):say(200,done);
}
export async function handle(request,env){
  const headers=headersFor(request), say=(status,x)=>new Response(JSON.stringify(x),{status,headers});
  const path=new URL(request.url).pathname;
  if(path==='/bets'||path==='/slips')return slips(path,request,env,headers,say);
  if(path==='/nba/live'){
    if(request.headers.get('upgrade')?.toLowerCase()!=='websocket')return say(426,{error:'a socket is expected'});
    if(!headers['access-control-allow-origin'])return say(403,{error:'not allowed'});
    return env.BOARD.get(env.BOARD.idFromName('nba')).fetch(request);
  }
  const list=path==='/targets', [,ev,prices]=path.match(/^\/ev\/(nba|nfl|fbs)(\/prices)?$/)??[], what='ev-'+ev+(prices?'-prices':'');
  if(!list&&!ev&&path!=='/nba')return say(404,{error:'not found'});
  const board=env.BOARD.get(env.BOARD.idFromName(ev?'ev':'nba'));
  // The prices behind the pick record (scripts/price-record.mjs) are not for visitors.
  if(prices&&request.method==='GET'&&!await mayWrite(request,env))return say(401,{error:'not allowed'});
  if(request.method==='GET')return new Response(ev?await board.read(what)??'{"updated":null,"rows":[]}':list?await board.read('targets')??'{"picks":[]}':await board.read()??'{"updated":null,"games":[]}',{headers});
  if(request.method!=='PUT')return say(405,{error:'method not allowed'});
  if(!await mayWrite(request,env))return say(401,{error:'not allowed'});
  const body=await request.text();
  if(body.length>limit)return say(413,{error:'too large'});
  let file;
  try{file=JSON.parse(body);if(!Array.isArray(prices?file.lines:ev?file.rows:list?file.picks:file.games))throw 0;}catch{return say(400,{error:'unexpected format'});}
  await (ev?board.write(body,what):list?board.write(body,'targets'):board.write(body,'nba',String(file.updated??'')));
  return say(200,{ok:true});
}
export default {fetch:handle};
